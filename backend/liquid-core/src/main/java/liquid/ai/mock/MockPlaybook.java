package liquid.ai.mock;

import liquid.ai.AiRequest;
import liquid.ai.AiResponse;

import java.util.Optional;

/**
 * Punto de extensión por proyecto: cada app puede registrar un bean MockPlaybook
 * para que el MockAiProvider responda de forma plausible en SU dominio
 * (p. ej. Atrio propone huecos de agenda, Claro responde con citas [n]).
 * Si devuelve empty, el mock cae al generador determinista genérico.
 */
public interface MockPlaybook {

    Optional<AiResponse> respond(AiRequest request);
}
