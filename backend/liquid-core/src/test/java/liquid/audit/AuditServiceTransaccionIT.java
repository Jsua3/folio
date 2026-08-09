package liquid.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;

/**
 * Que le pasa DE VERDAD a la operacion de negocio cuando el INSERT de
 * auditoria falla dentro de su transaccion.
 *
 * <p>Existe porque la frase que describia esto en el javadoc de
 * {@link AuditService} se escribio mal dos veces seguidas, las dos por
 * razonamiento y no por medicion: primero «la auditoria nunca tumba la
 * operacion de negocio» (falso), despues «el COMMIT revienta con un 500»
 * (tambien falso en el caso normal). Este arnes fija la semantica real contra
 * PostgreSQL 16, que es la unica autoridad sobre esto.
 *
 * <p>El fallo se provoca con {@code accion = null} contra la columna
 * {@code accion text NOT NULL}: un 23502 del lado del servidor, que es lo que
 * hace falta para que PostgreSQL marque la transaccion como abortada. Un fallo
 * del lado de Java (una excepcion antes de llegar al servidor) no reproduciria
 * nada de esto.
 */
@Testcontainers
class AuditServiceTransaccionIT {

    @Container
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine");

    static JdbcTemplate jdbc;
    static AuditService auditoria;
    static TransactionTemplate tx;
    static TransactionTemplate txRequiresNew;

    @BeforeAll
    static void setUp() throws Exception {
        var ds = new DriverManagerDataSource(pg.getJdbcUrl(), pg.getUsername(), pg.getPassword());
        jdbc = new JdbcTemplate(ds);
        try (var in = AuditServiceTransaccionIT.class.getResourceAsStream("/liquid/sql/liquid-core-tables.sql")) {
            jdbc.execute(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
        // Tabla de negocio de juguete: hace de "usuario.hash", que es lo que
        // cambia CredencialesService justo antes de auditar.
        jdbc.execute("CREATE TABLE IF NOT EXISTS negocio (id int PRIMARY KEY, valor text NOT NULL)");

        auditoria = new AuditService(jdbc, new ObjectMapper());
        var gestor = new DataSourceTransactionManager(ds);
        tx = new TransactionTemplate(gestor);
        txRequiresNew = new TransactionTemplate(gestor);
        txRequiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @BeforeEach
    void limpiar() {
        jdbc.update("DELETE FROM negocio");
        jdbc.update("DELETE FROM audit_log");
    }

    /** Dispara un 23502 del lado del servidor: accion es NOT NULL. */
    private void auditarFallando() {
        auditoria.record(1L, null, "usuario", "1", Map.of("k", "v"), "127.0.0.1");
    }

    private boolean negocioPersistido() {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM negocio WHERE id = 1", Integer.class);
        return n != null && n == 1;
    }

    /**
     * EL CASO NORMAL, y el que importa: el llamador escribe, audita (falla), y
     * no vuelve a tocar la conexion. Nadie se entera de nada.
     */
    @Test
    void auditoriaFallidaSinNadaDetras_elClienteVeExitoYElCambioDesaparece() {
        Throwable subioAlgo = catchThrowable(() -> tx.executeWithoutResult(estado -> {
            jdbc.update("INSERT INTO negocio (id, valor) VALUES (1, 'contrasena-nueva')");
            auditarFallando();
        }));

        assertThat(subioAlgo)
                .as("el COMMIT de una transaccion abortada NO revienta: pgjdbc lo convierte en "
                        + "ROLLBACK y devuelve sin error, asi que el llamador cree que fue bien")
                .isNull();
        assertThat(negocioPersistido())
                .as("...pero el cambio de negocio no esta: se perdio en silencio")
                .isFalse();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM audit_log", Integer.class))
                .as("y la fila de auditoria tampoco esta, obviamente")
                .isZero();
    }

    /**
     * La otra mitad de la regla: lo que decide si el fallo es visible o mudo no
     * es el ORM, es si ALGO MAS toca la conexion despues del fallo. Cualquier
     * sentencia posterior choca contra «current transaction is aborted».
     *
     * <p>Esto es exactamente lo que produce un flush pendiente de JPA en el
     * commit — por eso la ruta JPA de Atrio y Folio tiende a fallar ruidosa
     * mientras la de JdbcTemplate de Savia, Pulso y Cauce falla muda.
     */
    @Test
    void auditoriaFallidaConUnaSentenciaDetras_elErrorSiSubeAlLlamador() {
        assertThatThrownBy(() -> tx.executeWithoutResult(estado -> {
            jdbc.update("INSERT INTO negocio (id, valor) VALUES (1, 'contrasena-nueva')");
            auditarFallando();
            // Una lectura inocente. Basta para destapar el fallo.
            jdbc.queryForObject("SELECT 1", Integer.class);
        })).as("cualquier sentencia posterior choca con «current transaction is aborted»")
                .isNotNull();

        assertThat(negocioPersistido())
                .as("el cambio se pierde igual: lo unico que cambia es si el cliente se entera")
                .isFalse();
    }

    /**
     * El remedio que el javadoc de {@link AuditService} prescribe, medido: con
     * la auditoria en su propia transaccion, su fallo se queda encerrado ahi y
     * la operacion de negocio sobrevive y commitea.
     */
    @Test
    void conRequiresNewLaAuditoriaFallaSolaYElNegocioSobrevive() {
        Throwable subioAlgo = catchThrowable(() -> tx.executeWithoutResult(estado -> {
            jdbc.update("INSERT INTO negocio (id, valor) VALUES (1, 'contrasena-nueva')");
            txRequiresNew.executeWithoutResult(propio -> auditarFallando());
        }));

        assertThat(subioAlgo).as("la auditoria fallida ya no contamina al llamador").isNull();
        assertThat(negocioPersistido())
                .as("y AHORA si: el cambio de negocio queda commiteado, que es todo el objetivo")
                .isTrue();
    }
}
