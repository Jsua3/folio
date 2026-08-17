package folio.auth;

import folio.HttpITBase;
import liquid.security.PasswordHasher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Los tres endpoints de cuenta sobre HTTP real. */
class CuentaHttpIT extends HttpITBase {

    // Evita el `Map` crudo en las respuestas JSON: sin esta referencia,
    // ResponseEntity<Map> obliga a assertThat(Map) de AssertJ a hacer una
    // conversion "unchecked" (medido con javac -Xlint:unchecked).
    private static final ParameterizedTypeReference<Map<String, Object>> MAPA =
            new ParameterizedTypeReference<>() {
            };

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

    private record RutaProtegida(HttpMethod metodo, String url) {
    }

    /**
     * Las cuatro rutas de cuenta que el `permitAll` sin comodin debe exigir
     * token para alcanzar. `logout` queda fuera a proposito: se prueba aparte,
     * porque para esa ruta lo correcto es justo lo contrario (metodo de abajo).
     */
    private static final List<RutaProtegida> RUTAS_PROTEGIDAS = List.of(
            new RutaProtegida(HttpMethod.GET, "/api/auth/me"),
            new RutaProtegida(HttpMethod.PUT, "/api/auth/me"),
            new RutaProtegida(HttpMethod.POST, "/api/auth/me/password"),
            new RutaProtegida(HttpMethod.PUT, "/api/auth/me/preferencias"));

    @Test
    @DisplayName("sin token, la CADENA DE SEGURIDAD rechaza las cuatro rutas de cuenta — no el argument resolver")
    void sinTokenRechazaLaCadena() {
        HttpHeaders sinToken = new HttpHeaders();
        sinToken.setContentType(MediaType.APPLICATION_JSON);

        for (RutaProtegida ruta : RUTAS_PROTEGIDAS) {
            ResponseEntity<String> respuesta = http.exchange(ruta.url(), ruta.metodo(),
                    new HttpEntity<>(Map.of(), sinToken), String.class);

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
            assertThat(respuesta.getStatusCode())
                    .as("metodo=%s url=%s", ruta.metodo(), ruta.url())
                    .isEqualTo(HttpStatus.FORBIDDEN);
            /*
             * Medido: el rechazo de la cadena llega con content-length 0 (body
             * null), no con un body vacio pero presente. doesNotContain() de
             * AssertJ lanza sobre un actual null en vez de evaluarlo, así que la
             * aserción se hace null-safe sin perder lo que discrimina: si algún
             * día aparece un body, sigue prohibido que traiga "no-autenticado".
             */
            assertThat(respuesta.getBody())
                    .as("metodo=%s url=%s", ruta.metodo(), ruta.url())
                    .satisfiesAnyOf(
                            body -> assertThat(body).isNull(),
                            body -> assertThat(body).doesNotContain("no-autenticado"));
        }
    }

    @Test
    @DisplayName("sin token, POST /logout NO lo rechaza la cadena — se queda publico a proposito")
    void logoutSinTokenNoLoRechazaLaCadena() {
        // Sin comodin en /api/auth/**, logout sigue listado a mano en permitAll
        // (SecurityConfig): sólo revoca lo que venga en la cookie, y exigir un
        // access token vivo impediría salir justo cuando ya caducó. Si algún
        // día ese permitAll se recorta por accidente, este test es el único que
        // lo nota — CuentaHttpIT sólo mide lo contrario, que las otras cuatro SÍ
        // se rechazan.
        ResponseEntity<Void> respuesta = http.postForEntity("/api/auth/logout", null, Void.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }

    @Test
    @DisplayName("GET /me devuelve identidad, ROL y preferencias")
    void meDevuelvePerfil() {
        String token = login();

        ResponseEntity<Map<String, Object>> respuesta = http.exchange("/api/auth/me",
                HttpMethod.GET,
                new HttpEntity<>(conToken(token)), MAPA);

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

        ResponseEntity<Map<String, Object>> respuesta = http.exchange("/api/auth/me",
                HttpMethod.PUT,
                new HttpEntity<>(
                        Map.of("nombre", "Laura C.", "email", "Laura@Cumbre.Demo"),
                        conToken(token)),
                MAPA);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).containsEntry("nombre", "Laura C.");
        assertThat(respuesta.getBody()).containsEntry("email", "laura@cumbre.demo");
    }

    /**
     * Sin `@Valid` en el parametro, Spring no ejecuta el bean validation de
     * `PerfilRequest` y esto devolvia 200 CON "pepito" persistido — la
     * anotacion `@Email` prometia algo que nadie comprobaba.
     */
    @Test
    @DisplayName("PUT /me con un correo con forma invalida devuelve 400 y NO lo persiste")
    void perfilRechazaCorreoConFormaInvalida() {
        String token = login();

        ResponseEntity<String> respuesta = http.exchange("/api/auth/me",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("nombre", "Laura", "email", "pepito"), conToken(token)),
                String.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map<String, Object>> actual = http.exchange("/api/auth/me",
                HttpMethod.GET, new HttpEntity<>(conToken(token)), MAPA);
        assertThat(actual.getBody()).containsEntry("email", "admin@cumbre.demo");
    }

    @Test
    @DisplayName("PUT /me/preferencias valida el tema contra el enum y devuelve 400 si no lo conoce")
    void preferenciasValidadas() {
        String token = login();

        assertThat(http.exchange("/api/auth/me/preferencias",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("tema", "claro"),
                        conToken(token)),
                MAPA).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(http.exchange("/api/auth/me/preferencias",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("tema", "arcoiris"),
                        conToken(token)),
                String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // Y quedo guardado: el GET siguiente lo devuelve sin releer nada mas.
        assertThat(http.exchange("/api/auth/me", HttpMethod.GET,
                new HttpEntity<>(conToken(token)), MAPA)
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

    /**
     * Sin `@Valid`, `CredencialesService` llamaba `hasher.matches(null,
     * hashVigente)` antes de cualquier guard: `Argon2PasswordEncoder` no
     * protege un `rawPassword` nulo, asi que salia NPE -> `handleUnexpected`
     * -> 500. Con `@Valid`, el `@NotBlank` de `actual` lo ataja antes de
     * llegar al servicio.
     */
    @Test
    @DisplayName("POST /me/password sin 'actual' devuelve 400, no 500")
    void passwordSinActualDevuelve400() {
        String token = login();

        ResponseEntity<String> respuesta = http.exchange("/api/auth/me/password",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("nueva", "OtraLarga123!"), conToken(token)),
                String.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    // ---------- helpers ----------

    private String login() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<Map<String, Object>> respuesta = http.exchange("/api/auth/login", HttpMethod.POST,
                new HttpEntity<>(Map.of("email", "admin@cumbre.demo", "password", "Demo123!"), headers),
                MAPA);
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
