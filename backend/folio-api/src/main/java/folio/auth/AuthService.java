package folio.auth;

import liquid.security.AuthPrincipal;
import liquid.security.JwtService;
import liquid.security.PasswordHasher;
import liquid.security.TokenPair;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Login + rotación estricta de refresh tokens: cada refresh emite un par nuevo,
 * invalida el jti anterior y un intento de reuso revoca TODOS los tokens del usuario.
 */
@Service
public class AuthService {

    private static final Pattern CLAIM_JTI = Pattern.compile("\"jti\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern CLAIM_SUB = Pattern.compile("\"sub\"\\s*:\\s*\"([^\"]+)\"");

    private final UsuarioRepository usuarios;
    private final RefreshTokenRepository refreshTokens;
    private final JwtService jwtService;
    private final PasswordHasher hasher;

    public AuthService(UsuarioRepository usuarios, RefreshTokenRepository refreshTokens,
                       JwtService jwtService, PasswordHasher hasher) {
        this.usuarios = usuarios;
        this.refreshTokens = refreshTokens;
        this.jwtService = jwtService;
        this.hasher = hasher;
    }

    public record Sesion(TokenPair tokens, Usuario usuario) {
    }

    @Transactional
    public Sesion login(String email, String password) {
        Usuario usuario = usuarios.findByEmail(email.strip().toLowerCase())
                .filter(u -> hasher.matches(password, u.getHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED,
                        "credenciales", "Email o contraseña incorrectos"));
        TokenPair pair = jwtService.issue(principalDe(usuario));
        refreshTokens.save(new RefreshToken(pair.refreshJti(), usuario.getId(),
                Instant.now().plusSeconds(14 * 24 * 3600)));
        return new Sesion(pair, usuario);
    }

    @Transactional
    public Sesion refresh(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "sin-refresh", "No hay sesión que renovar");
        }
        // El payload se decodifica solo para ubicar usuario y jti; la firma la verifica jwtService.rotate.
        String payload = decodePayload(refreshToken);
        String jti = claim(payload, CLAIM_JTI);
        long usuarioId = Long.parseLong(claim(payload, CLAIM_SUB));

        RefreshToken registro = refreshTokens.findById(jti)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "refresh-desconocido",
                        "La sesión no es válida; inicia sesión de nuevo"));
        if (registro.isRevocado()) {
            // Reuso de un refresh ya rotado: posible robo → se revoca toda la familia.
            refreshTokens.revocarTodosDelUsuario(usuarioId);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "refresh-reusado",
                    "La sesión fue invalidada por seguridad; inicia sesión de nuevo");
        }
        if (registro.getExpiraEn().isBefore(Instant.now())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "refresh-expirado",
                    "La sesión expiró; inicia sesión de nuevo");
        }

        Usuario usuario = usuarios.findById(usuarioId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "usuario-inexistente",
                        "La sesión no es válida; inicia sesión de nuevo"));
        TokenPair pair = jwtService.rotate(refreshToken, principalDe(usuario));
        registro.revocar();
        refreshTokens.save(registro);
        refreshTokens.save(new RefreshToken(pair.refreshJti(), usuario.getId(),
                Instant.now().plusSeconds(14 * 24 * 3600)));
        return new Sesion(pair, usuario);
    }

    @Transactional
    public void logout(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) return;
        try {
            String jti = claim(decodePayload(refreshToken), CLAIM_JTI);
            refreshTokens.findById(jti).ifPresent(t -> {
                t.revocar();
                refreshTokens.save(t);
            });
        } catch (Exception ignored) {
            // logout con token corrupto: no hay nada que revocar
        }
    }

    public AuthPrincipal principalDe(Usuario usuario) {
        return new AuthPrincipal(usuario.getId(), usuario.getEmail(), List.of(usuario.getRol()), null);
    }

    private String decodePayload(String jwt) {
        String[] partes = jwt.split("\\.");
        if (partes.length != 3) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "refresh-corrupto", "La sesión no es válida");
        }
        return new String(Base64.getUrlDecoder().decode(partes[1]), StandardCharsets.UTF_8);
    }

    private String claim(String payload, Pattern pattern) {
        Matcher m = pattern.matcher(payload);
        if (!m.find()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "refresh-corrupto", "La sesión no es válida");
        }
        return m.group(1);
    }
}
