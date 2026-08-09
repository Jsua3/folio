package liquid.cuenta;

/**
 * PUERTO. Revocacion de refresh tokens.
 *
 * Es un puerto por la misma razon que CuentaStore, y ademas por una propia: la
 * revocacion NO se modela igual en los cinco. Atrio y Folio usan
 * `revocado boolean`; Savia, Pulso y Cauce usan `revocado_en timestamptz`
 * (NULL = vivo). Ninguna sentencia SQL sirve para los dos mundos.
 *
 * CONTRATO PARA QUIEN LO IMPLEMENTE (Fase C):
 * - Revoca todas las sesiones VIVAS del usuario salvo la de `jtiConservado`.
 * - Si `jtiConservado` es null, revoca TODAS. Es el caso en que no se pudo
 *   identificar la sesion en curso, y cerrar de mas es la unica opcion honesta.
 * - No debe tocar filas ya revocadas (en Savia/Pulso/Cauce eso pisaria el
 *   `revocado_en` original y falsearia la auditoria).
 * - Devuelve cuantas sesiones revoco, para poder decirselo al usuario.
 */
public interface SesionesStore {

    int revocarTodasMenos(long usuarioId, String jtiConservado);
}
