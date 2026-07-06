package liquid.ai.tools;

import liquid.ai.AiToolCall;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Registro tipado de funciones expuestas al modelo (§4).
 * Valida los argumentos contra la definición antes de ejecutar: los argumentos
 * generados por el modelo son datos no confiables.
 */
@Service
public class ToolRegistry {

    private final Map<String, ToolDefinition> tools = new ConcurrentHashMap<>();

    public void register(ToolDefinition tool) {
        if (tools.putIfAbsent(tool.name(), tool) != null) {
            throw new IllegalStateException("Herramienta ya registrada: " + tool.name());
        }
    }

    public List<ToolDefinition> byNames(List<String> names) {
        return names.stream().map(this::require).toList();
    }

    public ToolDefinition require(String name) {
        ToolDefinition tool = tools.get(name);
        if (tool == null) throw new IllegalArgumentException("Herramienta no registrada: " + name);
        return tool;
    }

    /** Errores de validación; lista vacía = argumentos válidos. */
    public List<String> validate(AiToolCall call) {
        ToolDefinition tool = tools.get(call.name());
        if (tool == null) return List.of("Herramienta no registrada: " + call.name());
        List<String> errors = new ArrayList<>();
        tool.params().forEach((paramName, param) -> {
            Object value = call.arguments().get(paramName);
            if (value == null) {
                if (param.required()) errors.add("Falta el argumento obligatorio: " + paramName);
                return;
            }
            boolean typeOk = switch (param.type()) {
                case "string" -> value instanceof String;
                case "number" -> value instanceof Number;
                case "integer" -> value instanceof Integer || value instanceof Long
                        || (value instanceof Number n && n.doubleValue() == Math.floor(n.doubleValue()));
                case "boolean" -> value instanceof Boolean;
                default -> true;
            };
            if (!typeOk) errors.add("Tipo inválido para '" + paramName + "': se esperaba " + param.type());
        });
        call.arguments().keySet().stream()
                .filter(k -> !tool.params().containsKey(k))
                .forEach(k -> errors.add("Argumento no reconocido: " + k));
        return errors;
    }

    /** Valida y ejecuta. Lanza IllegalArgumentException con los errores si no valida. */
    public Object execute(AiToolCall call) {
        List<String> errors = validate(call);
        if (!errors.isEmpty()) {
            throw new IllegalArgumentException("Argumentos inválidos para " + call.name() + ": " + String.join("; ", errors));
        }
        return require(call.name()).handler().apply(call.arguments());
    }
}
