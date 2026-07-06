package liquid.ai.mock;

import liquid.ai.AiGateway;
import liquid.ai.AiMessage;
import liquid.ai.AiRequest;
import liquid.ai.AiResponse;
import liquid.ai.AiStreamHandler;
import liquid.ai.AiToolCall;
import liquid.ai.LiquidAiProperties;
import liquid.ai.tools.ToolDefinition;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.regex.Pattern;

/**
 * Proveedor mock OBLIGATORIO (§4): sin API key, demos y tests corren offline con
 * respuestas deterministas y plausibles. Determinismo: misma petición → misma respuesta
 * (semilla = SHA-256 del diálogo). Los proyectos afinan el realismo con un MockPlaybook.
 */
public class MockAiProvider implements AiGateway {

    private static final Pattern WORD = Pattern.compile("[a-záéíóúñü]{5,}", Pattern.CASE_INSENSITIVE);

    private final LiquidAiProperties props;
    private final List<MockPlaybook> playbooks;

    public MockAiProvider(LiquidAiProperties props, List<MockPlaybook> playbooks) {
        this.props = props;
        this.playbooks = playbooks == null ? List.of() : playbooks;
    }

    @Override
    public AiResponse chat(AiRequest request) {
        for (MockPlaybook playbook : playbooks) {
            Optional<AiResponse> scripted = playbook.respond(request);
            if (scripted.isPresent()) return scripted.get();
        }
        long seed = seedOf(request);
        Random random = new Random(seed);

        // Si hay herramientas y el usuario menciona alguna (o hay una sola), el mock la "usa".
        Optional<ToolDefinition> tool = pickTool(request);
        if (tool.isPresent()) {
            AiToolCall call = new AiToolCall("mock-" + Math.abs(seed), tool.get().name(), defaultArgs(tool.get(), random));
            return new AiResponse("", List.of(call), approxTokens(request), 24, providerName(), "mock");
        }

        String text = composeText(request, random);
        return new AiResponse(text, List.of(), approxTokens(request), text.length() / 4, providerName(), "mock");
    }

    @Override
    public void chatStream(AiRequest request, AiStreamHandler handler) {
        AiResponse full = chat(request);
        String[] words = full.text().split("(?<= )");
        StringBuilder chunk = new StringBuilder();
        int emitted = 0;
        for (String word : words) {
            chunk.append(word);
            if (++emitted % 3 == 0) {
                handler.onToken(chunk.toString());
                chunk.setLength(0);
            }
        }
        if (!chunk.isEmpty()) handler.onToken(chunk.toString());
        handler.onComplete(full);
    }

    @Override
    public List<float[]> embed(List<String> texts) {
        int dim = props.mockEmbeddingDimension();
        List<float[]> vectors = new ArrayList<>(texts.size());
        for (String text : texts) {
            Random random = new Random(hash(text.strip().toLowerCase(Locale.ROOT)));
            float[] v = new float[dim];
            double norm = 0;
            for (int i = 0; i < dim; i++) {
                v[i] = (float) random.nextGaussian();
                norm += v[i] * v[i];
            }
            norm = Math.sqrt(norm);
            for (int i = 0; i < dim; i++) v[i] /= (float) norm;
            vectors.add(v);
        }
        return vectors;
    }

    @Override
    public String providerName() {
        return "mock";
    }

    // ---------- generación determinista ----------

    private String composeText(AiRequest request, Random random) {
        String lastUser = lastUserMessage(request);
        List<String> topics = WORD.matcher(lastUser).results()
                .map(m -> m.group().toLowerCase(Locale.ROOT))
                .distinct()
                .limit(3)
                .toList();
        String topic = topics.isEmpty() ? "tu consulta" : String.join(", ", topics);

        String[] openings = {
                "Con la información disponible sobre %s, esto es lo esencial:",
                "Revisé lo relacionado con %s y aquí va un resumen claro:",
                "Sobre %s, estos son los puntos que importan:"
        };
        String[] bodies = {
                "los datos muestran un comportamiento estable, con una variación moderada que conviene vigilar en el corto plazo.",
                "hay tres elementos a considerar: el estado actual, la tendencia del último periodo y una acción concreta recomendada.",
                "la situación es manejable; el siguiente paso razonable es validar la información clave antes de decidir."
        };
        String text = openings[random.nextInt(openings.length)].formatted(topic)
                + " " + bodies[random.nextInt(bodies.length)]
                + " (Respuesta generada por MockAiProvider — configura liquid.ai.provider para usar un modelo real.)";

        if (systemDemandsCitations(request)) {
            text = text.replaceFirst("\\.", " [1].");
        }
        return text;
    }

    private Optional<ToolDefinition> pickTool(AiRequest request) {
        if (request.tools().isEmpty()) return Optional.empty();
        String lastUser = lastUserMessage(request).toLowerCase(Locale.ROOT);
        return request.tools().stream()
                .filter(t -> lastUser.contains(t.name().toLowerCase(Locale.ROOT)))
                .findFirst()
                .or(() -> request.tools().size() == 1 ? Optional.of(request.tools().get(0)) : Optional.empty());
    }

    private Map<String, Object> defaultArgs(ToolDefinition tool, Random random) {
        Map<String, Object> args = new LinkedHashMap<>();
        tool.params().forEach((name, param) -> {
            if (!param.required()) return;
            args.put(name, switch (param.type()) {
                case "number" -> Math.round(random.nextDouble() * 1000) / 10.0;
                case "integer" -> random.nextInt(10) + 1;
                case "boolean" -> random.nextBoolean();
                default -> "demo-" + name;
            });
        });
        return args;
    }

    private boolean systemDemandsCitations(AiRequest request) {
        return request.messages().stream()
                .filter(m -> m.role() == AiMessage.Role.SYSTEM)
                .anyMatch(m -> m.content().contains("[n]") || m.content().toLowerCase(Locale.ROOT).contains("cita"));
    }

    private String lastUserMessage(AiRequest request) {
        for (int i = request.messages().size() - 1; i >= 0; i--) {
            AiMessage m = request.messages().get(i);
            if (m.role() == AiMessage.Role.USER) return m.content();
        }
        return "";
    }

    private int approxTokens(AiRequest request) {
        return request.messages().stream().mapToInt(m -> m.content().length() / 4).sum();
    }

    private long seedOf(AiRequest request) {
        StringBuilder sb = new StringBuilder();
        request.messages().forEach(m -> sb.append(m.role()).append('|').append(m.content()).append('\n'));
        return hash(sb.toString());
    }

    private long hash(String input) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
            long h = 0;
            for (int i = 0; i < 8; i++) h = (h << 8) | (digest[i] & 0xff);
            return h;
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
