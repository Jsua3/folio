package liquid.ai;

import liquid.ai.tools.ToolDefinition;

import java.util.List;

/**
 * Petición al gateway. {@code purpose} identifica la llamada en auditoría
 * (p. ej. "atrio.asistente", "claro.chat"). {@code userId} es opcional (endpoints públicos).
 */
public record AiRequest(
        List<AiMessage> messages,
        List<ToolDefinition> tools,
        Double temperature,
        Integer maxTokens,
        String purpose,
        Long userId
) {
    public AiRequest {
        messages = messages == null ? List.of() : List.copyOf(messages);
        tools = tools == null ? List.of() : List.copyOf(tools);
        if (purpose == null || purpose.isBlank()) purpose = "sin-proposito";
    }

    public static AiRequest of(String purpose, AiMessage... messages) {
        return new AiRequest(List.of(messages), List.of(), null, null, purpose, null);
    }

    public AiRequest withTools(List<ToolDefinition> tools) {
        return new AiRequest(messages, tools, temperature, maxTokens, purpose, userId);
    }

    public AiRequest withUser(Long userId) {
        return new AiRequest(messages, tools, temperature, maxTokens, purpose, userId);
    }
}
