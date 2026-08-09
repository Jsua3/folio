package liquid.security;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET = "clave-de-pruebas-de-al-menos-32-bytes!!";
    private static final Instant NOW = Instant.parse("2026-07-06T10:00:00Z");

    private JwtProperties props;
    private JwtService jwt;
    private final AuthPrincipal sua = new AuthPrincipal(7L, "sua@demo.app", List.of("OWNER"), 42L);

    @BeforeEach
    void setUp() {
        props = new JwtProperties(SECRET, "coleccion-liquida", Duration.ofMinutes(15), Duration.ofDays(7));
        jwt = new JwtService(props, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void accessTokenViajaIdaYVueltaConTodosLosClaims() {
        TokenPair pair = jwt.issue(sua);
        AuthPrincipal parsed = jwt.validateAccess(pair.accessToken());

        assertThat(parsed.userId()).isEqualTo(7L);
        assertThat(parsed.email()).isEqualTo("sua@demo.app");
        assertThat(parsed.roles()).containsExactly("OWNER");
        assertThat(parsed.tenantId()).isEqualTo(42L);
        assertThat(parsed.hasRole("OWNER")).isTrue();
        assertThat(parsed.hasRole("STAFF")).isFalse();
    }

    @Test
    void accessTokenExpiraALos15Minutos() {
        TokenPair pair = jwt.issue(sua);

        JwtService despues = new JwtService(props,
                Clock.fixed(NOW.plus(Duration.ofMinutes(16)), ZoneOffset.UTC));
        assertThatThrownBy(() -> despues.validateAccess(pair.accessToken()))
                .isInstanceOf(ExpiredJwtException.class);

        JwtService dentroDeVentana = new JwtService(props,
                Clock.fixed(NOW.plus(Duration.ofMinutes(14)), ZoneOffset.UTC));
        assertThat(dentroDeVentana.validateAccess(pair.accessToken()).userId()).isEqualTo(7L);
    }

    @Test
    void refreshTokenNoSirveComoAccessToken() {
        TokenPair pair = jwt.issue(sua);
        assertThatThrownBy(() -> jwt.validateAccess(pair.refreshToken()))
                .isInstanceOf(JwtException.class)
                .hasMessageContaining("access");
    }

    @Test
    void rotacionEmiteJtiNuevoYDevuelveElAnteriorParaInvalidarlo() {
        TokenPair original = jwt.issue(sua);
        TokenPair rotado = jwt.rotate(original.refreshToken(), sua);

        assertThat(rotado.refreshJti()).isNotEqualTo(original.refreshJti());
        assertThat(rotado.previousRefreshJti()).isEqualTo(original.refreshJti());
        assertThat(jwt.validateAccess(rotado.accessToken()).userId()).isEqualTo(7L);
    }

    @Test
    void unAccessTokenNoPuedeRotarse() {
        TokenPair pair = jwt.issue(sua);
        assertThatThrownBy(() -> jwt.rotate(pair.accessToken(), sua))
                .isInstanceOf(JwtException.class)
                .hasMessageContaining("refresh");
    }

    @Test
    void secretoCortoFallaRapidoAlConstruir() {
        JwtProperties debil = new JwtProperties("corto", null, null, null);
        assertThatThrownBy(() -> new JwtService(debil))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32 bytes");
    }

    @Test
    void refreshJti_devuelve_el_jti_que_se_acuno_en_el_refresh() {
        JwtService jwt = new JwtService(props);
        TokenPair par = jwt.issue(new AuthPrincipal(7L, "sua@demo.co", List.of("USUARIO"), null));

        assertThat(jwt.refreshJti(par.refreshToken())).isEqualTo(par.refreshJti());
    }

    @Test
    void refreshJti_rechaza_un_access_token_aunque_su_firma_sea_buena() {
        // Es la defensa que importa: sin ella, presentar el access token como si
        // fuera el refresh preservaria una sesion que nadie ha demostrado tener.
        JwtService jwt = new JwtService(props);
        TokenPair par = jwt.issue(new AuthPrincipal(7L, "sua@demo.co", List.of("USUARIO"), null));

        assertThatThrownBy(() -> jwt.refreshJti(par.accessToken()))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void refreshJti_rechaza_un_token_con_firma_ajena() {
        JwtService jwt = new JwtService(props);
        // JwtProperties es un record: constructor canonico, sin setters. Los TTL
        // nulos los rellena su constructor compacto.
        JwtProperties otras = new JwtProperties(
                "otro-secreto-de-al-menos-32-bytes-de-longitud!!", props.issuer(), null, null);
        TokenPair ajeno = new JwtService(otras)
                .issue(new AuthPrincipal(7L, "sua@demo.co", List.of("USUARIO"), null));

        assertThatThrownBy(() -> jwt.refreshJti(ajeno.refreshToken()))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void refreshJti_con_token_nulo_es_JwtException_no_IllegalArgumentException() {
        // Sin este guard, parse(null) lanza IllegalArgumentException -no
        // JwtException-, y el manejador global la deja caer en el catch-all de
        // Exception -> 500, en vez del 401 que le corresponde a un problema de
        // autenticacion.
        assertThatThrownBy(() -> jwt.refreshJti(null))
                .isInstanceOf(JwtException.class)
                .isNotInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void refreshJti_con_token_en_blanco_es_JwtException_no_IllegalArgumentException() {
        assertThatThrownBy(() -> jwt.refreshJti("   "))
                .isInstanceOf(JwtException.class)
                .isNotInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void refreshJti_rechaza_un_refresh_caducado() {
        Clock ayer = Clock.fixed(Instant.parse("2026-08-01T10:00:00Z"), ZoneOffset.UTC);
        TokenPair viejo = new JwtService(props, ayer)
                .issue(new AuthPrincipal(7L, "sua@demo.co", List.of("USUARIO"), null));

        Clock muyDespues = Clock.fixed(Instant.parse("2026-09-01T10:00:00Z"), ZoneOffset.UTC);
        JwtService ahora = new JwtService(props, muyDespues);

        assertThatThrownBy(() -> ahora.refreshJti(viejo.refreshToken()))
                .isInstanceOf(JwtException.class);
    }
}
