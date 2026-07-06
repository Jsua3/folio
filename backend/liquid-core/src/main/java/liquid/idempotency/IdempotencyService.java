package liquid.idempotency;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * Idempotencia sobre la tabla idempotency_key(clave UNIQUE, respuesta_hash, creado_en) (§4).
 * Contrato: {@code execute(clave, tipo, operacion)} ejecuta la operación exactamente una vez
 * por clave; las repeticiones (incluidas las concurrentes) devuelven la respuesta almacenada
 * sin re-ejecutar. La clave se reserva con INSERT antes de ejecutar: ante una carrera, la
 * restricción UNIQUE decide un único ganador. Si la operación falla, la reserva se libera.
 * El DDL de referencia vive en /liquid/sql/liquid-core-tables.sql (migraciones Flyway del proyecto).
 */
@Service
public class IdempotencyService {

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public IdempotencyService(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public <T> T execute(String key, Class<T> responseType, Supplier<T> operation) {
        Optional<String> stored = findStored(key);
        if (stored.isPresent()) {
            return deserialize(stored.get(), responseType);
        }
        try {
            jdbc.update("INSERT INTO idempotency_key (clave, respuesta_hash) VALUES (?, NULL)", key);
        } catch (DuplicateKeyException race) {
            return deserialize(waitForStored(key), responseType);
        }
        T result;
        try {
            result = operation.get();
        } catch (RuntimeException e) {
            // Liberar la reserva: una operación fallida debe poder reintentarse.
            jdbc.update("DELETE FROM idempotency_key WHERE clave = ?", key);
            throw e;
        }
        jdbc.update("UPDATE idempotency_key SET respuesta_hash = ? WHERE clave = ?", serialize(result), key);
        return result;
    }

    /** empty = la clave no tiene respuesta almacenada (no existe, o el ganador aún ejecuta). */
    private Optional<String> findStored(String key) {
        List<String> rows = jdbc.query(
                "SELECT respuesta_hash FROM idempotency_key WHERE clave = ?",
                (rs, i) -> rs.getString(1),
                key);
        return rows.isEmpty() ? Optional.empty() : Optional.ofNullable(rows.get(0));
    }

    /** El perdedor de la carrera espera (máx ~5 s) a que el ganador persista su respuesta. */
    private String waitForStored(String key) {
        for (int i = 0; i < 50; i++) {
            Optional<String> stored = findStored(key);
            if (stored.isPresent()) return stored.get();
            try {
                Thread.sleep(100);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        throw new IllegalStateException("Operación idempotente en curso para la clave: " + key);
    }

    private String serialize(Object result) {
        try {
            return mapper.writeValueAsString(result);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("La respuesta de una operación @Idempotent debe ser serializable", e);
        }
    }

    private <T> T deserialize(String json, Class<T> type) {
        try {
            return mapper.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Respuesta idempotente almacenada corrupta", e);
        }
    }
}
