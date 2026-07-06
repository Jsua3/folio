package liquid.web;

import io.jsonwebtoken.JwtException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Todos los errores salen como ProblemDetail (RFC 7807) con correlationId (§4).
 * Los mensajes son humanos y en español; los detalles internos van al log, no al cliente.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ProblemDetail handleApi(ApiException ex) {
        ProblemDetail pd = base(ex.status(), ex.getMessage());
        pd.setProperty("code", ex.code());
        return pd;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        ProblemDetail pd = base(HttpStatus.BAD_REQUEST, "La petición contiene datos inválidos");
        pd.setProperty("code", "validacion");
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError fe : ex.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(fe.getField(), fe.getDefaultMessage());
        }
        pd.setProperty("campos", fields);
        return pd;
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail handleConflict(DataIntegrityViolationException ex) {
        log.warn("Conflicto de integridad de datos", ex);
        ProblemDetail pd = base(HttpStatus.CONFLICT, "La operación entra en conflicto con datos existentes");
        pd.setProperty("code", "conflicto");
        return pd;
    }

    @ExceptionHandler({JwtException.class, AccessDeniedException.class})
    public ProblemDetail handleForbidden(Exception ex) {
        HttpStatus status = ex instanceof JwtException ? HttpStatus.UNAUTHORIZED : HttpStatus.FORBIDDEN;
        ProblemDetail pd = base(status, status == HttpStatus.UNAUTHORIZED
                ? "Credenciales inválidas o expiradas" : "No tienes permiso para esta operación");
        pd.setProperty("code", status == HttpStatus.UNAUTHORIZED ? "no-autenticado" : "prohibido");
        return pd;
    }

    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpected(Exception ex) {
        log.error("Error no controlado", ex);
        ProblemDetail pd = base(HttpStatus.INTERNAL_SERVER_ERROR,
                "Algo salió mal de nuestro lado. Reporta el correlationId si persiste.");
        pd.setProperty("code", "error-interno");
        return pd;
    }

    private ProblemDetail base(HttpStatus status, String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, detail);
        pd.setProperty("correlationId", MDC.get(CorrelationFilter.MDC_KEY));
        pd.setProperty("timestamp", Instant.now().toString());
        return pd;
    }
}
