package folio.clientes;

import folio.actividades.Actividad;
import folio.actividades.ActividadRepository;
import folio.pipeline.Oportunidad;
import folio.pipeline.OportunidadRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/clientes")
public class ClienteController {

    private final ClienteRepository clientes;
    private final ActividadRepository actividades;
    private final OportunidadRepository oportunidades;

    public ClienteController(ClienteRepository clientes, ActividadRepository actividades,
                             OportunidadRepository oportunidades) {
        this.clientes = clientes;
        this.actividades = actividades;
        this.oportunidades = oportunidades;
    }

    public record ClienteCmd(@NotBlank String nombre, String nitCc, String email,
                             String telefono, String ciudad, String notas) {
    }

    public record TimelineEntry(long id, String tipo, String contenido, Instant fecha, Long oportunidadId) {
    }

    public record OportunidadResumen(long id, String titulo, String etapa, long valorEstimadoCop) {
    }

    public record ClienteDetalle(Cliente cliente, List<TimelineEntry> timeline,
                                 List<OportunidadResumen> oportunidades) {
    }

    @GetMapping
    public List<Cliente> listar(@RequestParam(required = false) String q) {
        return (q == null || q.isBlank())
                ? clientes.findAllByOrderByNombreAsc()
                : clientes.findByNombreContainingIgnoreCaseOrderByNombreAsc(q.strip());
    }

    @GetMapping("/{id}")
    public ClienteDetalle detalle(@PathVariable long id) {
        Cliente cliente = obtener(id);
        List<TimelineEntry> timeline = actividades.findByClienteIdOrderByFechaDesc(id).stream()
                .map(a -> new TimelineEntry(a.getId(), a.getTipo(), a.getContenido(),
                        a.getFecha(), a.getOportunidadId()))
                .toList();
        List<OportunidadResumen> ops = oportunidades.findByClienteIdOrderByActualizadoEnDesc(id).stream()
                .map(o -> new OportunidadResumen(o.getId(), o.getTitulo(), o.getEtapa(),
                        o.getValorEstimadoCop()))
                .toList();
        return new ClienteDetalle(cliente, timeline, ops);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    @ResponseStatus(HttpStatus.CREATED)
    public Cliente crear(@Valid @RequestBody ClienteCmd cmd) {
        return clientes.save(new Cliente(cmd.nombre(), cmd.nitCc(), cmd.email(),
                cmd.telefono(), cmd.ciudad(), cmd.notas()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    public Cliente actualizar(@PathVariable long id, @Valid @RequestBody ClienteCmd cmd) {
        Cliente cliente = obtener(id);
        cliente.actualizar(cmd.nombre(), cmd.nitCc(), cmd.email(),
                cmd.telefono(), cmd.ciudad(), cmd.notas());
        return clientes.save(cliente);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminar(@PathVariable long id) {
        clientes.delete(obtener(id));
    }

    private Cliente obtener(long id) {
        return clientes.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "cliente-inexistente",
                        "El cliente no existe"));
    }
}
