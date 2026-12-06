package vn.edu.uth.scentstation.security;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import vn.edu.uth.scentstation.config.AppProperties;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class JwtTokenServiceTest {

    private final Clock fixedClock = Clock.fixed(Instant.parse("2026-12-06T09:00:00Z"), ZoneOffset.UTC);
    private final AppProperties props = new AppProperties(
            null,
            new AppProperties.Security("rewrite-main-unit-test-jwt-secret-key-32bytes!", 3600L),
            null, null, null, null
    );
    private final JwtTokenService jwtTokenService = new JwtTokenService(props, fixedClock);

    @AfterEach
    void clearTenantContext() {
        TenantContext.clear();
    }

    @Test
    void generatesAndParsesAuthenticatedUser() {
        AuthenticatedUser user = new AuthenticatedUser(
                5L, 1L, "admin@maisonaroma.local", "Maison Aroma Admin", 2, Set.of(Roles.BRAND_ADMIN)
        );
        String token = jwtTokenService.generateToken(user);

        Optional<AuthenticatedUser> parsed = jwtTokenService.parseToken(token);
        assertThat(parsed).isPresent();
        assertThat(parsed.get().userId()).isEqualTo(5L);
        assertThat(parsed.get().brandId()).isEqualTo(1L);
        assertThat(parsed.get().email()).isEqualTo("admin@maisonaroma.local");
        assertThat(parsed.get().tokenVersion()).isEqualTo(2);
        assertThat(parsed.get().roles()).containsExactly(Roles.BRAND_ADMIN);
    }

    @Test
    void rejectsTamperedOrBlankToken() {
        assertThat(jwtTokenService.parseToken("")).isEmpty();
        assertThat(jwtTokenService.parseToken("not.a.valid.jwt")).isEmpty();
    }

    @Test
    void tenantContextStoresAndClearsCurrentBrand() {
        AuthenticatedUser user = new AuthenticatedUser(
                5L, 42L, "ops@maisonaroma.local", "Ops", 1, Set.of(Roles.OPERATIONS_MANAGER)
        );
        TenantContext.set(user);
        assertThat(TenantContext.currentBrandId()).isEqualTo(42L);
        assertThat(TenantContext.isPlatformAdmin()).isFalse();
        TenantContext.clear();
        assertThat(TenantContext.currentBrandId()).isNull();
    }
}
