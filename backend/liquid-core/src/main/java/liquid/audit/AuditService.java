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
 * La auditoría nunca tumba la operación de negocio: los fallos se loguean y se tragan.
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
