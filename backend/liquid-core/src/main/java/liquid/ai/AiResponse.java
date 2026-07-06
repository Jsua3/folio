package liquid.ai;

import java.util.List;

/** Respuesta del gateway: texto y/o llamadas a herramientas, con uso aproximado de tokens. */
public record AiResponse(
        String text,
        List<AiToolCall> toolCalls,
        int inputTokens,
        int outputTokens,
        String provider,
        String model
) {
    public AiResponse {
        toolCalls = toolCalls == null ? List.of() : List.copyOf(toolCalls);
        if (text == null) text = "";
    }

    public boolean hasToolCalls() {
        return !toolCalls.isEmpty();
    }
}
