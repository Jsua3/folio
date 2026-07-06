package liquid.ai.tools;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

/**
 * Herramienta tipada expuesta al modelo. Los parámetros llevan tipo y obligatoriedad
 * para validar los argumentos ANTES de ejecutar el handler.
 */
public record ToolDefinition(
        String name,
        String description,
        Map<String, Param> params,
        Function<Map<String, Object>, Object> handler
) {
    public ToolDefinition {
        if (name == null || !name.matches("[a-zA-Z][a-zA-Z0-9_]*")) {
            throw new IllegalArgumentException("Nombre de herramienta inválido: " + name);
        }
        params = params == null ? Map.of() : Map.copyOf(params);
    }

    /** type: "string" | "number" | "integer" | "boolean" */
    public record Param(String type, String description, boolean required) {
    }

    /** Esquema estilo JSON Schema para serializar hacia el proveedor. */
    public Map<String, Object> toJsonSchema() {
        Map<String, Object> properties = new LinkedHashMap<>();
        var required = params.entrySet().stream()
                .filter(e -> e.getValue().required())
                .map(Map.Entry::getKey)
                .toList();
        params.forEach((paramName, p) -> properties.put(paramName,
                Map.of("type", p.type(), "description", p.description() == null ? "" : p.description())));
        return Map.of(
                "type", "object",
                "properties", properties,
                "required", required
        );
    }
}
