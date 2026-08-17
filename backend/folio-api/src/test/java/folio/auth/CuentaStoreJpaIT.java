package folio.auth;

import folio.PostgresITBase;
import liquid.cuenta.CuentaStore;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Contrato de CuentaStore contra PostgreSQL real (javadoc del puerto). */
class CuentaStoreJpaIT extends PostgresITBase {

    @Autowired
    private CuentaStore store;

    @Autowired
    private UsuarioRepository usuarios;

    @Autowired
    private JdbcTemplate jdbc;

    private long id;

    @BeforeEach
    void sembrar() {
        jdbc.update("DELETE FROM refresh_token");
        jdbc.update("DELETE FROM usuario");
        id = usuarios.save(new Usuario("sua@cumbre.demo", "hash-viejo", "Sua",
                Usuario.ROL_ADMIN)).getId();
    }

    @Test
    @DisplayName("hashDe devuelve el hash vigente, y vacio si el usuario no existe")
    void hashDe() {
        assertThat(store.hashDe(id)).contains("hash-viejo");
        assertThat(store.hashDe(id + 9_999)).isEmpty();
    }

    @Test
    @Transactional
    @DisplayName("actualizarHash persiste el hash nuevo")
    void actualizarHash() {
        store.actualizarHash(id, "hash-nuevo");
        usuarios.flush();

        assertThat(jdbc.queryForObject("SELECT hash FROM usuario WHERE id = ?", String.class, id))
                .isEqualTo("hash-nuevo");
    }

    @Test
    @DisplayName("emailEnUsoPorOtro NO distingue mayusculas, y no se acusa a si mismo")
    void emailEnUso() {
        usuarios.save(new Usuario("otra@cumbre.demo", "h", "Otra", Usuario.ROL_VENDEDOR));

        // Distinto usuario, mismo correo en otra caja: es choque.
        assertThat(store.emailEnUsoPorOtro("OTRA@Cumbre.Demo", id)).isTrue();
        // El propio correo del usuario no es choque consigo mismo.
        assertThat(store.emailEnUsoPorOtro("sua@cumbre.demo", id)).isFalse();
    }

    @Test
    @Transactional
    @DisplayName("actualizarPerfil devuelve true al escribir y false si el usuario ya no existe")
    void actualizarPerfil() {
        assertThat(store.actualizarPerfil(id, "Sua Restrepo", "sua2@cumbre.demo")).isTrue();
        usuarios.flush();
        assertThat(jdbc.queryForObject("SELECT nombre FROM usuario WHERE id = ?", String.class, id))
                .isEqualTo("Sua Restrepo");

        /*
         * false y NO excepcion: sin esto, JPA lanzaria y daria 500 mientras los
         * tres proyectos con JdbcTemplate responderian 200 sin haber guardado
         * nada — el mismo caso, dos mentiras distintas (javadoc del puerto).
         */
        assertThat(store.actualizarPerfil(id + 9_999, "Nadie", "nadie@x.co")).isFalse();
    }

    @Test
    @DisplayName("preferenciasDe devuelve mapa VACIO, nunca null, cuando no hay nada guardado")
    @Transactional
    void preferenciasVacias() {
        assertThat(store.preferenciasDe(id)).isNotNull().isEmpty();
        assertThat(store.preferenciasDe(id + 9_999)).isNotNull().isEmpty();
    }

    @Test
    @Transactional
    @DisplayName("las preferencias hacen ida y vuelta por jsonb sin doble codificacion")
    void preferenciasIdaYVuelta() {
        assertThat(store.actualizarPreferencias(id, Map.of("tema", "claro"))).isTrue();
        usuarios.flush();

        assertThat(store.preferenciasDe(id)).containsExactly(Map.entry("tema", "claro"));
        /*
         * Se comprueba tambien el TEXTO de la columna. Si Hibernate serializara
         * el String como un valor JSON en vez de como documento, la columna
         * guardaria "\"{\\\"tema\\\":\\\"claro\\\"}\"" y el mapa seguiria yendo
         * y viniendo bien por Jackson: el bug seria invisible desde Java y solo
         * aparecereria al consultar la base desde fuera.
         */
        assertThat(jdbc.queryForObject("SELECT preferencias ->> 'tema' FROM usuario WHERE id = ?",
                String.class, id)).isEqualTo("claro");
    }

    @Test
    @Transactional
    @DisplayName("actualizarPreferencias devuelve false si el usuario ya no existe")
    void preferenciasDeFantasma() {
        assertThat(store.actualizarPreferencias(id + 9_999, Map.of("tema", "claro"))).isFalse();
    }
}
