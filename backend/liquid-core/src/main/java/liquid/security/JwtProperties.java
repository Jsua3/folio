package liquid.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * Configuración JWT. El secreto DEBE venir por variable de entorno en cada proyecto
 * (mínimo 32 bytes). Access token corto en memoria del cliente; refresh rotativo
 * en cookie HttpOnly (la cookie la gestiona cada proyecto).
 */
@ConfigurationProperties(prefix = "liquid.security.jwt")
public record JwtProperties(
        String secret,
        String issuer,
        Duration accessTtl,
        Duration refreshTtl
) {
    public JwtProperties {
        if (issuer == null || issuer.isBlank()) issuer = "coleccion-liquida";
        if (accessTtl == null) accessTtl = Duration.ofMinutes(15);
        if (refreshTtl == null) refreshTtl = Duration.ofDays(7);
    }
}
