package folio.config;

import folio.PostgresITBase;
import folio.auth.Usuario;
import folio.auth.UsuarioRepository;
import liquid.cuenta.CuentaService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * D-068 aplicado a Folio: un fallo del INSERT de auditoria no puede llevarse por
 * delante el cambio de negocio.
 *
 * El fallo se provoca del lado del SERVIDOR —un trigger que revienta— y no con
 * un doble de Java: una excepcion lanzada desde Java no reproduce nada de esto,
 * porque lo que rompe la transaccion es que PostgreSQL la aborte.
 */
class AuditoriaAisladaIT extends PostgresITBase {

    @Autowired
    private CuentaService cuentas;

    @Autowired
    private UsuarioRepository usuarios;

    @Autowired
    private JdbcTemplate jdbc;

    private long id;

    @BeforeEach
    void sembrar() {
        jdbc.update("DELETE FROM refresh_token");
        jdbc.update("DELETE FROM audit_log");
        jdbc.update("DELETE FROM usuario");
        id = usuarios.save(new Usuario("sua@cumbre.demo", "h", "Sua", Usuario.ROL_ADMIN)).getId();

        jdbc.execute("""
                CREATE OR REPLACE FUNCTION revienta_auditoria() RETURNS trigger AS $$
                BEGIN RAISE EXCEPTION 'auditoria caida'; END;
                $$ LANGUAGE plpgsql
                """);
        jdbc.execute("""
                CREATE TRIGGER audit_log_revienta BEFORE INSERT ON audit_log
                FOR EACH ROW EXECUTE FUNCTION revienta_auditoria()
                """);
    }

    @AfterEach
    void limpiar() {
        jdbc.execute("DROP TRIGGER IF EXISTS audit_log_revienta ON audit_log");
    }

    @Test
    @DisplayName("con la auditoria caida, el cambio de perfil SOBREVIVE")
    void elCambioSobrevive() {
        cuentas.actualizarPerfil(id, "Sua Restrepo", "sua2@cumbre.demo", "127.0.0.1");

        assertThat(jdbc.queryForObject("SELECT nombre FROM usuario WHERE id = ?", String.class, id))
                .isEqualTo("Sua Restrepo");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM audit_log", Integer.class)).isZero();
    }

    /**
     * El centinela de que la auditoria SI ocurre cuando nada falla. Sin este
     * test, las dos aserciones de arriba —nombre cambiado y audit_log vacio—
     * seguirian siendo ciertas aunque `CuentaService` dejara de llamar a
     * `auditoria.record` del todo: "aislada de un fallo" y "nunca intentada"
     * son indistinguibles si solo se mira el camino roto. El trigger se suelta
     * aqui, ANTES de llamar al servicio, porque el de @AfterEach solo corre
     * despues de que el test termine.
     */
    @Test
    @DisplayName("sin el trigger que revienta, el cambio de perfil SI se audita")
    void laAuditoriaOcurreCuandoNadaFalla() {
        jdbc.execute("DROP TRIGGER IF EXISTS audit_log_revienta ON audit_log");

        cuentas.actualizarPerfil(id, "Sua Restrepo", "sua3@cumbre.demo", "127.0.0.1");

        assertThat(jdbc.queryForObject("SELECT count(*) FROM audit_log", Integer.class)).isEqualTo(1);
    }
}
