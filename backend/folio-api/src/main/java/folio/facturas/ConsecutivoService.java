package folio.facturas;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Numeración transaccional (§9.1): el contador se lee con SELECT ... FOR UPDATE
 * DENTRO de la transacción de emisión, de modo que dos emisiones concurrentes
 * se serializan en la fila del consecutivo y no hay números duplicados ni huecos.
 */
@Service
public class ConsecutivoService {

    private final JdbcTemplate jdbc;

    public ConsecutivoService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Reserva el siguiente valor. DEBE llamarse dentro de una transacción activa. */
    public long siguiente(long empresaId, String tipo) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException(
                    "El consecutivo solo puede reservarse dentro de la transacción de emisión");
        }
        jdbc.update("""
                INSERT INTO consecutivo (empresa_id, tipo, valor) VALUES (?, ?, 0)
                ON CONFLICT (empresa_id, tipo) DO NOTHING
                """, empresaId, tipo);
        long actual = jdbc.queryForObject(
                "SELECT valor FROM consecutivo WHERE empresa_id = ? AND tipo = ? FOR UPDATE",
                Long.class, empresaId, tipo);
        long siguiente = actual + 1;
        jdbc.update("UPDATE consecutivo SET valor = ? WHERE empresa_id = ? AND tipo = ?",
                siguiente, empresaId, tipo);
        return siguiente;
    }

    /** Formato {prefijo}-{año}-{n:05d}, p. ej. CUM-2026-00042. */
    public String formatear(String prefijo, int anio, long n) {
        return "%s-%d-%05d".formatted(prefijo, anio, n);
    }
}
