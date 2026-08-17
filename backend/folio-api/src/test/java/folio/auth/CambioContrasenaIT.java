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

/**
 * El invariante del conjunto: la cookie de refresh es lo unico que identifica
 * la sesion en curso, porque no hay ningun hilo entre el access token y su
 * refresh (D-061).
 */
class CambioContrasenaIT extends HttpITBase {

    // Evita el `Map` crudo: TestRestTemplate.exchange con esta referencia
    // devuelve un ResponseEntity<Map<String, Object>> tipado de verdad, sin el
    // aviso de "unchecked or unsafe operations" que dejaba el `Map.class` raw
    // al pasar por assertThat(Map) de AssertJ.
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

    @Test
    @DisplayName("con la cookie, la sesion que cambia la contrasena sobrevive y las demas caen")
    void laCookieSalvaLaSesionEnCurso() {
        Sesion movil = entrar();
        Sesion escritorio = entrar();
        Sesion tablet = entrar();

        // Cambia desde 'escritorio', mandando SU cookie.
        HttpHeaders cabeceras = conToken(escritorio.accessToken);
        cabeceras.add(HttpHeaders.COOKIE, "folio_refresh=" + escritorio.refreshCookie);

        ResponseEntity<Map<String, Object>> respuesta = http.exchange("/api/auth/me/password", HttpMethod.POST,
                new HttpEntity<>(Map.of("actual", "Demo123!", "nueva", "NuevaLarga123!"), cabeceras),
                MAPA);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).containsEntry("sesionesRevocadas", 2);

        // La de escritorio sigue pudiendo refrescar; las otras dos, no: el
        // refresh reusado siempre sale de AuthService.refresh como
        // ApiException(UNAUTHORIZED, ...) (refresh-desconocido si el jti ya no
        // esta, o refresh-reusado si sigue pero revocado), asi que 401 es el
        // codigo real y no cualquier 4xx.
        assertThat(refrescar(escritorio).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(refrescar(movil).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(refrescar(tablet).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    @DisplayName("SIN cookie caen todas, incluida la que llamo: no se pudo identificar cual era")
    void sinCookieCaenTodas() {
        Sesion movil = entrar();
        Sesion escritorio = entrar();

        ResponseEntity<Map<String, Object>> respuesta = http.exchange("/api/auth/me/password", HttpMethod.POST,
                new HttpEntity<>(Map.of("actual", "Demo123!", "nueva", "NuevaLarga123!"),
                        conToken(escritorio.accessToken)),
                MAPA);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).containsEntry("sesionesRevocadas", 2);
        assertThat(refrescar(escritorio).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(refrescar(movil).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    @DisplayName("la contrasena nueva es la que sirve para volver a entrar")
    void laNuevaContrasenaEsLaQueVale() {
        Sesion sesion = entrar();
        HttpHeaders cabeceras = conToken(sesion.accessToken);
        cabeceras.add(HttpHeaders.COOKIE, "folio_refresh=" + sesion.refreshCookie);

        // Sin comprobar el estado aqui, un 500 del propio cambio se leeria
        // como "la contrasena vieja sigue valiendo" en vez de lo que de
        // verdad paso: el endpoint fallo y ninguna de las dos aserciones de
        // abajo dice por que.
        ResponseEntity<Map<String, Object>> cambio = http.exchange("/api/auth/me/password", HttpMethod.POST,
                new HttpEntity<>(Map.of("actual", "Demo123!", "nueva", "NuevaLarga123!"), cabeceras),
                MAPA);
        assertThat(cambio.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(http.postForEntity("/api/auth/login",
                Map.of("email", "admin@cumbre.demo", "password", "Demo123!"), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(http.postForEntity("/api/auth/login",
                Map.of("email", "admin@cumbre.demo", "password", "NuevaLarga123!"), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    // ---------- helpers ----------

    private record Sesion(String accessToken, String refreshCookie) {
    }

    private Sesion entrar() {
        HttpHeaders cabeceras = new HttpHeaders();
        cabeceras.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<Map<String, Object>> respuesta = http.exchange("/api/auth/login", HttpMethod.POST,
                new HttpEntity<>(Map.of("email", "admin@cumbre.demo", "password", "Demo123!"), cabeceras),
                MAPA);
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        return new Sesion((String) respuesta.getBody().get("accessToken"),
                valorDeCookie(respuesta.getHeaders().get(HttpHeaders.SET_COOKIE)));
    }

    private ResponseEntity<String> refrescar(Sesion sesion) {
        HttpHeaders cabeceras = new HttpHeaders();
        cabeceras.setContentType(MediaType.APPLICATION_JSON);
        cabeceras.add(HttpHeaders.COOKIE, "folio_refresh=" + sesion.refreshCookie);
        return http.exchange("/api/auth/refresh", HttpMethod.POST,
                new HttpEntity<>(Map.of(), cabeceras), String.class);
    }

    /** `folio_refresh=<jwt>; Path=/api/auth; …` → el <jwt> y nada mas. */
    private String valorDeCookie(List<String> setCookie) {
        assertThat(setCookie).isNotNull().isNotEmpty();
        return setCookie.stream()
                .filter(c -> c.startsWith("folio_refresh="))
                .findFirst()
                .map(c -> c.substring("folio_refresh=".length()).split(";")[0])
                .orElseThrow(() -> new AssertionError("no vino la cookie de refresh"));
    }

    private HttpHeaders conToken(String token) {
        HttpHeaders cabeceras = new HttpHeaders();
        cabeceras.setBearerAuth(token);
        cabeceras.setContentType(MediaType.APPLICATION_JSON);
        return cabeceras;
    }
}
