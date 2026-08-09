package liquid.cuenta;

import liquid.audit.AuditService;
import liquid.security.PasswordHasher;
import liquid.web.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class CredencialesServiceTest {

    private static final String ACTUAL = "Demo123!";
    private static final String NUEVA = "otra-contrasena-larga";

    private CuentaStoreFalso cuentas;
    private SesionesStoreFalso sesiones;
    private PasswordHasher hasher;
    private CredencialesService servicio;

    @BeforeEach
    void preparar() {
        // El hasher REAL, no un doble: si la verificacion Argon2id no funcionara
        // de verdad, este test tiene que enterarse.
        hasher = new PasswordHasher();
        cuentas = new CuentaStoreFalso();
        cuentas.sembrar(1L, "sua@demo.co", "Sua", hasher.hash(ACTUAL));
        sesiones = new SesionesStoreFalso();
        sesiones.sembrarVivas(1L, "jti-movil", "jti-portatil", "jti-en-curso");
        servicio = new CredencialesService(cuentas, sesiones, hasher, mock(AuditService.class));
    }

    @Test
    void el_hash_nuevo_verifica_con_la_contrasena_nueva_y_ya_no_con_la_vieja() {
        servicio.cambiarContrasena(1L, ACTUAL, NUEVA, "jti-en-curso", null);

        String guardado = cuentas.hashDe(1L).orElseThrow();
        assertThat(hasher.matches(NUEVA, guardado)).isTrue();
        assertThat(hasher.matches(ACTUAL, guardado)).isFalse();
    }

    @Test
    void la_sesion_en_curso_sobrevive_y_las_demas_se_revocan() {
        int revocadas = servicio.cambiarContrasena(1L, ACTUAL, NUEVA, "jti-en-curso", null);

        assertThat(revocadas).isEqualTo(2);
        assertThat(sesiones.vivasDe(1L)).containsExactly("jti-en-curso");
    }

    @Test
    void cambiar_la_contrasena_de_un_usuario_no_toca_ni_una_sesion_de_otro() {
        // La unica propiedad de aislamiento entre usuarios de todo el modulo.
        // Sin ella, un doble que ignore `usuarioId` (o un servicio que pase el
        // id equivocado a revocarTodasMenos) deja la suite en verde igual.
        sesiones.sembrarVivas(2L, "jti-otro-movil", "jti-otro-portatil");

        servicio.cambiarContrasena(1L, ACTUAL, NUEVA, "jti-en-curso", null);

        assertThat(sesiones.vivasDe(2L)).containsExactlyInAnyOrder("jti-otro-movil", "jti-otro-portatil");
    }

    @Test
    void sin_saber_cual_es_la_sesion_en_curso_se_revocan_TODAS() {
        // Pasa cuando la cookie no llega (modo header-only, o un cliente que
        // olvida withCredentials). Cerrar de mas es lo unico honesto: dejarlas
        // todas abiertas tras un cambio de contrasena vaciaria de sentido el
        // cambio.
        int revocadas = servicio.cambiarContrasena(1L, ACTUAL, NUEVA, null, null);

        assertThat(revocadas).isEqualTo(3);
        assertThat(sesiones.vivasDe(1L)).isEmpty();
    }

    @Test
    void una_contrasena_actual_equivocada_es_400_y_no_cambia_ni_revoca_nada() {
        String hashAntes = cuentas.hashDe(1L).orElseThrow();

        assertThatThrownBy(() -> servicio.cambiarContrasena(1L, "no-es-la-mia", NUEVA, "jti-en-curso", null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.code()).isEqualTo("contrasena-actual-incorrecta");
                });

        assertThat(cuentas.hashDe(1L)).contains(hashAntes);
        assertThat(sesiones.vivasDe(1L)).hasSize(3);
    }

    @Test
    void una_contrasena_nueva_debil_es_422_y_no_cambia_ni_revoca_nada() {
        String hashAntes = cuentas.hashDe(1L).orElseThrow();

        assertThatThrownBy(() -> servicio.cambiarContrasena(1L, ACTUAL, "corta12", "jti-en-curso", null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(api.code()).isEqualTo("contrasena-debil");
                });

        assertThat(cuentas.hashDe(1L)).contains(hashAntes);
        assertThat(sesiones.vivasDe(1L)).hasSize(3);
    }

    @Test
    void la_debilidad_se_comprueba_DESPUES_de_la_contrasena_actual() {
        // Si el orden fuera el contrario, un atacante sin la contrasena podria
        // distinguir "debil" de "actual incorrecta" y sabria que su intento de
        // contrasena era valido como formato. Ademas: primero autenticar.
        assertThatThrownBy(() -> servicio.cambiarContrasena(1L, "no-es-la-mia", "corta12", null, null))
                .satisfies(e -> assertThat(((ApiException) e).code())
                        .isEqualTo("contrasena-actual-incorrecta"));
    }

    @Test
    void un_usuario_que_ya_no_existe_es_401_y_no_revienta() {
        assertThatThrownBy(() -> servicio.cambiarContrasena(99L, ACTUAL, NUEVA, null, null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(api.code()).isEqualTo("no-autenticado");
                });
    }

    @Test
    void el_cambio_queda_auditado_con_cuantas_sesiones_se_cerraron() {
        // El rector §4 exige que todo cambio de credenciales se audite, y la
        // tabla de cobertura de este plan lo promete: sin este test, borrar la
        // llamada a record() dejaria la suite entera en verde.
        AuditService auditoria = mock(AuditService.class);
        CredencialesService conAuditoria =
                new CredencialesService(cuentas, sesiones, hasher, auditoria);

        conAuditoria.cambiarContrasena(1L, ACTUAL, NUEVA, "jti-en-curso", "10.0.0.1");

        verify(auditoria).record(eq(1L), eq("CONTRASENA_CAMBIADA"), eq("usuario"), eq("1"),
                argThat(d -> d.keySet().equals(java.util.Set.of("sesionesRevocadas", "sesionEnCursoPreservada"))
                        && Integer.valueOf(2).equals(d.get("sesionesRevocadas"))
                        && Boolean.TRUE.equals(d.get("sesionEnCursoPreservada"))),
                eq("10.0.0.1"));
    }

    @Test
    void un_intento_fallido_no_se_audita_como_cambio() {
        AuditService auditoria = mock(AuditService.class);
        CredencialesService conAuditoria =
                new CredencialesService(cuentas, sesiones, hasher, auditoria);

        assertThatThrownBy(() -> conAuditoria.cambiarContrasena(1L, "no-es-la-mia", NUEVA, null, null))
                .isInstanceOf(ApiException.class);

        verifyNoInteractions(auditoria);
    }
}
