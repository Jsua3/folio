package folio.ia;

import liquid.security.AuthPrincipal;
import liquid.security.CurrentUser;
import liquid.security.ratelimit.RateLimited;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoints IA (§9.2.6) con política de rate limit estricta (20 req/hora, liquid-core).
 * Herramientas de venta: ADMIN y VENDEDOR.
 */
@RestController
@RequestMapping("/api/ia")
@PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
public class IaController {

    private final FolioAiService service;

    public IaController(FolioAiService service) {
        this.service = service;
    }

    @PostMapping("/clientes/{id}/resumen")
    @RateLimited(policy = "ai")
    public FolioAiService.Resumen resumenCliente(@PathVariable long id,
                                                 @CurrentUser AuthPrincipal usuario) {
        return service.resumenCliente(id, usuario.userId());
    }

    @PostMapping("/oportunidades/{id}/email-seguimiento")
    @RateLimited(policy = "ai")
    public FolioAiService.BorradorEmail emailSeguimiento(
            @PathVariable long id,
            @RequestParam(defaultValue = "formal") String tono,
            @CurrentUser AuthPrincipal usuario) {
        return service.emailSeguimiento(id, tono, usuario.userId());
    }

    @PostMapping("/oportunidades/{id}/score")
    @RateLimited(policy = "ai")
    public FolioAiService.Score score(@PathVariable long id, @CurrentUser AuthPrincipal usuario) {
        return service.score(id, usuario.userId());
    }
}
