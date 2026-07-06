package folio.cotizaciones;

import folio.facturas.Factura;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/cotizaciones")
public class CotizacionController {

    private final CotizacionService service;

    public CotizacionController(CotizacionService service) {
        this.service = service;
    }

    public record CotizacionCmd(@NotNull Long clienteId, LocalDate vence, String notas,
                                @NotEmpty List<CotizacionService.ItemCmd> items) {
    }

    public record EstadoCmd(@NotNull String estado) {
    }

    @GetMapping
    public List<CotizacionService.CotizacionDto> listar(@RequestParam(required = false) String estado) {
        return service.listado(estado);
    }

    @GetMapping("/{id}")
    public CotizacionService.CotizacionDto detalle(@PathVariable long id) {
        return service.detalle(id);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    @ResponseStatus(HttpStatus.CREATED)
    public CotizacionService.CotizacionDto crear(@Valid @RequestBody CotizacionCmd cmd,
                                                 @CurrentUser AuthPrincipal usuario) {
        return service.crear(cmd.clienteId(), cmd.vence(), cmd.notas(), cmd.items(), usuario.userId());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    public CotizacionService.CotizacionDto actualizar(@PathVariable long id,
                                                      @Valid @RequestBody CotizacionCmd cmd,
                                                      @CurrentUser AuthPrincipal usuario) {
        return service.actualizar(id, cmd.clienteId(), cmd.vence(), cmd.notas(), cmd.items(),
                usuario.userId());
    }

    @PostMapping("/{id}/enviar")
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    public CotizacionService.CotizacionDto enviar(@PathVariable long id,
                                                  @CurrentUser AuthPrincipal usuario) {
        return service.enviar(id, usuario.userId());
    }

    @PostMapping("/{id}/estado")
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    public CotizacionService.CotizacionDto cambiarEstado(@PathVariable long id,
                                                         @Valid @RequestBody EstadoCmd cmd,
                                                         @CurrentUser AuthPrincipal usuario) {
        return service.cambiarEstado(id, cmd.estado(), usuario.userId());
    }

    /** Convierte en factura: emite, así que exige rol con facturación (§9.5.3). */
    @PostMapping("/{id}/convertir")
    @PreAuthorize("hasAnyRole('ADMIN','CONTADOR')")
    @ResponseStatus(HttpStatus.CREATED)
    public Factura convertir(@PathVariable long id, @CurrentUser AuthPrincipal usuario) {
        return service.convertirEnFactura(id, usuario.userId());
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
