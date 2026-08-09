package liquid.cuenta;

import java.util.Map;
import java.util.Optional;

/**
 * PUERTO. Lo que liquid-core necesita de la tabla `usuario` de cada proyecto,
 * sin saber como esta hecha.
 *
 * Por que un puerto y no SQL aqui: `usuario` no es una tabla de la fundacion y
 * las cinco no coinciden. Atrio y Folio usan JPA (y liquid-core no tiene JPA);
 * Pulso la pone en el esquema `app`; Folio le anade `rol`. Un SQL compartido
 * tendria que hornear una de las dos formas y romperia en la otra.
 *
 * CONTRATO PARA QUIEN LO IMPLEMENTE (Fase C):
 * - `emailEnUsoPorOtro` compara SIN distinguir mayusculas (`lower(email)`),
 *   aunque la restriccion de la tabla sea `email text UNIQUE` y por tanto
 *   sensible. Es lo que ya hacen Savia, Pulso y Cauce al buscar por correo, y
 *   evita que `A@x.com` y `a@x.com` coexistan: si eso pasa, el login por
 *   `lower(email)` de esos tres casa con dos filas.
 * - `actualizarPerfil` y `actualizarHash` deben ser atomicos respecto a la
 *   transaccion del llamador: liquid-core no abre transacciones propias aqui.
 * - `preferenciasDe` devuelve un mapa VACIO —nunca null— si el usuario no ha
 *   elegido nada.
 */
public interface CuentaStore {

    /** El hash Argon2id vigente, o vacio si el usuario ya no existe. */
    Optional<String> hashDe(long usuarioId);

    void actualizarHash(long usuarioId, String hashNuevo);

    /** true si OTRO usuario distinto de `usuarioId` ya tiene ese correo (sin distinguir mayusculas). */
    boolean emailEnUsoPorOtro(String email, long usuarioId);

    /**
     * @return true si se actualizo una fila. Devuelve false si el usuario ya
     *         no existe; NO lances: sin esto, un UPDATE de 0 filas en
     *         JdbcTemplate (Savia, Pulso, Cauce) responderia 200 "guardado" sin
     *         haber guardado nada, mientras que JPA (Atrio, Folio) lanzaria y
     *         daria 500 — el mismo caso, dos mentiras distintas segun el
     *         proyecto. CuentaService traduce el false a un 401 unico.
     */
    boolean actualizarPerfil(long usuarioId, String nombre, String email);

    /**
     * Nunca null: un mapa vacio si no hay preferencias guardadas.
     *
     * CONTRATO ADICIONAL: CuentaService usa este metodo como la LECTURA de un
     * read-modify-write (lee, funde el parche, escribe) dentro de la MISMA
     * transaccion que abre @Transactional en el metodo publico. Bajo READ
     * COMMITTED (el default de Postgres), dos peticiones concurrentes sobre el
     * mismo usuario leerian ambas el estado viejo y la segunda en escribir
     * pisaria a la primera con un valor calculado sobre datos obsoletos —
     * @Transactional serializa los UPDATE, pero no evita que el segundo
     * calcule su fundido sobre un SELECT que ya no es cierto. Por eso la
     * implementacion DEBE bloquear la fila al leerla: `SELECT ... FOR UPDATE`
     * en Savia, Pulso y Cauce; `@Lock(LockModeType.PESSIMISTIC_WRITE)` en Atrio
     * y Folio. Hoy es inobservable porque solo existe una clave (`tema`) y
     * ambos escritores producen la misma forma; se vuelve real en cuanto exista
     * una segunda clave (idioma, densidad...) y dos dispositivos las cambien en
     * la misma ventana — sin el bloqueo, una de las dos desaparece sin error.
     * No quites el bloqueo por parecer innecesario: la ausencia de sintoma no
     * es ausencia de carrera.
     */
    Map<String, Object> preferenciasDe(long usuarioId);

    /**
     * @return true si se actualizo una fila. Devuelve false si el usuario ya
     *         no existe; NO lances (mismo motivo que {@link #actualizarPerfil}).
     */
    boolean actualizarPreferencias(long usuarioId, Map<String, Object> preferencias);
}
