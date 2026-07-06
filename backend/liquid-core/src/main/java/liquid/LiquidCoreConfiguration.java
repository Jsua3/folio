package liquid;

import com.fasterxml.jackson.databind.ObjectMapper;
import liquid.ai.AiGateway;
import liquid.ai.AuditingAiGateway;
import liquid.ai.LiquidAiProperties;
import liquid.ai.mock.MockAiProvider;
import liquid.ai.mock.MockPlaybook;
import liquid.ai.providers.AnthropicProvider;
import liquid.ai.providers.OpenAiCompatibleProvider;
import liquid.audit.AuditService;
import liquid.security.JwtProperties;
import liquid.security.ratelimit.RateLimitProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/**
 * Configuración raíz de liquid-core. Los proyectos la activan incluyendo el paquete
 * "liquid" en su component scan:
 * {@code @SpringBootApplication(scanBasePackages = {"liquid", "miapp"})}
 */
@Configuration
@EnableConfigurationProperties({JwtProperties.class, RateLimitProperties.class, LiquidAiProperties.class})
public class LiquidCoreConfiguration {

    private static final Logger log = LoggerFactory.getLogger(LiquidCoreConfiguration.class);

    @Bean
    public AiGateway aiGateway(LiquidAiProperties props, ObjectMapper mapper,
                               List<MockPlaybook> playbooks, ObjectProvider<AuditService> audit) {
        AiGateway provider = selectProvider(props, mapper, playbooks);
        log.info("liquid.ai activo con proveedor '{}'", provider.providerName());
        return new AuditingAiGateway(provider, audit);
    }

    private AiGateway selectProvider(LiquidAiProperties props, ObjectMapper mapper, List<MockPlaybook> playbooks) {
        boolean hasKey = props.apiKey() != null && !props.apiKey().isBlank();
        String requested = props.provider();
        if (!"mock".equals(requested) && !hasKey) {
            log.warn("liquid.ai.provider={} sin liquid.ai.api-key: se usa MockAiProvider (demo/tests offline)", requested);
            return new MockAiProvider(props, playbooks);
        }
        return switch (requested) {
            case "anthropic" -> new AnthropicProvider(props, mapper);
            case "openai-compatible" -> new OpenAiCompatibleProvider(props, mapper);
            case "mock" -> new MockAiProvider(props, playbooks);
            default -> throw new IllegalStateException(
                    "liquid.ai.provider desconocido: " + requested + " (use anthropic | openai-compatible | mock)");
        };
    }
}
