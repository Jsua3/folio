package folio.facturas;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import liquid.security.AuthPrincipal;
import liquid.security.CurrentUser;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/**
 * Facturación global: SOLO ADMIN y CONTADOR (VENDEDOR recibe 403 — invariante §9.5.3).
 */
@RestController
@RequestMapping("/api/facturas")
@PreAuthorize("hasAnyRole('ADMIN','CONTADOR')")
public class FacturaController {

    private final FacturaService service;

    public FacturaController(FacturaService service) {
        this.service = service;
    }

    public record EmitirCmd(@NotNull Long clienteId, LocalDate vence,
                            @NotEmpty List<FacturaService.ItemCmd> items) {
    }

    @GetMapping
    public List<FacturaService.FacturaDto> listar(@RequestParam(required = false) String estado) {
        return service.listado(estado);
    }

    @GetMapping("/aging")
    public FacturaService.AgingResumen aging() {
        return service.aging();
    }

    @GetMapping("/{id}")
    public FacturaService.FacturaDto detalle(@PathVariable long id) {
        return service.detalle(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FacturaService.FacturaDto emitir(@Valid @RequestBody EmitirCmd cmd,
                                            @CurrentUser AuthPrincipal usuario) {
        Factura factura = service.emitir(cmd.clienteId(), cmd.vence(), cmd.items(),
                null, usuario.userId());
        return service.detalle(factura.getId());
    }

    @PostMapping("/{id}/pagar")
    public FacturaService.FacturaDto pagar(@PathVariable long id, @CurrentUser AuthPrincipal usuario) {
        service.marcarPagada(id, usuario.userId());
        return service.detalle(id);
    }

    @PostMapping("/{id}/anular")
    public FacturaService.FacturaDto anular(@PathVariable long id, @CurrentUser AuthPrincipal usuario) {
        service.anular(id, usuario.userId());
        return service.detalle(id);
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable long id) {
        var dto = service.detalle(id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "inline; filename=\"" + dto.numero() + ".pdf\"")
                .body(service.pdf(id));
    }
}
