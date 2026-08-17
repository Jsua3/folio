package folio.auth;

import folio.HttpITBase;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import static org.assertj.core.api.Assertions.assertThat;

/** Los tres endpoints de cuenta sobre HTTP real. */
class CuentaHttpIT extends HttpITBase {

    @Autowired
    private TestRestTemplate http;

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
}
