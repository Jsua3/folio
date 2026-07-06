package liquid.idempotency;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.stereotype.Component;

import java.lang.annotation.Annotation;
import java.lang.reflect.Method;

/** Materializa @Idempotent delegando en IdempotencyService. */
@Aspect
@Component
public class IdempotencyAspect {

    private final IdempotencyService idempotencyService;

    public IdempotencyAspect(IdempotencyService idempotencyService) {
        this.idempotencyService = idempotencyService;
    }

    @Around("@annotation(liquid.idempotency.Idempotent)")
    public Object enforce(ProceedingJoinPoint pjp) {
        Method method = ((MethodSignature) pjp.getSignature()).getMethod();
        String key = extractKey(method, pjp.getArgs());
        @SuppressWarnings("unchecked")
        Class<Object> returnType = (Class<Object>) method.getReturnType();
        return idempotencyService.execute(key, returnType, () -> {
            try {
                return pjp.proceed();
            } catch (RuntimeException e) {
                throw e;
            } catch (Throwable t) {
                throw new IllegalStateException(t);
            }
        });
    }

    private String extractKey(Method method, Object[] args) {
        Annotation[][] annotations = method.getParameterAnnotations();
        for (int i = 0; i < annotations.length; i++) {
            for (Annotation a : annotations[i]) {
                if (a instanceof IdempotencyKey) {
                    if (args[i] == null) {
                        throw new IllegalArgumentException("La clave de idempotencia no puede ser null");
                    }
                    return method.getDeclaringClass().getSimpleName() + "." + method.getName() + ":" + args[i];
                }
            }
        }
        throw new IllegalStateException(
                "Un método @Idempotent necesita un parámetro anotado con @IdempotencyKey: " + method);
    }
}
