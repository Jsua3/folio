package folio.auth;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UsuarioRepository extends JpaRepository<Usuario, Long> {

    Optional<Usuario> findByEmail(String email);

    /**
     * Lectura BLOQUEANTE para el read-modify-write de preferencias.
     *
     * Lo exige el contrato de CuentaStore: bajo READ COMMITTED dos peticiones
     * concurrentes leerian ambas el estado viejo y la segunda pisaria a la
     * primera con un fundido calculado sobre datos obsoletos. Hoy es
     * inobservable porque solo existe la clave `tema`; la ausencia de sintoma
     * no es ausencia de carrera. No lo cambies por findById "porque va igual".
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM Usuario u WHERE u.id = :id")
    Optional<Usuario> findByIdBloqueando(@Param("id") Long id);

    /**
     * Sin distinguir mayusculas aunque la columna sea `text UNIQUE` y por tanto
     * sensible: si `A@x.com` y `a@x.com` coexistieran, el login por correo de
     * los otros proyectos casaria con dos filas (javadoc del puerto).
     */
    @Query("SELECT count(u) > 0 FROM Usuario u WHERE lower(u.email) = lower(:email) AND u.id <> :usuarioId")
    boolean existeOtroConEmail(@Param("email") String email, @Param("usuarioId") long usuarioId);
}
