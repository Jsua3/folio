package folio.auth;

import folio.HttpITBase;
import liquid.security.PasswordHasher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Los tres endpoints de cuenta sobre HTTP real. */
class CuentaHttpIT extends HttpITBase {

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private UsuarioRepository usuarios;

    @Autowired
    private PasswordHasher hasher;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void sembrar() {
        jdbc.update("DELETE FROM refresh_token");
        jdbc.update("DELETE FROM audit_log");
        jdbc.update("DELETE FROM usuario");
        usuarios.save(new Usuario("admin@cumbre.demo", hasher.hash("Demo123!"), "Laura Cardona",
                Usuario.ROL_ADMIN));
    }

    @Test
    @DisplayName("sin token, la CADENA DE SEGURIDAD rechaza /me — no el argument resolver")
    void sinTokenRechazaLaCadena() {
        ResponseEntity<String> respuesta = http.getForEntity("/api/auth/me", String.class);

        /*
         * 403 y no 401 a proposito. Con `/api/auth/**` en permitAll, la peticion
         * llega al controlador y es CurrentUserArgumentResolver quien lanza
         * ApiException(401, "no-autenticado"): la autorizacion la estaria
         * poniendo un argument resolver por accidente, no la cadena por
         * politica. Cerrado el permitAll, rechaza antes ExceptionTranslation
         * Filter, que sin entry point propio responde 403 (D-079, medido en
         * Savia con este mismo liquid-core).
         *
         * El body es el segundo discriminante y el que no depende del codigo:
         * el 401 del resolver SIEMPRE trae code=no-autenticado; el rechazo de la
         * cadena no trae ningun ProblemDetail nuestro.
         */
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        /*
         * Medido: el rechazo de la cadena llega con content-length 0 (body
         * null), no con un body vacio pero presente. doesNotContain() de
         * AssertJ lanza sobre un actual null en vez de evaluarlo, así que la
         * aserción se hace null-safe sin perder lo que discrimina: si algún
         * día aparece un body, sigue prohibido que traiga "no-autenticado".
         */
        assertThat(respuesta.getBody()).satisfiesAnyOf(
                body -> assertThat(body).isNull(),
                body -> assertThat(body).doesNotContain("no-autenticado"));
    }

    @Test
    @DisplayName("GET /me devuelve identidad, ROL y preferencias")
    void meDevuelvePerfil() {
        String token = login();

        ResponseEntity<Map> respuesta = http.exchange("/api/auth/me",
                HttpMethod.GET,
                new HttpEntity<>(conToken(token)), Map.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).containsEntry("email", "admin@cumbre.demo");
        // El rol es de Folio y no viaja en el DTO de Savia: sin el, la topbar
        // pierde Facturas y el kanban pierde permisos.
        assertThat(respuesta.getBody()).containsEntry("rol", "ADMIN");
        assertThat(respuesta.getBody()).containsEntry("preferencias", Map.of());
    }

    @Test
    @DisplayName("PUT /me guarda nombre y correo, y el correo se normaliza a minusculas")
    void actualizaPerfil() {
        String token = login();

        ResponseEntity<Map> respuesta = http.exchange("/api/auth/me",
                HttpMethod.PUT,
                new HttpEntity<>(
                        Map.of("nombre", "Laura C.", "email", "Laura@Cumbre.Demo"),
                        conToken(token)),
                Map.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).containsEntry("nombre", "Laura C.");
        assertThat(respuesta.getBody()).containsEntry("email", "laura@cumbre.demo");
    }

    @Test
    @DisplayName("PUT /me/preferencias valida el tema contra el enum y devuelve 400 si no lo conoce")
    void preferenciasValidadas() {
        String token = login();

        assertThat(http.exchange("/api/auth/me/preferencias",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("tema", "claro"),
                        conToken(token)),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(http.exchange("/api/auth/me/preferencias",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("tema", "arcoiris"),
                        conToken(token)),
                String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // Y quedo guardado: el GET siguiente lo devuelve sin releer nada mas.
        assertThat(http.exchange("/api/auth/me", HttpMethod.GET,
                new HttpEntity<>(conToken(token)), Map.class)
                .getBody())
                .containsEntry("preferencias", Map.of("tema", "claro"));
    }

    @Test
    @DisplayName("POST /me/password rechaza la contrasena actual incorrecta con 400 y code propio")
    void passwordActualIncorrecta() {
        String token = login();

        ResponseEntity<String> respuesta = http.exchange("/api/auth/me/password",
                HttpMethod.POST,
                new HttpEntity<>(
                        Map.of("actual", "NoEsLaMia1!", "nueva", "OtraLarga123!"),
                        conToken(token)),
                String.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(respuesta.getBody()).contains("contrasena-actual-incorrecta");
    }

    // ---------- helpers ----------

    @SuppressWarnings("unchecked")
    private String login() {
        ResponseEntity<Map> respuesta = http.postForEntity("/api/auth/login",
                Map.of("email", "admin@cumbre.demo", "password", "Demo123!"),
                Map.class);
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        return (String) respuesta.getBody().get("accessToken");
    }

    private HttpHeaders conToken(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }
}
