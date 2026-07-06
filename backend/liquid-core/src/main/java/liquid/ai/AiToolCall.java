package liquid.ai;

import java.util.Map;

/** Invocación de herramienta solicitada por el modelo. */
public record AiToolCall(String id, String name, Map<String, Object> arguments) {
    public AiToolCall {
        arguments = arguments == null ? Map.of() : Map.copyOf(arguments);
    }
}
