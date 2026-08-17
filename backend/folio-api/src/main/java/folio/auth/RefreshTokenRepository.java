package folio.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, String> {

    @Modifying
    @Query("UPDATE RefreshToken t SET t.revocado = true WHERE t.usuarioId = :usuarioId")
    void revocarTodosDelUsuario(Long usuarioId);

    /**
     * Revoca las sesiones VIVAS del usuario salvo la de `jti`; con `jti` null,
     * todas. Devuelve cuantas revoco.
     *
     * `revocado = false` en el WHERE no es una optimizacion: sin el, el contador
     * incluiria sesiones ya revocadas y le diriamos al usuario que cerramos
     * sesiones que llevaban dias cerradas.
     *
     * Nativa, no JPQL, para poder escribir `usuario_id`/`jti` en snake_case tal
     * como vive la tabla. El `CAST(:jti AS text)` se conserva por paridad con
     * el resto del portafolio y como cinturon de seguridad, pero AQUI no evita
     * ningun fallo real: medido con `-Dlogging.level.org.hibernate.orm.jdbc.bind=TRACE`,
     * Hibernate ya envia el `:jti` nulo como `binding parameter (n:VARCHAR) <-
     * [null]` en las DOS ocurrencias — sabe el tipo por la firma del metodo
     * (`String jti`) y se lo declara a PostgreSQL vía `setNull(i, VARCHAR)`, asi
     * que el `IS NULL` nunca queda sin contexto. La quitada de los CAST es la
     * mutacion de la Task 4 que **no** se pudo cazar en Folio (documentado en el
     * informe de la tarea): el fallo `could not determine data type` que si
     * describe Savia es propio de un `jti` nulo bindeado por JdbcTemplate
     * (`Object[]` sin tipo declarado), no de este camino via JPA.
     *
     * `clearAutomatically` porque CredencialesService puede tener entidades
     * RefreshToken gestionadas en la misma transaccion: sin limpiar, el estado
     * de la sesion del contexto de persistencia quedaria por delante del de la
     * base.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE refresh_token
               SET revocado = true
             WHERE usuario_id = :usuarioId
               AND revocado = false
               AND (CAST(:jti AS text) IS NULL OR jti <> CAST(:jti AS text))
            """, nativeQuery = true)
    int revocarTodasMenos(@Param("usuarioId") long usuarioId, @Param("jti") String jti);
}
