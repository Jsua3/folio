package liquid.security;

/**
 * Par emitido en login y en cada rotación de refresh.
 * previousRefreshJti permite al proyecto invalidar el refresh anterior (rotación estricta).
 */
public record TokenPair(
        String accessToken,
        String refreshToken,
        String refreshJti,
        String previousRefreshJti
) {}
