package vn.edu.uth.scentstation.domain.user;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.config.AppProperties;
import vn.edu.uth.scentstation.domain.brand.dto.CreateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.domain.brand.service.BrandService;
import vn.edu.uth.scentstation.domain.user.dto.AssignRoleRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.entity.Role;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.entity.UserRole;
import vn.edu.uth.scentstation.domain.user.entity.UserRoleId;
import vn.edu.uth.scentstation.domain.user.repository.RoleRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRoleRepository;
import vn.edu.uth.scentstation.domain.user.service.AuthService;
import vn.edu.uth.scentstation.domain.user.service.RoleService;
import vn.edu.uth.scentstation.domain.user.service.UserService;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.JwtTokenService;
import vn.edu.uth.scentstation.security.Roles;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-06T10:00:00Z");

    private final Clock fixedClock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final JwtTokenService jwtTokenService = new JwtTokenService(
            new AppProperties(
                    null,
                    new AppProperties.Security("scentstation-unit-test-jwt-secret-key-32bytes!", 3600L),
                    null, null, null, null
            ),
            fixedClock
    );

    @Mock
    private UserRepository userRepository;
    @Mock
    private UserRoleRepository userRoleRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private BrandRepository brandRepository;
    @Mock
    private AuditWriter auditWriter;

    private AuthService authService;
    private UserService userService;
    private RoleService roleService;
    private BrandService brandService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository, userRoleRepository, roleRepository, brandRepository,
                passwordEncoder, jwtTokenService, auditWriter
        );
        userService = new UserService(
                userRepository, userRoleRepository, roleRepository, brandRepository,
                passwordEncoder, auditWriter, fixedClock
        );
        roleService = new RoleService(
                roleRepository, userRepository, userRoleRepository, auditWriter, fixedClock
        );
        brandService = new BrandService(brandRepository, auditWriter, fixedClock);
    }

    @Test
    void loginSuccessReturnsJwtAndWritesAudit() {
        User user = buildUser(1L, 10L, "admin@brand-a.local", "Admin@12345", "ACTIVE", 0);
        Brand brand = buildBrand(10L, "Brand A", "ACTIVE");
        Role role = buildRole(2L, Roles.BRAND_ADMIN);

        when(userRepository.findByEmailIgnoreCase("admin@brand-a.local")).thenReturn(Optional.of(user));
        when(brandRepository.findById(10L)).thenReturn(Optional.of(brand));
        when(userRoleRepository.findByIdUserId(1L))
                .thenReturn(List.of(new UserRole(new UserRoleId(1L, 2L), FIXED_NOW)));
        when(roleRepository.findAllById(anyIterable())).thenReturn(List.of(role));

        LoginResponse response = authService.login(new LoginRequest("admin@brand-a.local", "Admin@12345"));

        assertThat(response.tokenType()).isEqualTo("Bearer");
        assertThat(response.expiresIn()).isEqualTo(3600L);
        assertThat(response.user().email()).isEqualTo("admin@brand-a.local");
        assertThat(response.user().roles()).containsExactly(Roles.BRAND_ADMIN);

        Optional<AuthenticatedUser> parsed = jwtTokenService.parseToken(response.accessToken());
        assertThat(parsed).isPresent();
        assertThat(parsed.get().userId()).isEqualTo(1L);
        assertThat(parsed.get().brandId()).isEqualTo(10L);
        assertThat(parsed.get().tokenVersion()).isZero();

        ArgumentCaptor<AuditEntry> auditCaptor = ArgumentCaptor.forClass(AuditEntry.class);
        verify(auditWriter).write(auditCaptor.capture());
        assertThat(auditCaptor.getValue().action()).isEqualTo("LOGIN");
    }

    @Test
    void loginRejectsInvalidPassword() {
        User user = buildUser(1L, 10L, "admin@brand-a.local", "Admin@12345", "ACTIVE", 0);
        when(userRepository.findByEmailIgnoreCase("admin@brand-a.local")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.login(new LoginRequest("admin@brand-a.local", "WrongPassword")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(apiEx.getCode()).isEqualTo("INVALID_CREDENTIALS");
                });
    }

    @Test
    void loginRejectsLockedUser() {
        User lockedUser = buildUser(2L, 10L, "locked@brand-a.local", "Admin@12345", "LOCKED", 1);
        when(userRepository.findByEmailIgnoreCase("locked@brand-a.local")).thenReturn(Optional.of(lockedUser));

        assertThatThrownBy(() -> authService.login(new LoginRequest("locked@brand-a.local", "Admin@12345")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("ACCOUNT_LOCKED");
                });
    }

    @Test
    void logoutIncrementsTokenVersionToInvalidateOldJwts() {
        User user = buildUser(1L, 10L, "admin@brand-a.local", "Admin@12345", "ACTIVE", 2);
        AuthenticatedUser actor = new AuthenticatedUser(1L, 10L, "admin@brand-a.local", "Admin A", 2, Set.of(Roles.BRAND_ADMIN));

        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        authService.logout(actor);

        assertThat(user.getTokenVersion()).isEqualTo(3);
        verify(auditWriter).write(any(AuditEntry.class));
    }

    @Test
    void forbidsOperationsWhenActorLacksRequiredRole() {
        AuthenticatedUser viewer = new AuthenticatedUser(
                5L, 10L, "viewer@brand-a.local", "Viewer", 0, Set.of(Roles.VIEWER)
        );

        assertThatThrownBy(() -> userService.listUsers(viewer, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));

        assertThatThrownBy(() -> brandService.createBrand(viewer, new CreateBrandRequest("New Brand", null, null)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void enforcesStrictBrandAVsBrandBTenantIsolation() {
        AuthenticatedUser brandAAdmin = new AuthenticatedUser(
                10L, 100L, "admin@brand-a.local", "Brand A Admin", 0, Set.of(Roles.BRAND_ADMIN)
        );
        User brandBUser = buildUser(20L, 200L, "staff@brand-b.local", "Admin@12345", "ACTIVE", 0);

        when(userRepository.findById(20L)).thenReturn(Optional.of(brandBUser));

        // Brand A admin cannot read Brand B user
        assertThatThrownBy(() -> userService.getUser(brandAAdmin, 20L))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        // Brand A admin cannot list Brand B users
        assertThatThrownBy(() -> userService.listUsers(brandAAdmin, 200L))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        // Brand A admin cannot create a user in Brand B
        assertThatThrownBy(() -> userService.createUser(
                brandAAdmin,
                new CreateUserRequest(200L, "new@brand-b.local", "Secret@123", "Cross Tenant", List.of(Roles.VIEWER))
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        // Brand A admin cannot assign roles to Brand B user
        assertThatThrownBy(() -> roleService.assignRoles(
                brandAAdmin, 20L, new AssignRoleRequest(List.of(Roles.TECHNICIAN))
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        // Brand A admin cannot read Brand B details
        assertThatThrownBy(() -> brandService.getBrand(brandAAdmin, 200L))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });
    }

    private User buildUser(Long id, Long brandId, String email, String rawPassword, String status, int tokenVersion) {
        User user = new User();
        user.setUserId(id);
        user.setBrandId(brandId);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setFullName("Test User " + id);
        user.setStatus(status);
        user.setTokenVersion(tokenVersion);
        user.setCreatedAt(FIXED_NOW);
        return user;
    }

    private Brand buildBrand(Long id, String name, String status) {
        Brand brand = new Brand();
        brand.setBrandId(id);
        brand.setName(name);
        brand.setStatus(status);
        brand.setCreatedAt(FIXED_NOW);
        return brand;
    }

    private Role buildRole(Long id, String name) {
        Role role = new Role();
        role.setRoleId(id);
        role.setRoleName(name);
        role.setDescription(name);
        return role;
    }
}
