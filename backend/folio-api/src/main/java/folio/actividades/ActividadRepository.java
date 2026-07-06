package folio.actividades;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface ActividadRepository extends JpaRepository<Actividad, Long> {

    List<Actividad> findByClienteIdOrderByFechaDesc(Long clienteId);

    List<Actividad> findByOportunidadIdOrderByFechaDesc(Long oportunidadId);

    List<Actividad> findTop15ByClienteIdOrderByFechaDesc(Long clienteId);

    long countByOportunidadIdAndFechaAfter(Long oportunidadId, Instant desde);
}
