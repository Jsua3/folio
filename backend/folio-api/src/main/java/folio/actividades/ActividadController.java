package folio.actividades;

import folio.clientes.ClienteRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import liquid.security.AuthPrincipal;
import liquid.security.CurrentUser;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;

/** Registro rápido tipo comentario en el timeline del cliente (§9.2.1). */
@RestController
@RequestMapping("/api/actividades")
public class ActividadController {

    private final ActividadRepository actividades;
    private final ClienteRepository clientes;

    public ActividadController(ActividadRepository actividades, ClienteRepository clientes) {
        this.actividades = actividades;
        this.clientes = clientes;
    }

    public record ActividadCmd(
            @NotNull Long clienteId,
            Long oportunidadId,
            @NotBlank @Pattern(regexp = "NOTA|LLAMADA|REUNION|EMAIL") String tipo,
            @NotBlank String contenido) {
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','VENDEDOR')")
    @ResponseStatus(HttpStatus.CREATED)
    public Actividad crear(@Valid @RequestBody ActividadCmd cmd, @CurrentUser AuthPrincipal usuario) {
        if (!clientes.existsById(cmd.clienteId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "cliente-inexistente", "El cliente no existe");
        }
        return actividades.save(new Actividad(cmd.clienteId(), cmd.oportunidadId(),
                usuario.userId(), cmd.tipo(), cmd.contenido(), Instant.now()));
    }
}
