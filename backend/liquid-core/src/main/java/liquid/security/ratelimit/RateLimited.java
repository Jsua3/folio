package liquid.security.ratelimit;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Limita la tasa de un método (típicamente un endpoint) por usuario autenticado
 * o, si no hay usuario, por IP. La política "ai" es estricta por defecto:
 * 20 req/hora (§4), configurable vía liquid.security.rate-limit.*
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface RateLimited {
    /** Nombre de la política: "ai" (estricta) o "general". */
    String policy() default "general";
}
