package folio.auth;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import liquid.cuenta.CredencialesService;
import liquid.cuenta.CuentaService;
import liquid.cuenta.Tema;
import liquid.security.AuthPrincipal;
import liquid.security.CurrentUser;
import liquid.security.JwtService;
import liquid.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

/**
 * Access token (15 min) en memoria del cliente + refresh rotativo en cookie
 * HttpOnly; Secure; SameSite=None (§2). Alternativa header-only documentada en README.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String COOKIE_REFRESH = "folio_refresh";

    private static final TypeReference<Map<String, Object>> MAPA = new TypeReference<>() {
    };

    private final AuthService authService;
    private final UsuarioRepository usuarios;
    private final CuentaService cuentas;
    private final CredencialesService credenciales;
    private final JwtService jwt;
    private final ObjectMapper mapper;
    private final boolean cookieSecure;

    public AuthController(AuthService authService, UsuarioRepository usuarios,
                          CuentaService cuentas, CredencialesService credenciales,
                          JwtService jwt, ObjectMapper mapper,
                          @Value("${app.cookie-secure:true}") boolean cookieSecure) {
        this.authService = authService;
        this.usuarios = usuarios;
        this.cuentas = cuentas;
        this.credenciales = credenciales;
        this.jwt = jwt;
        this.mapper = mapper;
        this.cookieSecure = cookieSecure;
    }

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {
    }

    public record UsuarioDto(long id, String email, String nombre, String rol,
                             Map<String, Object> preferencias) {
        static UsuarioDto de(Usuario u, Map<String, Object> preferencias) {
            return new UsuarioDto(u.getId(), u.getEmail(), u.getNombre(), u.getRol(), preferencias);
        }
    }

    public record PerfilRequest(@NotBlank String nombre, @NotBlank @Email String email) {
    }

    public record PasswordRequest(@NotBlank String actual, @NotBlank String nueva) {
    }

    /**
     * Cuantas sesiones se cerraron al cambiar la contrasena. CredencialesService
     * ya devolvia el numero —lo audita— y devolver 204 lo tiraba: es la parte
     * demostrable del cambio, y con el la pantalla de Seguridad puede decir "se
     * cerraron 2 sesiones" en vez de una vaguedad (D-084).
     */
    public record PasswordResponse(int sesionesRevocadas) {
    }

    public record PreferenciasRequest(@NotBlank String tema) {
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
                .map(u -> UsuarioDto.de(u, preferenciasDe(u)))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "usuario-inexistente",
                        "La sesión no es válida"));
    }

    @PutMapping("/me")
    public UsuarioDto actualizarPerfil(@CurrentUser AuthPrincipal principal,
                                       @RequestBody PerfilRequest req,
                                       HttpServletRequest http) {
        cuentas.actualizarPerfil(principal.userId(), req.nombre(), req.email(), http.getRemoteAddr());
        return me(principal);
    }

    @PostMapping("/me/password")
    public PasswordResponse cambiarContrasena(@CurrentUser AuthPrincipal principal,
                                              @RequestBody PasswordRequest req,
                                              @CookieValue(name = COOKIE_REFRESH, required = false)
                                              String refreshCookie,
                                              HttpServletRequest http) {
        /*
         * Si la cookie no llego se pasa null DIRECTAMENTE, sin invocar
         * refreshJti: ese metodo lanza JwtException -> 401 ante un token nulo, y
         * 401 seria el codigo equivocado. La ausencia de cookie no es un intento
         * de autenticacion fallido: es la senal de "revoca todas las sesiones"
         * (D-062).
         */
        String jtiConservado = (refreshCookie == null || refreshCookie.isBlank())
                ? null
                : jwt.refreshJti(refreshCookie);
        return new PasswordResponse(credenciales.cambiarContrasena(
                principal.userId(), req.actual(), req.nueva(), jtiConservado, http.getRemoteAddr()));
    }

    @PutMapping("/me/preferencias")
    public Map<String, Object> actualizarPreferencias(@CurrentUser AuthPrincipal principal,
                                                      @RequestBody PreferenciasRequest req,
                                                      HttpServletRequest http) {
        // Tema.desde valida contra el enum y lanza ApiException 400 si no es
        // oscuro|claro|sistema (spec §4.4: se valida en el servidor).
        Tema tema = Tema.desde(req.tema());
        return cuentas.actualizarPreferencias(principal.userId(),
                Map.of("tema", tema.valorDeCable()), http.getRemoteAddr());
    }

    /**
     * Se lee de la entidad que ya se cargo, sin consulta extra y sin bloquear:
     * `CuentaStore.preferenciasDe` bloquea la fila a proposito porque es la
     * lectura de un read-modify-write, y hacer eso en cada llamada de identidad
     * seria un coste gratuito.
     */
    private Map<String, Object> preferenciasDe(Usuario u) {
        try {
            String json = u.getPreferencias();
            return json == null || json.isBlank() ? Map.of() : mapper.readValue(json, MAPA);
        } catch (Exception e) {
            throw new IllegalStateException("preferencias ilegibles", e);
        }
    }

    private ResponseEntity<SesionResponse> conCookie(AuthService.Sesion sesion) {
        ResponseCookie cookie = cookie(sesion.tokens().refreshToken(), Duration.ofDays(14));
        Usuario u = sesion.usuario();
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(new SesionResponse(sesion.tokens().accessToken(),
                        UsuarioDto.de(u, preferenciasDe(u))));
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
