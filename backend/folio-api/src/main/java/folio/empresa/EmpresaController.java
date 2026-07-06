package folio.empresa;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;

@RestController
@RequestMapping("/api/empresa")
public class EmpresaController {

    private final EmpresaService service;
    private final EmpresaRepository empresas;

    public EmpresaController(EmpresaService service, EmpresaRepository empresas) {
        this.service = service;
        this.empresas = empresas;
    }

    public record EmpresaCmd(@NotBlank String nombre, @NotBlank String nit, String direccion,
                             String ciudad, @NotNull @DecimalMin("0") BigDecimal ivaPct,
                             @NotBlank String prefijoFactura) {
    }

    @GetMapping
    public Empresa actual() {
        return service.actual();
    }

    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    public Empresa actualizar(@Valid @RequestBody EmpresaCmd cmd) {
        Empresa empresa = service.actual();
        empresa.actualizar(cmd.nombre(), cmd.nit(), cmd.direccion(), cmd.ciudad(),
                cmd.ivaPct(), cmd.prefijoFactura());
        return empresas.save(empresa);
    }
}
