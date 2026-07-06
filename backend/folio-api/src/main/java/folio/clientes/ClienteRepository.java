package folio.clientes;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ClienteRepository extends JpaRepository<Cliente, Long> {

    List<Cliente> findAllByOrderByNombreAsc();

    List<Cliente> findByNombreContainingIgnoreCaseOrderByNombreAsc(String q);
}
