package liquid.ai;

import java.util.List;

/**
 * Punto único de acceso a modelos de IA (§4). Tres operaciones:
 * chat, chatStream (SSE) y embed. La implementación activa se elige por
 * liquid.ai.provider; sin API key manda MockAiProvider y todo corre offline.
 */
public interface AiGateway {

    AiResponse chat(AiRequest request);

    void chatStream(AiRequest request, AiStreamHandler handler);

    List<float[]> embed(List<String> texts);

    /** Nombre del proveedor activo ("mock", "anthropic", "openai-compatible"). */
    String providerName();
}
