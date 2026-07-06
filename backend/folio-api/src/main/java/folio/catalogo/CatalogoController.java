package folio.catalogo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/catalogo")
public class CatalogoController {

    private final ProductoServicioRepository catalogo;

    public CatalogoController(ProductoServicioRepository catalogo) {
        this.catalogo = catalogo;
    }

    public record ProductoCmd(@NotBlank String nombre, @PositiveOrZero long precioCop,
                              @NotBlank @Pattern(regexp = "PRODUCTO|SERVICIO") String tipo,
                              Boolean activo) {
    }

    @GetMapping
    public List<ProductoServicio> listar() {
        return catalogo.findByActivoTrueOrderByNombreAsc();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public ProductoServicio crear(@Valid @RequestBody ProductoCmd cmd) {
        return catalogo.save(new ProductoServicio(cmd.nombre(), cmd.precioCop(), cmd.tipo()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ProductoServicio actualizar(@PathVariable long id, @Valid @RequestBody ProductoCmd cmd) {
        ProductoServicio producto = catalogo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "producto-inexistente",
                        "El producto o servicio no existe"));
        producto.actualizar(cmd.nombre(), cmd.precioCop(), cmd.tipo(),
                cmd.activo() == null || cmd.activo());
        return catalogo.save(producto);
    }
}
