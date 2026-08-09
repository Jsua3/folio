package liquid.cuenta;

import liquid.audit.AuditService;
import liquid.security.PasswordHasher;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

/**
 * Cambio de contrasena: verifica la actual, aplica la politica, rehashea y
 * cierra las demas sesiones.
 *
 * El orden importa y esta fijado por tests: primero se AUTENTICA (contrasena
 * actual), y solo despues se juzga la nueva. Al reves, quien no conoce la
 * contrasena podria averiguar si su candidata cumple la politica.
 *
 * SIN @Service, por la misma razon que CuentaService: los cinco proyectos
 * escanean `liquid` entero y esta clase depende de puertos que no existen
 * hasta la Fase C.
 */
public class CredencialesService {

    private final CuentaStore cuentas;
    private final SesionesStore sesiones;
    private final PasswordHasher hasher;
    private final AuditService auditoria;

    public CredencialesService(CuentaStore cuentas, SesionesStore sesiones,
                               PasswordHasher hasher, AuditService auditoria) {
        this.cuentas = cuentas;
        this.sesiones = sesiones;
        this.hasher = hasher;
        this.auditoria = auditoria;
    }

    /**
     * @param jtiConservado el refresh de la sesion que hace la peticion, o null
     *                      si no se pudo identificar — en cuyo caso se revocan
     *                      TODAS (ver el javadoc de SesionesStore).
     * @return cuantas sesiones se revocaron
     */
    @Transactional
    public int cambiarContrasena(long usuarioId, String actual, String nueva,
                                 String jtiConservado, String ip) {
        String hashVigente = cuentas.hashDe(usuarioId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "no-autenticado",
                        "La cuenta ya no existe."));

        if (!hasher.matches(actual, hashVigente)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "contrasena-actual-incorrecta",
                    "La contrasena actual no es correcta.");
        }

        PoliticaContrasena.exigirAceptable(nueva, actual);

        cuentas.actualizarHash(usuarioId, hasher.hash(nueva));
        int revocadas = sesiones.revocarTodasMenos(usuarioId, jtiConservado);

        auditoria.record(usuarioId, "CONTRASENA_CAMBIADA", "usuario", String.valueOf(usuarioId),
                Map.of("sesionesRevocadas", revocadas, "sesionEnCursoPreservada", jtiConservado != null), ip);
        return revocadas;
    }
}
