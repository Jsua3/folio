package liquid.cuenta;

import liquid.audit.AuditService;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * Perfil y preferencias del usuario. La persistencia la pone el proyecto
 * (CuentaStore); aqui vive lo que no debe reescribirse cinco veces.
 *
 * SIN @Service a proposito. Los cinco proyectos escanean el paquete `liquid`
 * entero, asi que anotar esta clase la convertiria en un bean obligatorio en
 * los cinco — y depende de dos puertos que nadie implementa hasta la Fase C:
 * ninguna de las cinco apps arrancaria. Cada API la declara como @Bean cuando
 * ya tiene sus puertos.
 */
public class CuentaService {

    private final CuentaStore cuentas;
    private final AuditService auditoria;

    public CuentaService(CuentaStore cuentas, AuditService auditoria) {
        this.cuentas = cuentas;
        this.auditoria = auditoria;
    }

    /**
     * El choque de correo se comprueba ANTES de escribir, para poder devolver un
     * 409 con mensaje humano en vez de dejar que reviente la restriccion UNIQUE
     * con un 500. La comprobacion no distingue mayusculas: ver CuentaStore.
     */
    @Transactional
    public void actualizarPerfil(long usuarioId, String nombre, String email, String ip) {
        /*
         * Guard de entrada: nombre y correo son obligatorios. Sin esto, un
         * correo en blanco ("   ") sobrevive al strip() como "" y se persiste
         * sin violar NOT NULL (no es null) ni UNIQUE (la primera vez): el
         * usuario se queda sin poder entrar con su correo y ningun error salta
         * — el unico caso de este modulo que corrompe datos en silencio en vez
         * de fallar. Un correo null revienta mas abajo con NPE en Map.of(); un
         * nombre null acaba en un 409 "correo en uso" que miente sobre la causa
         * real. Se valida ANTES de tocar nada, para los dos lados a la vez.
         */
        if (nombre == null || nombre.isBlank() || email == null || email.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "datos-invalidos",
                    "El nombre y el correo son obligatorios.");
        }
        /*
         * Se NORMALIZA al escribir, no solo al comparar. Atrio y Folio buscan
         * por correo con `findByEmail`, que es exacto: si aqui se guardara
         * "Sua@Demo.co" tal cual, ese usuario no volveria a poder entrar
         * escribiendo su correo en minusculas — se quedaria fuera de su propia
         * cuenta sin que nada fallara visiblemente. Comparar sin mayusculas
         * evita el choque; normalizar evita el encierro.
         *
         * Locale.ROOT y no el locale por defecto del proceso: con locale turco
         * o azeri, toLowerCase() sin fijar convierte 'I' en 'ı' (i sin punto),
         * y el correo quedaria corrupto de forma dependiente del entorno donde
         * corra el proceso — no del dato en si.
         */
        String correo = email.strip().toLowerCase(Locale.ROOT);
        if (cuentas.emailEnUsoPorOtro(correo, usuarioId)) {
            throw new ApiException(HttpStatus.CONFLICT, "correo-en-uso",
                    "Ese correo ya esta registrado.");
        }
        if (!cuentas.actualizarPerfil(usuarioId, nombre, correo)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "no-autenticado",
                    "La cuenta ya no existe.");
        }
        auditoria.record(usuarioId, "PERFIL_ACTUALIZADO", "usuario", String.valueOf(usuarioId),
                Map.of("email", correo), ip);
    }

    /** Devuelve las preferencias ya fundidas, para que la API responda sin releer. */
    @Transactional
    public Map<String, Object> actualizarPreferencias(long usuarioId, Map<String, Object> parche, String ip) {
        // Un parche null (body vacio o ausente) se trata como "no cambies nada",
        // no como un error: Preferencias.fundir ya se defiende de `actuales ==
        // null`, y esta es la mitad simetrica que faltaba del mismo metodo.
        Map<String, Object> fundidas = Preferencias.fundir(
                cuentas.preferenciasDe(usuarioId), Objects.requireNonNullElse(parche, Map.of()));
        if (!cuentas.actualizarPreferencias(usuarioId, fundidas)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "no-autenticado",
                    "La cuenta ya no existe.");
        }
        auditoria.record(usuarioId, "PREFERENCIAS_ACTUALIZADAS", "usuario", String.valueOf(usuarioId),
                fundidas, ip);
        return fundidas;
    }
}
