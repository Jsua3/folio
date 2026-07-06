package liquid.ai.tools;

import liquid.ai.AiToolCall;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ToolRegistryTest {

    private ToolRegistry registry;

    @BeforeEach
    void setUp() {
        registry = new ToolRegistry();
        registry.register(new ToolDefinition(
                "gastoPorCategoria", "Gasto total por categoría en un mes",
                Map.of(
                        "mes", new ToolDefinition.Param("string", "mes en formato yyyy-MM", true),
                        "top", new ToolDefinition.Param("integer", "máximo de categorías", false)),
                args -> "gasto(" + args.get("mes") + ")"));
    }

    @Test
    void ejecutaConArgumentosValidos() {
        Object result = registry.execute(new AiToolCall("1", "gastoPorCategoria", Map.of("mes", "2026-07")));
        assertThat(result).isEqualTo("gasto(2026-07)");
    }

    @Test
    void rechazaArgumentoObligatorioAusente() {
        var errores = registry.validate(new AiToolCall("1", "gastoPorCategoria", Map.of()));
        assertThat(errores).anySatisfy(e -> assertThat(e).contains("mes"));
    }

    @Test
    void rechazaTipoIncorrecto() {
        var errores = registry.validate(new AiToolCall("1", "gastoPorCategoria", Map.of("mes", 7)));
        assertThat(errores).anySatisfy(e -> assertThat(e).contains("string"));
    }

    @Test
    void rechazaArgumentosNoDeclarados() {
        var errores = registry.validate(new AiToolCall("1", "gastoPorCategoria",
                Map.of("mes", "2026-07", "sql", "DROP TABLE venta")));
        assertThat(errores).anySatisfy(e -> assertThat(e).contains("sql"));
    }

    @Test
    void ejecutarConArgumentosInvalidosLanzaSinTocarElHandler() {
        assertThatThrownBy(() -> registry.execute(new AiToolCall("1", "gastoPorCategoria", Map.of())))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void herramientaDesconocidaYRegistroDuplicadoFallan() {
        assertThat(registry.validate(new AiToolCall("1", "noExiste", Map.of()))).isNotEmpty();
        assertThatThrownBy(() -> registry.register(new ToolDefinition(
                "gastoPorCategoria", "duplicada", Map.of(), args -> null)))
                .isInstanceOf(IllegalStateException.class);
    }
}
