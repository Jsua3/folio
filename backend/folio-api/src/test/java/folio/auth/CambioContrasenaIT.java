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

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * El invariante del conjunto: la cookie de refresh es lo unico que identifica
 * la sesion en curso, porque no hay ningun hilo entre el access token y su
 * refresh (D-061).
 */
class CambioContrasenaIT extends HttpITBase {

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

        ResponseEntity<Map> respuesta = http.exchange("/api/auth/me/password", HttpMethod.POST,
                new HttpEntity<>(Map.of("actual", "Demo123!", "nueva", "NuevaLarga123!"), cabeceras),
                Map.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).containsEntry("sesionesRevocadas", 2);

        // La de escritorio sigue pudiendo refrescar; las otras dos, no.
        assertThat(refrescar(escritorio).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(refrescar(movil).getStatusCode().is4xxClientError()).isTrue();
        assertThat(refrescar(tablet).getStatusCode().is4xxClientError()).isTrue();
    }

    @Test
    @DisplayName("SIN cookie caen todas, incluida la que llamo: no se pudo identificar cual era")
    void sinCookieCaenTodas() {
        Sesion movil = entrar();
        Sesion escritorio = entrar();

        ResponseEntity<Map> respuesta = http.exchange("/api/auth/me/password", HttpMethod.POST,
                new HttpEntity<>(Map.of("actual", "Demo123!", "nueva", "NuevaLarga123!"),
                        conToken(escritorio.accessToken)),
                Map.class);

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).containsEntry("sesionesRevocadas", 2);
        assertThat(refrescar(escritorio).getStatusCode().is4xxClientError()).isTrue();
        assertThat(refrescar(movil).getStatusCode().is4xxClientError()).isTrue();
    }

    @Test
    @DisplayName("la contrasena nueva es la que sirve para volver a entrar")
    void laNuevaContrasenaEsLaQueVale() {
        Sesion sesion = entrar();
        HttpHeaders cabeceras = conToken(sesion.accessToken);
        cabeceras.add(HttpHeaders.COOKIE, "folio_refresh=" + sesion.refreshCookie);

        http.exchange("/api/auth/me/password", HttpMethod.POST,
                new HttpEntity<>(Map.of("actual", "Demo123!", "nueva", "NuevaLarga123!"), cabeceras),
                Map.class);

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

    @SuppressWarnings("unchecked")
    private Sesion entrar() {
        ResponseEntity<Map> respuesta = http.postForEntity("/api/auth/login",
                Map.of("email", "admin@cumbre.demo", "password", "Demo123!"), Map.class);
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
