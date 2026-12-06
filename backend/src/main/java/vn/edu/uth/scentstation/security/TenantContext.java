package vn.edu.uth.scentstation.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.edu.uth.scentstation.common.ApiException;

import java.util.Optional;

public final class TenantContext {

    private static final ThreadLocal<AuthenticatedUser> CURRENT = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void set(AuthenticatedUser user) {
        CURRENT.set(user);
    }

    public static void clear() {
        CURRENT.remove();
    }

    public static Optional<AuthenticatedUser> get() {
        AuthenticatedUser user = CURRENT.get();
        if (user != null) {
            return Optional.of(user);
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthenticatedUser principal) {
            return Optional.of(principal);
        }
        return Optional.empty();
    }

    public static AuthenticatedUser requireUser() {
        return get().orElseThrow(() -> ApiException.unauthorized("Authentication is required"));
    }

    public static Long currentBrandId() {
        return get().map(AuthenticatedUser::brandId).orElse(null);
    }

    public static boolean isPlatformAdmin() {
        return get().map(AuthenticatedUser::isPlatformAdmin).orElse(false);
    }
}
