package folio.auth;

import liquid.cuenta.SesionesStore;
import org.springframework.stereotype.Component;

/**
 * Implementacion del puerto SesionesStore sobre `refresh_token` de Folio, que
 * modela la revocacion como `revocado boolean` (igual que Atrio; Savia, Pulso y
 * Cauce usan `revocado_en timestamptz` con NULL = viva).
 */
@Component
public class SesionesStoreJpa implements SesionesStore {

    private final RefreshTokenRepository tokens;

    public SesionesStoreJpa(RefreshTokenRepository tokens) {
        this.tokens = tokens;
    }

    @Override
    public int revocarTodasMenos(long usuarioId, String jtiConservado) {
        return tokens.revocarTodasMenos(usuarioId, jtiConservado);
    }
}
