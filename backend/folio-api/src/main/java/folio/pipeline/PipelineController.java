package folio.pipeline;

import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Kanban de pipeline (§9.2.2). Las mutaciones son de ADMIN/VENDEDOR;
 * CONTADOR solo lee (403 en mutaciones — invariante §9.5.3).
 */
@RestController
@RequestMapping("/api")
public class PipelineController {

    private final OportunidadRepository oportunidades;
    private final ClienteRepository clientes;

    public PipelineController(OportunidadRepository oportunidades, ClienteRepository clientes) {
        this.oportunidades = oportunidades;
        this.clientes = clientes;
    }

    public record OportunidadCmd(@NotNull Long clienteId, @NotBlank String titulo,
                                 @PositiveOrZero long valorEstimadoCop, Long responsableId) {
    }

    public record MoverCmd(@NotBlank String etapa) {
    }

    public record TarjetaDto(long id, long clienteId, String clienteNombre, String titulo,
                             long valorEstimadoCop, String etapa, Long responsableId,
                             Instant actualizadoEn) {
    }

    public record ColumnaDto(String etapa, long totalCop, int cantidad, List<TarjetaDto> tarjetas) {
    }

    @GetMapping("/pipeline")
    public List<ColumnaDto> pipeline() {
        Map<Long, String> nombres = clientes.findAll().stream()
                .collect(Collectors.toMap(Cliente::getId, Cliente::getNombre, (a, b) -> a));
        Map<String, List<TarjetaDto>> porEtapa = oportunidades.findAllByOrderByActualizadoEnDesc().stream()
                .map(o -> new TarjetaDto(o.getId(), o.getClienteId(),
                        nombres.getOrDefault(o.getClienteId(), "—"), o.getTitulo(),
                        o.getValorEstimadoCop(), o.getEtapa(), o.getResponsableId(), o.getActualizadoEn()))
                .collect(Collectors.groupingBy(TarjetaDto::etapa));
        return Oportunidad.ETAPAS.stream()
                .map(etapa -> {
                    List<TarjetaDto> tarjetas = porEtapa.getOrDefault(etapa, List.of());
                    long total = tarjetas.stream().mapToLong(TarjetaDto::valorEstimadoCop).sum();
                    return new ColumnaDto(etapa, total, tarjetas.size(), tarjetas);
                })
                .toList();
    }

    @PostMapping("/oportunidades")
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    @ResponseStatus(HttpStatus.CREATED)
    public Oportunidad crear(@Valid @RequestBody OportunidadCmd cmd) {
        if (!clientes.existsById(cmd.clienteId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "cliente-inexistente", "El cliente no existe");
        }
        return oportunidades.save(new Oportunidad(cmd.clienteId(), cmd.titulo(),
                cmd.valorEstimadoCop(), "NUEVO", cmd.responsableId()));
    }

    @PutMapping("/oportunidades/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    public Oportunidad actualizar(@PathVariable long id, @Valid @RequestBody OportunidadCmd cmd) {
        Oportunidad oportunidad = obtener(id);
        oportunidad.actualizar(cmd.titulo(), cmd.valorEstimadoCop(), cmd.responsableId());
        return oportunidades.save(oportunidad);
    }

    @PatchMapping("/oportunidades/{id}/etapa")
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    public Oportunidad mover(@PathVariable long id, @Valid @RequestBody MoverCmd cmd) {
        if (!Oportunidad.ETAPAS.contains(cmd.etapa())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "etapa-invalida",
                    "Etapa desconocida: " + cmd.etapa());
        }
        Oportunidad oportunidad = obtener(id);
        oportunidad.moverA(cmd.etapa());
        return oportunidades.save(oportunidad);
    }

    private Oportunidad obtener(long id) {
        return oportunidades.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "oportunidad-inexistente",
                        "La oportunidad no existe"));
    }
}
