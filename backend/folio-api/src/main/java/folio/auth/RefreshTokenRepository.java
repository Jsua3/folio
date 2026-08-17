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
     * como vive la tabla. El `CAST(:jti AS text)` evita `could not determine
     * data type` cuando `:jti` es null y solo aparece en un `IS NULL`. Con el
     * bindeo actual de Hibernate/pgjdbc el `String jti` nulo ya llega tipado
     * como `Types.VARCHAR` (verificado con
     * `-Dlogging.level.org.hibernate.orm.jdbc.bind=TRACE`), asi que el CAST no
     * hace falta HOY para que este metodo funcione — pero si la URL JDBC
     * llevara `stringtype=unspecified`, pgjdbc mandaria ese nulo con OID 0 y
     * el fallo volveria. Se conserva por eso y por paridad con el resto del
     * portafolio.
     *
     * Los dos atributos de `@Modifying` son necesarios JUNTOS, no por separado:
     *
     * - `clearAutomatically`: este UPDATE es nativo y masivo, asi que puentea
     *   el contexto de persistencia. Cualquier `RefreshToken` cargado antes en
     *   la misma transaccion —como el `findById` de `AuthService.refresh`
     *   (lineas 66-75)— quedaria con `revocado` desactualizado en cache si no
     *   se limpia.
     * - `flushAutomatically`: sin el, ese `clearAutomatically` es peligroso.
     *   `CredencialesService.cambiarContrasena` (liquid-core) muta un
     *   `Usuario` gestionado via `CuentaStoreJpa.actualizarHash` y, en la
     *   linea siguiente, llama a este metodo. Si el `clear()` posterior a la
     *   query desprende ese `Usuario` sucio ANTES de que su UPDATE se haya
     *   escrito, el cambio de hash se pierde: no hay excepcion, la respuesta
     *   es 2xx, las sesiones se revocan igual, y la contrasena nueva nunca
     *   llega a la base. `flushAutomatically` fuerza ese UPDATE antes del
     *   `clear()`, asi que la mutacion pendiente ya esta en la base cuando el
     *   contexto se limpia.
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
