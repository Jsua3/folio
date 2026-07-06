package liquid.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuración del gateway de IA (§4):
 * liquid.ai.provider = anthropic | openai-compatible | mock
 * Sin API key todo funciona con MockAiProvider: demos y tests corren offline.
 */
@ConfigurationProperties(prefix = "liquid.ai")
public record LiquidAiProperties(
        String provider,
        String apiKey,
        String model,
        String embeddingsModel,
        String baseUrl,
        Integer mockEmbeddingDimension,
        Integer maxInputChars
) {
    public LiquidAiProperties {
        if (provider == null || provider.isBlank()) provider = "mock";
        if (mockEmbeddingDimension == null) mockEmbeddingDimension = 768;
        if (maxInputChars == null) maxInputChars = 12_000;
    }
}
