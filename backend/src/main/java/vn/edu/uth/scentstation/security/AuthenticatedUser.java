package vn.edu.uth.scentstation.security;

import java.util.Set;

public record AuthenticatedUser(
        Long userId,
        Long brandId,
        String email,
        String fullName,
        int tokenVersion,
        Set<String> roles
) {

    public AuthenticatedUser {
        roles = roles == null ? Set.of() : Set.copyOf(roles);
    }

    public boolean isPlatformAdmin() {
        return brandId == null && roles.contains(Roles.PLATFORM_SUPER_ADMIN);
    }

    public boolean hasRole(String role) {
        return roles.contains(role);
    }
}
