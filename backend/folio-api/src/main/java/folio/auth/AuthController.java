package folio.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import liquid.security.AuthPrincipal;
import liquid.security.CurrentUser;
import liquid.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/**
 * Access token (15 min) en memoria del cliente + refresh rotativo en cookie
 * HttpOnly; Secure; SameSite=None (§2). Alternativa header-only documentada en README.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String COOKIE_REFRESH = "folio_refresh";

    private final AuthService authService;
    private final UsuarioRepository usuarios;
    private final boolean cookieSecure;

    public AuthController(AuthService authService, UsuarioRepository usuarios,
                          @Value("${app.cookie-secure:true}") boolean cookieSecure) {
        this.authService = authService;
        this.usuarios = usuarios;
        this.cookieSecure = cookieSecure;
    }

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {
    }

    public record UsuarioDto(long id, String email, String nombre, String rol) {
        static UsuarioDto de(Usuario u) {
            return new UsuarioDto(u.getId(), u.getEmail(), u.getNombre(), u.getRol());
        }
    }

    public record SesionResponse(String accessToken, UsuarioDto usuario) {
    }

    @PostMapping("/login")
    public ResponseEntity<SesionResponse> login(@RequestBody LoginRequest request) {
        AuthService.Sesion sesion = authService.login(request.email(), request.password());
        return conCookie(sesion);
    }

    @PostMapping("/refresh")
    public ResponseEntity<SesionResponse> refresh(
            @CookieValue(name = COOKIE_REFRESH, required = false) String refreshCookie,
            @RequestBody(required = false) RefreshBody body) {
        // Cookie primero; cuerpo como alternativa header-only para entornos sin cookies cross-site.
        String token = refreshCookie != null ? refreshCookie : (body == null ? null : body.refreshToken());
        AuthService.Sesion sesion = authService.refresh(token);
        return conCookie(sesion);
    }

    public record RefreshBody(String refreshToken) {
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(name = COOKIE_REFRESH, required = false) String refreshCookie) {
        authService.logout(refreshCookie);
        ResponseCookie limpiar = cookie("", Duration.ZERO);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, limpiar.toString()).build();
    }

    @GetMapping("/me")
    public UsuarioDto me(@CurrentUser AuthPrincipal principal) {
        return usuarios.findById(principal.userId())
                .map(UsuarioDto::de)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "usuario-inexistente",
                        "La sesión no es válida"));
    }

    private ResponseEntity<SesionResponse> conCookie(AuthService.Sesion sesion) {
        ResponseCookie cookie = cookie(sesion.tokens().refreshToken(), Duration.ofDays(14));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(new SesionResponse(sesion.tokens().accessToken(), UsuarioDto.de(sesion.usuario())));
    }

    private ResponseCookie cookie(String valor, Duration maxAge) {
        return ResponseCookie.from(COOKIE_REFRESH, valor)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSecure ? "None" : "Lax")
                .path("/api/auth")
                .maxAge(maxAge)
                .build();
    }
}
