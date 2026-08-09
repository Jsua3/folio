package liquid.audit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.Map;

/**
 * Escribe en audit_log(usuario_id, accion, entidad, entidad_id, detalle jsonb, ip, creado_en) (§4).
 *
 * <h2>Que pasa si el INSERT falla — medido, no razonado</h2>
 *
 * <p>Los fallos de este metodo, en Java, se tragan: {@code record} atrapa
 * cualquier excepcion, la loguea y devuelve sin propagarla. Eso NO salva la
 * operacion de negocio. Si la llamada corre dentro de una transaccion ya
 * abierta por el llamador — el caso normal:
 * {@link liquid.cuenta.CredencialesService#cambiarContrasena} y
 * {@link liquid.cuenta.CuentaService} son {@code @Transactional} — un INSERT
 * que falla en el SERVIDOR deja la transaccion abortada en PostgreSQL. A
 * partir de ahi la transaccion solo puede terminar en rollback: <b>el cambio
 * de contrasena o de perfil que se queria auditar se pierde siempre</b>.
 *
 * <p>Lo que NO es uniforme es si el llamador llega a enterarse. Lo decide una
 * sola cosa: <b>si algo mas toca la conexion antes del COMMIT</b>.
 *
 * <table border="1">
 *   <caption>Medido contra PostgreSQL 16 el 08/08/2026</caption>
 *   <tr><th>Situacion</th><th>¿Avisa?</th><th>¿Sobrevive el cambio?</th></tr>
 *   <tr>
 *     <td>Nada toca la conexion despues (JdbcTemplate: Savia, Pulso, Cauce)</td>
 *     <td><b>No: 2xx</b></td><td>No</td>
 *   </tr>
 *   <tr>
 *     <td>Cualquier sentencia posterior, aunque sea un SELECT 1</td>
 *     <td>Si</td><td>No</td>
 *   </tr>
 *   <tr>
 *     <td>Flush pendiente de JPA en el commit (Atrio, Folio)</td>
 *     <td>Si: {@code JpaSystemException} → 500</td><td>No</td>
 *   </tr>
 *   <tr>
 *     <td>Esta llamada en {@code REQUIRES_NEW}</td>
 *     <td>No</td><td><b>Si</b></td>
 *   </tr>
 * </table>
 *
 * <p>La primera fila es la peligrosa y es la que aplica al camino mas comun de
 * este modulo: pgjdbc convierte el COMMIT de una transaccion abortada en un
 * ROLLBACK y devuelve <b>sin error</b>, asi que el cliente recibe 2xx y el
 * cambio desaparece sin una sola traza para el usuario. Un fallo silencioso,
 * no uno ruidoso — no lo confundas al depurar.
 *
 * <p><b>El remedio</b>, tambien medido: invocar este metodo envuelto en un
 * servicio propio con
 * {@code @Transactional(propagation = Propagation.REQUIRES_NEW)}, para que su
 * INSERT viva en una transaccion aparte que pueda fallar sola. Con eso la
 * operacion de negocio commitea y sobrevive. Es trabajo de la Fase C en cada
 * proyecto.
 *
 * <p>Las cuatro filas estan fijadas por
 * {@code liquid.audit.AuditServiceTransaccionIT} salvo la de JPA, que se midio
 * contra el stack real de Atrio (Hibernate + JpaTransactionManager) con un
 * arnes temporal; ver D-068. Esta nota se escribio mal dos veces por
 * razonamiento antes de medirse: si la vuelves a tocar, mide.
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public AuditService(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public void record(Long usuarioId, String accion, String entidad, String entidadId,
                       Map<String, Object> detalle, String ip) {
        try {
            jdbc.update("""
                            INSERT INTO audit_log (usuario_id, accion, entidad, entidad_id, detalle, ip)
                            VALUES (?, ?, ?, ?, ?::jsonb, ?)
                            """,
                    usuarioId, accion, entidad, entidadId, toJson(detalle), ip);
        } catch (Exception e) {
            log.error("No se pudo escribir auditoría accion={} entidad={}", accion, entidad, e);
        }
    }

    /** Registro estándar de una llamada IA (§4): usuario, propósito, tokens aprox y duración. */
    public void recordAiCall(Long usuarioId, String proposito, String provider, String model,
                             int inputTokens, int outputTokens, long durationMs) {
        record(usuarioId, "AI_CALL", "ai", proposito, Map.of(
                "provider", provider,
                "model", model == null ? "" : model,
                "inputTokens", inputTokens,
                "outputTokens", outputTokens,
                "durationMs", durationMs
        ), null);
    }

    private String toJson(Map<String, Object> detalle) {
        try {
            return mapper.writeValueAsString(detalle == null ? Map.of() : detalle);
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }
}
