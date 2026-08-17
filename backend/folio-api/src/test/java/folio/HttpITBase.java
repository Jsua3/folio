package folio;

import org.springframework.boot.test.context.SpringBootTest;

/**
 * Base de los IT que necesitan un servidor HTTP real.
 *
 * Re-anota @SpringBootTest para subir el servidor en un puerto aleatorio: la
 * anotacion de la subclase gana sobre la de PostgresITBase, pero el contenedor
 * estatico y el @DynamicPropertySource se heredan, asi que sigue habiendo UN
 * solo Postgres para toda la suite.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.demo-mode=false", "liquid.ai.provider=mock"})
public abstract class HttpITBase extends PostgresITBase {
}
