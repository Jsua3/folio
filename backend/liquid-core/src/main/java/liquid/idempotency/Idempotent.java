package liquid.idempotency;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marca un método como idempotente por clave externa (webhooks, operaciones repetibles).
 * La clave se toma del primer parámetro anotado con {@link IdempotencyKey}.
 * Si la clave ya fue procesada, el método NO se ejecuta y se devuelve la respuesta almacenada.
 * El método debe devolver un tipo serializable a JSON.
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Idempotent {
}
