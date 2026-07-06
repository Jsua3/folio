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
import java.util.Locale;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Proveedor contra cualquier API compatible con OpenAI (chat/completions + embeddings):
 * OpenAI, Groq, Ollama, LM Studio, etc. Base URL configurable por liquid.ai.base-url.
 */
public class OpenAiCompatibleProvider implements AiGateway {

    private final LiquidAiProperties props;
    private final ObjectMapper mapper;
    private final HttpClient http;
    private final String baseUrl;

    public OpenAiCompatibleProvider(LiquidAiProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
        this.baseUrl = (props.baseUrl() == null || props.baseUrl().isBlank()
                ? "https://api.openai.com/v1" : props.baseUrl()).replaceAll("/$", "");
    }

    @Override
    public AiResponse chat(AiRequest request) {
        JsonNode root = post(baseUrl + "/chat/completions", buildBody(request, false));
        JsonNode message = root.path("choices").path(0).path("message");
        List<AiToolCall> toolCalls = new ArrayList<>();
        for (JsonNode tc : message.path("tool_calls")) {
            toolCalls.add(new AiToolCall(
                    tc.path("id").asText(),
                    tc.path("function").path("name").asText(),
                    parseArgs(tc.path("function").path("arguments").asText("{}"))));
        }
        return new AiResponse(message.path("content").asText(""), toolCalls,
                root.path("usage").path("prompt_tokens").asInt(),
                root.path("usage").path("completion_tokens").asInt(),
                providerName(), props.model());
    }

    @Override
    public void chatStream(AiRequest request, AiStreamHandler handler) {
        try {
            HttpResponse<Stream<String>> response = http.send(
                    httpRequest(baseUrl + "/chat/completions", buildBody(request, true)),
                    HttpResponse.BodyHandlers.ofLines());
            if (response.statusCode() >= 400) {
                throw new IllegalStateException("El proveedor respondió " + response.statusCode());
            }
            StringBuilder full = new StringBuilder();
            response.body().forEach(line -> {
                if (!line.startsWith("data:")) return;
                String payload = line.substring(5).trim();
                if ("[DONE]".equals(payload)) return;
                try {
                    String token = mapper.readTree(payload)
                            .path("choices").path(0).path("delta").path("content").asText("");
                    if (!token.isEmpty()) {
                        full.append(token);
                        handler.onToken(token);
                    }
                } catch (IOException ignored) {
                    // línea no-JSON
                }
            });
            handler.onComplete(new AiResponse(full.toString(), List.of(),
                    0, full.length() / 4, providerName(), props.model()));
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            handler.onError(new IllegalStateException("Fallo de streaming con el proveedor OpenAI-compatible", e));
        }
    }

    @Override
    public List<float[]> embed(List<String> texts) {
        Map<String, Object> body = Map.of(
                "model", props.embeddingsModel() == null ? "text-embedding-3-small" : props.embeddingsModel(),
                "input", texts);
        JsonNode root = post(baseUrl + "/embeddings", body);
        List<float[]> vectors = new ArrayList<>(texts.size());
        for (JsonNode item : root.path("data")) {
            JsonNode arr = item.path("embedding");
            float[] v = new float[arr.size()];
            for (int i = 0; i < arr.size(); i++) v[i] = (float) arr.get(i).asDouble();
            vectors.add(v);
        }
        return vectors;
    }

    @Override
    public String providerName() {
        return "openai-compatible";
    }

    private Map<String, Object> buildBody(AiRequest request, boolean stream) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", props.model());
        if (request.temperature() != null) body.put("temperature", request.temperature());
        if (request.maxTokens() != null) body.put("max_tokens", request.maxTokens());
        if (stream) body.put("stream", true);
        body.put("messages", request.messages().stream()
                .map(m -> Map.of("role", m.role().name().toLowerCase(Locale.ROOT), "content", m.content()))
                .toList());
        if (!request.tools().isEmpty()) {
            body.put("tools", request.tools().stream()
                    .map(t -> Map.of("type", "function", "function", Map.of(
                            "name", t.name(),
                            "description", t.description() == null ? "" : t.description(),
                            "parameters", t.toJsonSchema())))
                    .toList());
        }
        return body;
    }

    private Map<String, Object> parseArgs(String json) {
        try {
            return mapper.readValue(json, Map.class);
        } catch (IOException e) {
            return Map.of("_raw", json);
        }
    }

    private JsonNode post(String url, Map<String, Object> body) {
        try {
            HttpResponse<String> response = http.send(httpRequest(url, body), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 400) {
                throw new IllegalStateException("El proveedor respondió " + response.statusCode() + ": " + response.body());
            }
            return mapper.readTree(response.body());
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new IllegalStateException("Fallo llamando al proveedor OpenAI-compatible", e);
        }
    }

    private HttpRequest httpRequest(String url, Map<String, Object> body) {
        try {
            return HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(120))
                    .header("Authorization", "Bearer " + props.apiKey())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo serializar la petición", e);
        }
    }
}
