package liquid.ai.providers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import liquid.ai.AiGateway;
import liquid.ai.AiMessage;
import liquid.ai.AiRequest;
import liquid.ai.AiResponse;
import liquid.ai.AiStreamHandler;
import liquid.ai.AiToolCall;
import liquid.ai.LiquidAiProperties;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Proveedor real contra la API de Anthropic (Messages API).
 * Embeddings no existen en esta API: los proyectos que necesiten embeddings con
 * provider=anthropic usan openai-compatible o mock para esa operación (documentado en README).
 */
public class AnthropicProvider implements AiGateway {

    private static final String DEFAULT_URL = "https://api.anthropic.com/v1/messages";
    private static final String VERSION = "2023-06-01";

    private final LiquidAiProperties props;
    private final ObjectMapper mapper;
    private final HttpClient http;
    private final String url;

    public AnthropicProvider(LiquidAiProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
        this.url = props.baseUrl() != null && !props.baseUrl().isBlank()
                ? props.baseUrl().replaceAll("/$", "") + "/v1/messages"
                : DEFAULT_URL;
    }

    @Override
    public AiResponse chat(AiRequest request) {
        JsonNode root = post(buildBody(request, false));
        StringBuilder text = new StringBuilder();
        List<AiToolCall> toolCalls = new ArrayList<>();
        for (JsonNode block : root.path("content")) {
            switch (block.path("type").asText()) {
                case "text" -> text.append(block.path("text").asText());
                case "tool_use" -> toolCalls.add(new AiToolCall(
                        block.path("id").asText(),
                        block.path("name").asText(),
                        mapper.convertValue(block.path("input"), Map.class)));
                default -> { /* ignorar bloques desconocidos */ }
            }
        }
        return new AiResponse(text.toString(), toolCalls,
                root.path("usage").path("input_tokens").asInt(),
                root.path("usage").path("output_tokens").asInt(),
                providerName(), props.model());
    }

    @Override
    public void chatStream(AiRequest request, AiStreamHandler handler) {
        try {
            HttpResponse<Stream<String>> response = http.send(
                    httpRequest(buildBody(request, true)), HttpResponse.BodyHandlers.ofLines());
            if (response.statusCode() >= 400) {
                throw new IllegalStateException("Anthropic respondió " + response.statusCode());
            }
            StringBuilder full = new StringBuilder();
            int[] usage = new int[2];
            response.body().forEach(line -> {
                if (!line.startsWith("data:")) return;
                try {
                    JsonNode event = mapper.readTree(line.substring(5).trim());
                    String type = event.path("type").asText();
                    if ("content_block_delta".equals(type)) {
                        String token = event.path("delta").path("text").asText("");
                        if (!token.isEmpty()) {
                            full.append(token);
                            handler.onToken(token);
                        }
                    } else if ("message_start".equals(type)) {
                        usage[0] = event.path("message").path("usage").path("input_tokens").asInt();
                    } else if ("message_delta".equals(type)) {
                        usage[1] = event.path("usage").path("output_tokens").asInt(usage[1]);
                    }
                } catch (IOException ignored) {
                    // línea SSE no-JSON (comentarios keep-alive)
                }
            });
            handler.onComplete(new AiResponse(full.toString(), List.of(), usage[0], usage[1],
                    providerName(), props.model()));
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            handler.onError(new IllegalStateException("Fallo de streaming con Anthropic", e));
        }
    }

    @Override
    public List<float[]> embed(List<String> texts) {
        throw new UnsupportedOperationException(
                "La API de Anthropic no ofrece embeddings; configura liquid.ai.provider=openai-compatible "
                        + "para embeddings o usa el proveedor mock");
    }

    @Override
    public String providerName() {
        return "anthropic";
    }

    private Map<String, Object> buildBody(AiRequest request, boolean stream) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", props.model());
        body.put("max_tokens", request.maxTokens() != null ? request.maxTokens() : 1024);
        if (request.temperature() != null) body.put("temperature", request.temperature());
        if (stream) body.put("stream", true);

        String system = request.messages().stream()
                .filter(m -> m.role() == AiMessage.Role.SYSTEM)
                .map(AiMessage::content)
                .reduce((a, b) -> a + "\n\n" + b).orElse(null);
        if (system != null) body.put("system", system);

        body.put("messages", request.messages().stream()
                .filter(m -> m.role() != AiMessage.Role.SYSTEM)
                .map(m -> Map.of(
                        "role", m.role() == AiMessage.Role.USER ? "user" : "assistant",
                        "content", m.content()))
                .toList());

        if (!request.tools().isEmpty()) {
            body.put("tools", request.tools().stream()
                    .map(t -> Map.of(
                            "name", t.name(),
                            "description", t.description() == null ? "" : t.description(),
                            "input_schema", t.toJsonSchema()))
                    .toList());
        }
        return body;
    }

    private JsonNode post(Map<String, Object> body) {
        try {
            HttpResponse<String> response = http.send(httpRequest(body), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 400) {
                throw new IllegalStateException("Anthropic respondió " + response.statusCode() + ": " + response.body());
            }
            return mapper.readTree(response.body());
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new IllegalStateException("Fallo llamando a Anthropic", e);
        }
    }

    private HttpRequest httpRequest(Map<String, Object> body) {
        try {
            return HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(120))
                    .header("x-api-key", props.apiKey())
                    .header("anthropic-version", VERSION)
                    .header("content-type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo serializar la petición a Anthropic", e);
        }
    }
}
