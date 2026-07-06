package liquid.security.ratelimit;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Rate limiting en memoria con Bucket4j (§4). Suficiente para instancias únicas;
 * si un proyecto escala horizontal, la política se migra a un backend compartido
 * sin tocar a los consumidores.
 */
@Service
public class RateLimitService {

    private final RateLimitProperties props;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    public RateLimitService(RateLimitProperties props) {
        this.props = props;
    }

    /** true si la petición cabe en la cuota; false si debe rechazarse con 429. */
    public boolean tryConsume(String policy, String key) {
        return buckets.computeIfAbsent(policy + "|" + key, k -> newBucket(policy)).tryConsume(1);
    }

    private Bucket newBucket(String policy) {
        Bandwidth bandwidth = switch (policy) {
            case "ai" -> Bandwidth.builder()
                    .capacity(props.aiPerHour()).refillIntervally(props.aiPerHour(), Duration.ofHours(1)).build();
            default -> Bandwidth.builder()
                    .capacity(props.generalPerMinute()).refillIntervally(props.generalPerMinute(), Duration.ofMinutes(1)).build();
        };
        return Bucket.builder().addLimit(bandwidth).build();
    }
}
