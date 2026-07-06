package liquid.ai.mock;

import liquid.ai.AiMessage;
import liquid.ai.AiRequest;
import liquid.ai.AiResponse;
import liquid.ai.AiStreamHandler;
import liquid.ai.LiquidAiProperties;
import liquid.ai.tools.ToolDefinition;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class MockAiProviderTest {

    private final LiquidAiProperties props = new LiquidAiProperties(
            "mock", null, null, null, null, 64, null);
    private final MockAiProvider mock = new MockAiProvider(props, List.of());

    @Test
    void mismaPeticionProduceExactamenteLaMismaRespuesta() {
        AiRequest request = AiRequest.of("test", AiMessage.user("¿Cómo van las ventas de diciembre?"));
        AiResponse a = mock.chat(request);
        AiResponse b = mock.chat(request);

        assertThat(a.text()).isNotBlank().isEqualTo(b.text());
        assertThat(a.provider()).isEqualTo("mock");
    }

    @Test
    void peticionesDistintasProducenRespuestasDistintas() {
        AiResponse a = mock.chat(AiRequest.of("test", AiMessage.user("háblame de inventario disponible")));
        AiResponse b = mock.chat(AiRequest.of("test", AiMessage.user("resume las vacaciones del equipo")));
        assertThat(a.text()).isNotEqualTo(b.text());
    }

    @Test
    void elStreamingConcatenadoReproduceLaRespuestaCompleta() {
        AiRequest request = AiRequest.of("test", AiMessage.user("explícame el presupuesto de mercado"));
        StringBuilder streamed = new StringBuilder();
        AtomicReference<AiResponse> completed = new AtomicReference<>();

        mock.chatStream(request, new AiStreamHandler() {
            @Override
            public void onToken(String token) {
                streamed.append(token);
            }

            @Override
            public void onComplete(AiResponse full) {
                completed.set(full);
            }
        });

        assertThat(streamed.toString()).isEqualTo(mock.chat(request).text());
        assertThat(completed.get()).isNotNull();
    }

    @Test
    void embeddingsDeterministasNormalizadosYConDimensionConfigurada() {
        List<float[]> once = mock.embed(List.of("café de Salento", "reservas de barbería"));
        List<float[]> twice = mock.embed(List.of("café de Salento", "reservas de barbería"));

        assertThat(once).hasSize(2);
        assertThat(once.get(0)).hasSize(64).containsExactly(twice.get(0));
        assertThat(once.get(0)).isNotEqualTo(once.get(1));

        double norm = 0;
        for (float v : once.get(0)) norm += v * v;
        assertThat(Math.sqrt(norm)).isCloseTo(1.0, org.assertj.core.data.Offset.offset(1e-3));
    }

    @Test
    void conHerramientasDisponiblesElMockLasInvocaConArgumentosValidos() {
        ToolDefinition tool = new ToolDefinition(
                "buscarDisponibilidad", "Busca huecos de agenda",
                Map.of("servicioId", new ToolDefinition.Param("integer", "id del servicio", true)),
                args -> "ok");
        AiRequest request = AiRequest.of("test", AiMessage.user("córtame el pelo mañana tipo 3"))
                .withTools(List.of(tool));

        AiResponse response = mock.chat(request);

        assertThat(response.hasToolCalls()).isTrue();
        assertThat(response.toolCalls().get(0).name()).isEqualTo("buscarDisponibilidad");
        assertThat(response.toolCalls().get(0).arguments()).containsKey("servicioId");
    }

    @Test
    void siElSystemPromptExigeCitasLaRespuestaLasIncluye() {
        AiRequest request = AiRequest.of("test",
                AiMessage.system("Responde solo con el contexto y cita cada afirmación como [n]."),
                AiMessage.user("¿cuántos días de vacaciones tengo?"));
        assertThat(mock.chat(request).text()).contains("[1]");
    }

    @Test
    void unPlaybookDeProyectoTienePrioridadSobreElGeneradorGenerico() {
        MockPlaybook playbook = req -> Optional.of(new AiResponse(
                "respuesta guionada del proyecto", List.of(), 0, 0, "mock", "mock"));
        MockAiProvider conPlaybook = new MockAiProvider(props, List.of(playbook));

        assertThat(conPlaybook.chat(AiRequest.of("test", AiMessage.user("hola"))).text())
                .isEqualTo("respuesta guionada del proyecto");
    }
}
