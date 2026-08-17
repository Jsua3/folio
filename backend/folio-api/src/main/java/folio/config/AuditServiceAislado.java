package folio.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import liquid.audit.AuditService;
import org.springframework.jdbc.core.JdbcTemplate;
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
 *
 * NO lleva @Service ni @Primary a proposito (ronda de arreglo 1, D-094): con
 * @Primary este aislamiento se aplicaba a TODA la aplicacion, no solo a
 * liquid.cuenta, porque se vuelve el AuditService inyectado en cualquier
 * consumidor que pida el tipo base sin calificar. Eso costaba mas de lo que
 * daba en Folio — filas de auditoria huerfanas en operaciones que auditan
 * antes de confirmar (FacturaService, CotizacionService) y agotamiento del
 * pool de conexiones bajo concurrencia real — para un beneficio menor que en
 * los proyectos JdbcTemplate, porque en JPA el fallo sin aislar ya es
 * ruidoso (JpaSystemException -> 500), no silencioso. Ahora el bean se
 * registra en exclusiva desde CuentaConfig, con autowireCandidate=false, y
 * solo liquid.cuenta lo recibe. Ver el javadoc de CuentaConfig para el
 * mecanismo completo.
 */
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
