package folio;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Contenedor Postgres 16 compartido (patrón singleton) para todos los IT.
 * Flyway aplica las migraciones reales; DEMO_MODE va apagado para que cada
 * test controle sus propios datos.
 */
@SpringBootTest(properties = {
        "app.demo-mode=false",
        "liquid.ai.provider=mock"
})
public abstract class PostgresITBase {

    static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    static {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }
}
