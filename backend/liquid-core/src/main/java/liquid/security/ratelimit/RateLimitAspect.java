package liquid.security.ratelimit;

import jakarta.servlet.http.HttpServletRequest;
import liquid.security.AuthPrincipal;
import liquid.web.ApiException;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** Clave de cuota: usuario autenticado; anónimo → IP (endpoints públicos de IA). */
@Aspect
@Component
public class RateLimitAspect {

    private final RateLimitService rateLimitService;

    public RateLimitAspect(RateLimitService rateLimitService) {
        this.rateLimitService = rateLimitService;
    }

    @Around("@annotation(rateLimited)")
    public Object enforce(ProceedingJoinPoint pjp, RateLimited rateLimited) throws Throwable {
        if (!rateLimitService.tryConsume(rateLimited.policy(), resolveKey())) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "limite-excedido",
                    "Has alcanzado el límite de peticiones. Intenta de nuevo más tarde.");
        }
        return pjp.proceed();
    }

    private String resolveKey() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthPrincipal principal) {
            return "user:" + principal.userId();
        }
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletRequest request = attrs.getRequest();
            String forwarded = request.getHeader("X-Forwarded-For");
            return "ip:" + (forwarded != null ? forwarded.split(",")[0].trim() : request.getRemoteAddr());
        }
        return "anon";
    }
}
