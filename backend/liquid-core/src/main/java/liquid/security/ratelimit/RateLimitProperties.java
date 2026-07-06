package liquid.security.ratelimit;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "liquid.security.rate-limit")
public record RateLimitProperties(
        Integer aiPerHour,
        Integer generalPerMinute
) {
    public RateLimitProperties {
        if (aiPerHour == null) aiPerHour = 20;
        if (generalPerMinute == null) generalPerMinute = 120;
    }
}
