package liquid.security;

import java.util.List;

/**
 * Identidad autenticada que viaja en el access token.
 * tenantId es opcional: solo lo usan los proyectos multi-tenant (Atrio).
 */
public record AuthPrincipal(
        long userId,
        String email,
        List<String> roles,
        Long tenantId
) {
    public boolean hasRole(String role) {
        return roles != null && roles.contains(role);
    }
}
