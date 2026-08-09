package liquid.cuenta;

import liquid.audit.AuditService;
import liquid.web.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class CuentaServiceTest {

    private CuentaStoreFalso cuentas;
    private CuentaService servicio;

    @BeforeEach
    void preparar() {
        cuentas = new CuentaStoreFalso();
        cuentas.sembrar(1L, "sua@demo.co", "Sua", "hash-1");
        cuentas.sembrar(2L, "otra@demo.co", "Otra", "hash-2");
        // La auditoria no es lo que este test verifica y ya tiene su propio
        // comportamiento (se traga sus fallos): se sustituye por un mock mudo.
        servicio = new CuentaService(cuentas, mock(AuditService.class));
    }

    @Test
    void actualizar_el_perfil_escribe_nombre_y_correo() {
        servicio.actualizarPerfil(1L, "Sua Restrepo", "sua.nueva@demo.co", "127.0.0.1");

        assertThat(cuentas.filas.get(1L).nombre()).isEqualTo("Sua Restrepo");
        assertThat(cuentas.filas.get(1L).email()).isEqualTo("sua.nueva@demo.co");
    }

    @Test
    void un_correo_que_ya_tiene_otro_usuario_es_409_y_no_muta_nada() {
        assertThatThrownBy(() -> servicio.actualizarPerfil(1L, "Sua", "otra@demo.co", null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(api.code()).isEqualTo("correo-en-uso");
                });

        assertThat(cuentas.filas.get(1L).email()).isEqualTo("sua@demo.co");
        assertThat(cuentas.filas.get(1L).nombre()).isEqualTo("Sua");
    }

    @Test
    void el_choque_de_correo_no_distingue_mayusculas() {
        // La restriccion de BD es sensible, asi que sin esto se podrian crear
        // OTRA@demo.co y otra@demo.co, y el login por lower() casaria con dos.
        assertThatThrownBy(() -> servicio.actualizarPerfil(1L, "Sua", "OTRA@demo.co", null))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void conservar_el_propio_correo_no_es_un_choque() {
        servicio.actualizarPerfil(1L, "Sua Restrepo", "sua@demo.co", null);
        assertThat(cuentas.filas.get(1L).nombre()).isEqualTo("Sua Restrepo");
    }

    @Test
    void guardar_el_tema_lo_persiste_y_lo_devuelve() {
        Map<String, Object> resultado = servicio.actualizarPreferencias(1L, Map.of("tema", "claro"), null);

        assertThat(resultado).containsEntry("tema", "claro");
        assertThat(cuentas.preferenciasDe(1L)).containsEntry("tema", "claro");
    }

    @Test
    void un_tema_desconocido_es_400_y_no_toca_lo_guardado() {
        servicio.actualizarPreferencias(1L, Map.of("tema", "claro"), null);

        assertThatThrownBy(() -> servicio.actualizarPreferencias(1L, Map.of("tema", "azul"), null))
                .isInstanceOf(ApiException.class);

        assertThat(cuentas.preferenciasDe(1L)).containsEntry("tema", "claro");
    }

    @Test
    void las_preferencias_de_un_usuario_no_se_le_pegan_a_otro() {
        servicio.actualizarPreferencias(1L, Map.of("tema", "claro"), null);
        assertThat(cuentas.preferenciasDe(2L)).isEmpty();
    }

    @Test
    void guardar_el_tema_no_borra_las_demas_preferencias_ya_guardadas() {
        // El dia que exista una segunda clave (idioma, densidad...), un PUT con
        // solo {tema} no puede llevarse por delante la otra. Sin este test, que
        // actualizarPreferencias dejara de leer lo guardado y persistiera el
        // parche a secas pasaria inadvertido en los cinco proyectos.
        cuentas.filas.get(1L).preferencias().put("otraCosaFutura", 42);

        Map<String, Object> resultado = servicio.actualizarPreferencias(1L, Map.of("tema", "claro"), null);

        assertThat(resultado).containsEntry("otraCosaFutura", 42);
        assertThat(cuentas.preferenciasDe(1L)).containsEntry("otraCosaFutura", 42);
    }

    @Test
    void el_correo_se_guarda_normalizado_en_minusculas() {
        // Atrio y Folio buscan por correo con comparacion EXACTA: guardar
        // "Sua@Demo.co" dejaria a ese usuario sin poder entrar escribiendo su
        // correo como siempre lo escribe.
        servicio.actualizarPerfil(1L, "Sua", "  Sua@Demo.CO  ", null);
        assertThat(cuentas.filas.get(1L).email()).isEqualTo("sua@demo.co");
    }

    @Test
    void el_correo_se_normaliza_en_minusculas_sin_depender_del_locale_por_defecto() {
        // Con locale turco/azeri, toLowerCase() sin Locale.ROOT convierte 'I' en
        // 'ı' (i sin punto): el correo quedaria corrupto de forma dependiente
        // del entorno donde corra el proceso, no del contenido del dato.
        java.util.Locale original = java.util.Locale.getDefault();
        try {
            java.util.Locale.setDefault(java.util.Locale.of("tr", "TR"));
            servicio.actualizarPerfil(1L, "Maria", "MARIA@DEMO.CO", null);
            assertThat(cuentas.filas.get(1L).email()).isEqualTo("maria@demo.co");
        } finally {
            java.util.Locale.setDefault(original);
        }
    }

    @Test
    void un_nombre_en_blanco_es_400_y_no_muta_nada() {
        assertThatThrownBy(() -> servicio.actualizarPerfil(1L, "   ", "sua@demo.co", null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.code()).isEqualTo("datos-invalidos");
                });

        assertThat(cuentas.filas.get(1L).nombre()).isEqualTo("Sua");
        assertThat(cuentas.filas.get(1L).email()).isEqualTo("sua@demo.co");
    }

    @Test
    void un_nombre_null_es_400_y_no_muta_nada() {
        assertThatThrownBy(() -> servicio.actualizarPerfil(1L, null, "sua@demo.co", null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.code()).isEqualTo("datos-invalidos");
                });

        assertThat(cuentas.filas.get(1L).nombre()).isEqualTo("Sua");
        assertThat(cuentas.filas.get(1L).email()).isEqualTo("sua@demo.co");
    }

    @Test
    void un_correo_en_blanco_es_400_y_no_se_persiste_vacio() {
        // El hallazgo mas grave: sin este guard, " ".strip() da "", no viola
        // NOT NULL ni UNIQUE (la primera vez), y se escribe en silencio: el
        // usuario se queda sin poder entrar con su correo y ningun error salta.
        assertThatThrownBy(() -> servicio.actualizarPerfil(1L, "Sua", "   ", null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.code()).isEqualTo("datos-invalidos");
                });

        assertThat(cuentas.filas.get(1L).email()).isEqualTo("sua@demo.co");
    }

    @Test
    void un_correo_null_es_400_y_no_500() {
        assertThatThrownBy(() -> servicio.actualizarPerfil(1L, "Sua", null, null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.code()).isEqualTo("datos-invalidos");
                });

        assertThat(cuentas.filas.get(1L).email()).isEqualTo("sua@demo.co");
    }

    @Test
    void un_parche_de_preferencias_null_se_trata_como_vacio_y_no_revienta() {
        cuentas.filas.get(1L).preferencias().put("tema", "oscuro");

        Map<String, Object> resultado = servicio.actualizarPreferencias(1L, null, null);

        assertThat(resultado).containsEntry("tema", "oscuro");
        assertThat(cuentas.preferenciasDe(1L)).containsEntry("tema", "oscuro");
    }

    @Test
    void el_cambio_de_perfil_queda_auditado() {
        AuditService auditoria = mock(AuditService.class);
        CuentaService conAuditoria = new CuentaService(cuentas, auditoria);

        conAuditoria.actualizarPerfil(1L, "Sua Restrepo", "sua@demo.co", "10.0.0.1");

        verify(auditoria).record(eq(1L), eq("PERFIL_ACTUALIZADO"), eq("usuario"), eq("1"),
                argThat(d -> d.keySet().equals(java.util.Set.of("email"))
                        && "sua@demo.co".equals(d.get("email"))), eq("10.0.0.1"));
    }

    @Test
    void actualizar_el_perfil_de_un_usuario_que_ya_no_existe_es_401_y_no_miente_con_otro_codigo() {
        // Sin verificacion, JdbcTemplate en Savia/Pulso/Cauce daria 200 "guardado"
        // sobre un UPDATE de 0 filas, y JPA en Atrio/Folio daria 500. El puerto
        // ahora es verificable (boolean) y el servicio decide un unico 401.
        assertThatThrownBy(() -> servicio.actualizarPerfil(99L, "Nadie", "nadie@demo.co", null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(api.code()).isEqualTo("no-autenticado");
                });
    }

    @Test
    void actualizar_preferencias_de_un_usuario_que_ya_no_existe_es_401() {
        assertThatThrownBy(() -> servicio.actualizarPreferencias(99L, Map.of("tema", "claro"), null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(api.code()).isEqualTo("no-autenticado");
                });
    }

    @Test
    void el_cambio_de_preferencias_queda_auditado() {
        AuditService auditoria = mock(AuditService.class);
        CuentaService conAuditoria = new CuentaService(cuentas, auditoria);

        conAuditoria.actualizarPreferencias(1L, Map.of("tema", "claro"), "10.0.0.1");

        verify(auditoria).record(eq(1L), eq("PREFERENCIAS_ACTUALIZADAS"), eq("usuario"), eq("1"),
                argThat(d -> d.keySet().equals(java.util.Set.of("tema"))
                        && "claro".equals(d.get("tema"))), eq("10.0.0.1"));
    }
}
