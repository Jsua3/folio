package folio.cotizaciones;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CotizacionRepository extends JpaRepository<Cotizacion, Long> {

    List<Cotizacion> findAllByOrderByActualizadoEnDesc();

    List<Cotizacion> findByEstadoOrderByActualizadoEnDesc(String estado);

    List<Cotizacion> findByClienteIdOrderByActualizadoEnDesc(Long clienteId);
}
