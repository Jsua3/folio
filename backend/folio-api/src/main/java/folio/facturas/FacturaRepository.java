package folio.facturas;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface FacturaRepository extends JpaRepository<Factura, Long> {

    List<Factura> findAllByOrderByEmitidaEnDesc();

    List<Factura> findByClienteIdOrderByEmitidaEnDesc(Long clienteId);

    List<Factura> findByEmitidaEnAfterOrderByEmitidaEnDesc(Instant desde);

    boolean existsByCotizacionId(Long cotizacionId);
}
