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
     * Los dos atributos de `@Modifying`, y por que NINGUNO de los dos es
     * indispensable hoy pero los dos se conservan de todos modos:
     *
     * - `clearAutomatically` seria necesario SOLO si un llamador cargara un
     *   `RefreshToken` GESTIONADO en la misma transaccion que esta consulta:
     *   el UPDATE es nativo y masivo, asi que puentea el contexto de
     *   persistencia, y ese `RefreshToken` en cache quedaria con `revocado`
     *   desactualizado si no se limpia. Hoy no existe ese llamador:
     *   `revocarTodasMenos` tiene una unica cadena de llamada —
     *   `SesionesStoreJpa` <- `CredencialesService.cambiarContrasena`, que
     *   depende de cuatro puertos y nunca toca `RefreshTokenRepository`—, y
     *   `AuthService.refresh` (que si hace `findById` sobre esta misma tabla)
     *   corre en otra peticion y otra transaccion. No existe hoy ninguna
     *   transaccion en la que convivan un `RefreshToken` gestionado y esta
     *   consulta. Se conserva como cinturon explicito para el dia en que un
     *   llamador futuro rompa ese aislamiento.
     * - `flushAutomatically` es hoy igual de REDUNDANTE, no necesario junto con el
     *   anterior: por ser esta consulta nativa y no declarar query spaces,
     *   Hibernate flushea el contexto de persistencia ENTERO antes de
     *   ejecutarla (`NativeQueryImpl#prepareForExecution` en Hibernate 6, cuyo
     *   guardian `shouldFlush()` exige transaccion en curso y FlushMode
     *   ALWAYS o AUTO con `isJpaBootstrap()` — Spring Boot arranca Hibernate
     *   por el proveedor JPA, asi que esto ultimo es true). Verificado con
     *   `-Dlogging.level.org.hibernate.SQL=TRACE` quitando el atributo: el
     *   `UPDATE usuario` sale ANTES que este `UPDATE refresh_token` de todos
     *   modos. Asi que el `Usuario` sucio que deja `CuentaStoreJpa.actualizarHash`
     *   —llamado por `CredencialesService.cambiarContrasena` justo antes de
     *   invocar este metodo— ya esta escrito en la base cuando
     *   `clearAutomatically` lo desprende, con o sin `flushAutomatically`. Se
     *   conserva como cinturon explicito, para no depender de un detalle
     *   interno de Hibernate que este codigo no enuncia, y porque se vuelve
     *   INDISPENSABLE si esta consulta se reescribe algun dia como JPQL: los
     *   query spaces de un `UPDATE RefreshToken` serian `refresh_token` y
     *   nada mas, `usuario` no entraria en el auto-flush, y entonces si
     *   ocurriria lo que este javadoc describia antes — 2xx, sesiones
     *   revocadas, hash nuevo perdido sin una traza. Esa reescritura es
     *   plausible: el unico motivo de que esta consulta sea nativa hoy es
     *   poder escribir `usuario_id`/`jti` en snake_case tal como vive la
     *   tabla.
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
