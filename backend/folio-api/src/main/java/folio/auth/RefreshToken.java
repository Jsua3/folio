package folio.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

import java.time.Instant;

/** Registro del jti activo de cada refresh token — la rotación estricta invalida el anterior. */
@Entity
@jakarta.persistence.Table(name = "refresh_token")
public class RefreshToken {

    @Id
    private String jti;

    @Column(name = "usuario_id", nullable = false)
    private Long usuarioId;

    @Column(name = "expira_en", nullable = false)
    private Instant expiraEn;

    @Column(nullable = false)
    private boolean revocado;

    protected RefreshToken() {
    }

    public RefreshToken(String jti, Long usuarioId, Instant expiraEn) {
        this.jti = jti;
        this.usuarioId = usuarioId;
        this.expiraEn = expiraEn;
        this.revocado = false;
    }

    public String getJti() { return jti; }
    public Long getUsuarioId() { return usuarioId; }
    public Instant getExpiraEn() { return expiraEn; }
    public boolean isRevocado() { return revocado; }
    public void revocar() { this.revocado = true; }
}
