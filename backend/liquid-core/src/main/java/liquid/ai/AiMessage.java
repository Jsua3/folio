package liquid.ai;

/** Mensaje del diálogo con el modelo. */
public record AiMessage(Role role, String content) {

    public enum Role { SYSTEM, USER, ASSISTANT }

    public static AiMessage system(String content) {
        return new AiMessage(Role.SYSTEM, content);
    }

    public static AiMessage user(String content) {
        return new AiMessage(Role.USER, content);
    }

    public static AiMessage assistant(String content) {
        return new AiMessage(Role.ASSISTANT, content);
    }
}
