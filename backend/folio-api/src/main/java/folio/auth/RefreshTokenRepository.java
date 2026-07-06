package folio.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, String> {

    @Modifying
    @Query("UPDATE RefreshToken t SET t.revocado = true WHERE t.usuarioId = :usuarioId")
    void revocarTodosDelUsuario(Long usuarioId);
}
