package folio.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import liquid.audit.AuditService;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

/**
 * Aplica en Folio el remedio que D-068 dejo probado y sin aplicar: el INSERT de
 * auditoria corre en su PROPIA transaccion.
 *
 * Sin esto, cuando el INSERT falla del lado del servidor PostgreSQL aborta la
 * transaccion entera y el cambio de negocio se pierde. En Folio, que es JPA, el
 * flush de la entidad sucia toca la conexion despues del fallo y sube
 * JpaSystemException -> 500: mas ruidoso que el 2xx silencioso de Savia, Pulso
 * y Cauce, pero el cambio se pierde igual. El `catch (Exception)` que
 * AuditService ya tiene no salva nada: oculta el fallo del lado de Java, pero
 * el servidor ya aborto.
 *
 * Es subclase y no una anotacion sobre el original porque AuditService vive en
 * `backend/liquid-core`, que es una copia de SOLO LECTURA de la fundacion
 * (D-080).
 */
@Service
@Primary
public class AuditServiceAislado extends AuditService {

    public AuditServiceAislado(JdbcTemplate jdbc, ObjectMapper mapper) {
        super(jdbc, mapper);
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Long usuarioId, String accion, String entidad, String entidadId,
                       Map<String, Object> detalle, String ip) {
        super.record(usuarioId, accion, entidad, entidadId, detalle, ip);
    }
}
