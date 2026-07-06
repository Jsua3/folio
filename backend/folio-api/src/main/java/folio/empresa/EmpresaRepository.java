package folio.empresa;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface EmpresaRepository extends JpaRepository<Empresa, Long> {

    /** Folio opera una sola empresa por instalación (white-label). */
    Optional<Empresa> findFirstByOrderByIdAsc();
}
