package folio.auth;

import folio.PostgresITBase;
import liquid.cuenta.SesionesStore;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

/** Contrato de SesionesStore: Folio modela la revocacion como `revocado boolean`. */
class SesionesStoreJpaIT extends PostgresITBase {

    @Autowired
    private SesionesStore store;

    @Autowired
    private RefreshTokenRepository tokens;

    @Autowired
    private UsuarioRepository usuarios;

    @Autowired
    private JdbcTemplate jdbc;

    private long usuarioId;
    private long otroId;

    @BeforeEach
    void sembrar() {
        jdbc.update("DELETE FROM refresh_token");
        jdbc.update("DELETE FROM usuario");
        usuarioId = usuarios.save(new Usuario("sua@cumbre.demo", "h", "Sua", Usuario.ROL_ADMIN)).getId();
        otroId = usuarios.save(new Usuario("otra@cumbre.demo", "h", "Otra", Usuario.ROL_VENDEDOR)).getId();

        Instant manana = Instant.now().plusSeconds(86_400);
        tokens.save(new RefreshToken("jti-esta", usuarioId, manana));
        tokens.save(new RefreshToken("jti-otra-1", usuarioId, manana));
        tokens.save(new RefreshToken("jti-otra-2", usuarioId, manana));
        tokens.save(new RefreshToken("jti-ajena", otroId, manana));
        /*
         * jti es un id ASIGNADO (sin @GeneratedValue), asi que a diferencia de
         * Usuario (IDENTITY, que fuerza el INSERT de inmediato) Hibernate puede
         * diferir estos cuatro INSERT hasta el proximo flush. noReRevoca hace un
         * UPDATE por JdbcTemplate crudo antes de llamar al store: sin este flush
         * esa fila fisicamente no existe aun y el UPDATE crudo no afecta a nada
         * (0 filas, en silencio), igual que el patron ya usado en
         * CuentaStoreJpaIT (.flush() antes de leer por JDBC).
         */
        tokens.flush();
    }

    @Test
    @Transactional
    @DisplayName("revoca las demas y deja viva la sesion en curso")
    void conservaLaSesionEnCurso() {
        int revocadas = store.revocarTodasMenos(usuarioId, "jti-esta");

        assertThat(revocadas).isEqualTo(2);
        assertThat(revocado("jti-esta")).isFalse();
        assertThat(revocado("jti-otra-1")).isTrue();
        assertThat(revocado("jti-otra-2")).isTrue();
    }

    @Test
    @Transactional
    @DisplayName("con jti null revoca TODAS: no se pudo identificar la sesion y cerrar de mas es lo honesto")
    void sinJtiRevocaTodas() {
        int revocadas = store.revocarTodasMenos(usuarioId, null);

        assertThat(revocadas).isEqualTo(3);
        assertThat(revocado("jti-esta")).isTrue();
    }

    @Test
    @Transactional
    @DisplayName("no toca las sesiones de otro usuario")
    void noTocaAjenas() {
        store.revocarTodasMenos(usuarioId, null);

        assertThat(revocado("jti-ajena")).isFalse();
    }

    @Test
    @Transactional
    @DisplayName("no cuenta ni re-revoca lo que ya estaba revocado")
    void noReRevoca() {
        jdbc.update("UPDATE refresh_token SET revocado = true WHERE jti = 'jti-otra-1'");

        assertThat(store.revocarTodasMenos(usuarioId, "jti-esta")).isEqualTo(1);
    }

    private boolean revocado(String jti) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT revocado FROM refresh_token WHERE jti = ?", Boolean.class, jti));
    }
}
