package liquid.ai;

/**
 * Receptor de streaming token a token. Compatible con SseEmitter de Spring MVC
 * sin arrastrar dependencias reactivas al núcleo.
 */
public interface AiStreamHandler {

    void onToken(String token);

    void onComplete(AiResponse full);

    default void onError(Throwable error) {
        // por defecto: propagar
        if (error instanceof RuntimeException re) throw re;
        throw new IllegalStateException(error);
    }
}
