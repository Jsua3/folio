package liquid.idempotency;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Contrato de idempotencia (§4) contra PostgreSQL real:
 * misma clave → un solo efecto, incluso bajo concurrencia (patrón webhook).
 */
@Testcontainers
class IdempotencyServiceIT {

    @Container
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine");

    static JdbcTemplate jdbc;
    static IdempotencyService service;

    @BeforeAll
    static void setUp() throws Exception {
        var ds = new DriverManagerDataSource(pg.getJdbcUrl(), pg.getUsername(), pg.getPassword());
        jdbc = new JdbcTemplate(ds);
        try (var in = IdempotencyServiceIT.class.getResourceAsStream("/liquid/sql/liquid-core-tables.sql")) {
            jdbc.execute(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
        service = new IdempotencyService(jdbc, new ObjectMapper());
    }

    @BeforeEach
    void clean() {
        jdbc.update("DELETE FROM idempotency_key");
    }

    @Test
    void laMismaClaveNoReejecutaYDevuelveLaRespuestaAlmacenada() {
        AtomicInteger efectos = new AtomicInteger();

        String primera = service.execute("wompi:evt-001", String.class, () -> {
            efectos.incrementAndGet();
            return "pago-aprobado";
        });
        String repetida = service.execute("wompi:evt-001", String.class, () -> {
            efectos.incrementAndGet();
            return "NUNCA-DEBE-VERSE";
        });

        assertThat(efectos.get()).isEqualTo(1);
        assertThat(primera).isEqualTo("pago-aprobado");
        assertThat(repetida).isEqualTo("pago-aprobado");
    }

    @Test
    void dosHilosConLaMismaClaveProducenUnSoloEfecto() throws Exception {
        AtomicInteger efectos = new AtomicInteger();
        CountDownLatch arranque = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<String> f1 = pool.submit(() -> {
                arranque.await();
                return service.execute("wompi:evt-race", String.class, () -> {
                    efectos.incrementAndGet();
                    sleep(300);
                    return "procesado";
                });
            });
            Future<String> f2 = pool.submit(() -> {
                arranque.await();
                return service.execute("wompi:evt-race", String.class, () -> {
                    efectos.incrementAndGet();
                    sleep(300);
                    return "procesado";
                });
            });
            arranque.countDown();

            assertThat(f1.get(15, TimeUnit.SECONDS)).isEqualTo("procesado");
            assertThat(f2.get(15, TimeUnit.SECONDS)).isEqualTo("procesado");
            assertThat(efectos.get()).as("la operación corre exactamente una vez").isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void unaOperacionFallidaLiberaLaClaveParaReintentar() {
        assertThatThrownBy(() -> service.execute("evt-flaky", String.class, () -> {
            throw new IllegalStateException("proveedor caído");
        })).isInstanceOf(IllegalStateException.class);

        String reintento = service.execute("evt-flaky", String.class, () -> "recuperado");
        assertThat(reintento).isEqualTo("recuperado");
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
