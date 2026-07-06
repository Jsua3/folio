package liquid.web;

import org.springframework.http.HttpStatus;

/**
 * Excepción de negocio con estado HTTP y código estable legible por el frontend.
 * El GlobalExceptionHandler la convierte en ProblemDetail (RFC 7807).
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }
}
