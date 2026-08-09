package liquid.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;

/**
 * Emisión y validación de tokens: access (15 min, claims de identidad) y
 * refresh rotativo (jti nuevo en cada rotación; el jti anterior se entrega
 * para que el proyecto lo invalide en su almacenamiento).
 */
@Service
public class JwtService {

    private static final String CLAIM_TYPE = "typ";
    private static final String TYPE_ACCESS = "access";
    private static final String TYPE_REFRESH = "refresh";

    private final JwtProperties props;
    private final SecretKey key;
    private final Clock clock;

    /** Constructor que usa Spring (con dos constructores hay que marcar el primario). */
    @org.springframework.beans.factory.annotation.Autowired
    public JwtService(JwtProperties props) {
        this(props, Clock.systemUTC());
    }

    /** Para tests: permite un reloj fijo. */
    public JwtService(JwtProperties props, Clock clock) {
        if (props.secret() == null || props.secret().getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException(
                    "liquid.security.jwt.secret debe tener al menos 32 bytes; configúralo por variable de entorno");
        }
        this.props = props;
        this.key = Keys.hmacShaKeyFor(props.secret().getBytes(StandardCharsets.UTF_8));
        this.clock = clock;
    }

    /** Login: emite access + refresh nuevos (sin refresh anterior que invalidar). */
    public TokenPair issue(AuthPrincipal principal) {
        String refreshJti = UUID.randomUUID().toString();
        return new TokenPair(
                buildAccessToken(principal),
                buildRefreshToken(principal.userId(), refreshJti),
                refreshJti,
                null
        );
    }

    /**
     * Rotación: valida el refresh recibido y emite un par completamente nuevo.
     * El llamador debe invalidar {@code previousRefreshJti} y rechazar reusos.
     */
    public TokenPair rotate(String refreshToken, AuthPrincipal principal) {
        Claims claims = parse(refreshToken);
        if (!TYPE_REFRESH.equals(claims.get(CLAIM_TYPE, String.class))) {
            throw new JwtException("El token recibido no es un refresh token");
        }
        String previousJti = claims.getId();
        String newJti = UUID.randomUUID().toString();
        return new TokenPair(
                buildAccessToken(principal),
                buildRefreshToken(principal.userId(), newJti),
                newJti,
                previousJti
        );
    }

    /** Valida un access token y reconstruye el principal. Lanza JwtException si no es válido. */
    public AuthPrincipal validateAccess(String accessToken) {
        Claims claims = parse(accessToken);
        if (!TYPE_ACCESS.equals(claims.get(CLAIM_TYPE, String.class))) {
            throw new JwtException("El token recibido no es un access token");
        }
        @SuppressWarnings("unchecked")
        List<String> roles = claims.get("roles", List.class);
        Number tenantId = claims.get("tenantId", Number.class);
        return new AuthPrincipal(
                Long.parseLong(claims.getSubject()),
                claims.get("email", String.class),
                roles == null ? List.of() : List.copyOf(roles),
                tenantId == null ? null : tenantId.longValue()
        );
    }

    /**
     * Devuelve el jti del refresh token, validando firma y expiracion.
     *
     * Existe para una sola cosa: que el cambio de contrasena pueda revocar las
     * DEMAS sesiones y dejar viva la que esta haciendo la peticion. El access
     * token no sirve para identificarla —no lleva ningun hilo hacia su refresh—,
     * pero la cookie del refresh se emite con Path=/api/auth, asi que tambien
     * llega a /api/auth/me/password y el controlador puede pasarla aqui.
     *
     * Se valida la firma a proposito: los proyectos leen el jti del logout sin
     * validarla, y para logout da igual (revocar de mas es inocuo), pero aqui la
     * consecuencia es la contraria —preservar una sesion— y esa si hay que
     * ganarsela.
     */
    public String refreshJti(String refreshToken) {
        /*
         * Guard de entrada: sin el, un token nulo o en blanco cae en
         * parse() y esta lanza IllegalArgumentException (io.jsonwebtoken.lang.Assert.hasText),
         * no JwtException. El manejador global solo mapea JwtException/AccessDeniedException
         * a 401/403; el resto cae en el catch-all de Exception y responde 500.
         * Aqui la falta de token es, en esencia, un problema de autenticacion:
         * debe caer en la misma familia que un token invalido o caducado.
         */
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new JwtException("Se esperaba un refresh token");
        }
        Claims claims = parse(refreshToken);
        if (!TYPE_REFRESH.equals(claims.get(CLAIM_TYPE, String.class))) {
            throw new JwtException("El token recibido no es un refresh token");
        }
        return claims.getId();
    }

    private String buildAccessToken(AuthPrincipal principal) {
        Instant now = clock.instant();
        var builder = Jwts.builder()
                .subject(String.valueOf(principal.userId()))
                .issuer(props.issuer())
                .id(UUID.randomUUID().toString())
                .claim(CLAIM_TYPE, TYPE_ACCESS)
                .claim("email", principal.email())
                .claim("roles", principal.roles())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(props.accessTtl())))
                .signWith(key);
        if (principal.tenantId() != null) {
            builder.claim("tenantId", principal.tenantId());
        }
        return builder.compact();
    }

    private String buildRefreshToken(long userId, String jti) {
        Instant now = clock.instant();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .issuer(props.issuer())
                .id(jti)
                .claim(CLAIM_TYPE, TYPE_REFRESH)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(props.refreshTtl())))
                .signWith(key)
                .compact();
    }

    private Claims parse(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .requireIssuer(props.issuer())
                .clock(() -> Date.from(clock.instant()))
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
