package folio.pipeline;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OportunidadRepository extends JpaRepository<Oportunidad, Long> {

    List<Oportunidad> findAllByOrderByActualizadoEnDesc();

    List<Oportunidad> findByClienteIdOrderByActualizadoEnDesc(Long clienteId);
}
