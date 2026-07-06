package folio.catalogo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProductoServicioRepository extends JpaRepository<ProductoServicio, Long> {

    List<ProductoServicio> findByActivoTrueOrderByNombreAsc();
}
