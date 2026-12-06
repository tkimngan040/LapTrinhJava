package vn.edu.uth.scentstation.domain.user;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
<<<<<<< HEAD
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
=======
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
>>>>>>> rewrite-main
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.config.AppProperties;
<<<<<<< HEAD
import vn.edu.uth.scentstation.domain.brand.dto.BrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.domain.brand.service.BrandService;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.dto.PasswordResetRequest;
import vn.edu.uth.scentstation.domain.user.dto.RoleResponse;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
=======
import vn.edu.uth.scentstation.domain.brand.dto.CreateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.domain.brand.service.BrandService;
import vn.edu.uth.scentstation.domain.user.dto.AssignRoleRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
>>>>>>> rewrite-main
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
<<<<<<< HEAD
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Unit tests for FR1 authentication, RBAC, role listing, audit hooks and tenant isolation. */
=======
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

>>>>>>> rewrite-main
@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-06T10:00:00Z");

    private final Clock fixedClock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
<<<<<<< HEAD
    private JwtTokenService jwtTokenService;
=======
    private final JwtTokenService jwtTokenService = new JwtTokenService(
            new AppProperties(
                    null,
                    new AppProperties.Security("scentstation-unit-test-jwt-secret-key-32bytes!", 3600L),
                    null, null, null, null
            ),
            fixedClock
    );
>>>>>>> rewrite-main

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
<<<<<<< HEAD
    @Mock
    private ObjectProvider<AuditWriter> auditWriterProvider;
=======
>>>>>>> rewrite-main

    private AuthService authService;
    private UserService userService;
    private RoleService roleService;
    private BrandService brandService;

    @BeforeEach
    void setUp() {
<<<<<<< HEAD
        AppProperties properties = new AppProperties(
                null,
                new AppProperties.Security("rewrite-main-unit-test-jwt-secret-key-32bytes!", 3600L),
                null,
                null,
                null,
                null
        );
        jwtTokenService = new JwtTokenService(properties, fixedClock);
        lenient().when(auditWriterProvider.getIfAvailable()).thenReturn(auditWriter);

        authService = new AuthService(
                userRepository,
                userRoleRepository,
                roleRepository,
                brandRepository,
                passwordEncoder,
                jwtTokenService,
                auditWriterProvider
        );
        userService = new UserService(
                userRepository,
                roleRepository,
                userRoleRepository,
                brandRepository,
                passwordEncoder,
                fixedClock,
                auditWriterProvider
        );
        roleService = new RoleService(roleRepository, userService);
        brandService = new BrandService(brandRepository, fixedClock, auditWriterProvider);
    }

    @Test
    void loginSuccessReturnsJwtAndUserSummary() {
        User admin = user(1L, null, "admin@scentstation.local", "Platform Super Admin", "Admin@12345", "ACTIVE", 2);
        Role psaRole = role(1L, Roles.PLATFORM_SUPER_ADMIN, "Platform Super Administrator");

        when(userRepository.findByEmail("admin@scentstation.local")).thenReturn(Optional.of(admin));
        when(userRoleRepository.findByIdUserId(1L)).thenReturn(List.of(userRole(1L, 1L)));
        when(roleRepository.findAllById(List.of(1L))).thenReturn(List.of(psaRole));

        LoginResponse response = authService.login(new LoginRequest("  ADMIN@scentstation.local ", null, "Admin@12345"));

        assertThat(response.token()).isNotBlank();
        assertThat(response.user().id()).isEqualTo(1L);
        assertThat(response.user().email()).isEqualTo("admin@scentstation.local");
        assertThat(response.user().brandId()).isNull();
        assertThat(response.user().status()).isEqualTo("ACTIVE");
        assertThat(response.user().tokenVersion()).isEqualTo(2);
        assertThat(response.user().roles()).containsExactly(Roles.PLATFORM_SUPER_ADMIN);

        Optional<AuthenticatedUser> parsed = jwtTokenService.parseToken(response.token());
        assertThat(parsed).isPresent();
        assertThat(parsed.get().userId()).isEqualTo(1L);
        assertThat(parsed.get().tokenVersion()).isEqualTo(2);
        assertThat(parsed.get().isPlatformAdmin()).isTrue();
        verify(auditWriter, atLeastOnce()).write(any(AuditEntry.class));
=======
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
>>>>>>> rewrite-main
    }

    @Test
    void loginRejectsInvalidPassword() {
<<<<<<< HEAD
        User admin = user(1L, null, "admin@scentstation.local", "Admin", "Correct@123", "ACTIVE", 0);
        when(userRepository.findByEmail("admin@scentstation.local")).thenReturn(Optional.of(admin));

        assertThatThrownBy(() -> authService.login(new LoginRequest("admin@scentstation.local", null, "Wrong@123")))
=======
        User user = buildUser(1L, 10L, "admin@brand-a.local", "Admin@12345", "ACTIVE", 0);
        when(userRepository.findByEmailIgnoreCase("admin@brand-a.local")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.login(new LoginRequest("admin@brand-a.local", "WrongPassword")))
>>>>>>> rewrite-main
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(apiEx.getCode()).isEqualTo("INVALID_CREDENTIALS");
                });
    }

    @Test
<<<<<<< HEAD
    void loginRejectsLockedUserOnlyAfterPasswordVerification() {
        User lockedUser = user(2L, 10L, "locked@brand-a.local", "Locked User", "Secret@123", "LOCKED", 1);
        when(userRepository.findByEmail("locked@brand-a.local")).thenReturn(Optional.of(lockedUser));

        assertThatThrownBy(() -> authService.login(new LoginRequest("locked@brand-a.local", null, "Wrong@123")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED));

        assertThatThrownBy(() -> authService.login(new LoginRequest("locked@brand-a.local", null, "Secret@123")))
=======
    void loginRejectsLockedUser() {
        User lockedUser = buildUser(2L, 10L, "locked@brand-a.local", "Admin@12345", "LOCKED", 1);
        when(userRepository.findByEmailIgnoreCase("locked@brand-a.local")).thenReturn(Optional.of(lockedUser));

        assertThatThrownBy(() -> authService.login(new LoginRequest("locked@brand-a.local", "Admin@12345")))
>>>>>>> rewrite-main
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("ACCOUNT_LOCKED");
                });
    }

    @Test
<<<<<<< HEAD
    void loginRejectsUserOfSuspendedBrand() {
        Brand suspended = brand(10L, "Maison Suspended", "SUSPENDED");
        User staff = user(3L, 10L, "staff@brand-a.local", "Staff", "Secret@123", "ACTIVE", 0);
        when(userRepository.findByEmail("staff@brand-a.local")).thenReturn(Optional.of(staff));
        when(brandRepository.findById(10L)).thenReturn(Optional.of(suspended));

        assertThatThrownBy(() -> authService.login(new LoginRequest("staff@brand-a.local", null, "Secret@123")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("BRAND_SUSPENDED");
                });
    }

    @Test
    void logoutIncrementsTokenVersionAndInvalidatesMeSession() {
        User user = user(1L, null, "admin@scentstation.local", "Admin", "Secret@123", "ACTIVE", 2);
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthenticatedUser principal = new AuthenticatedUser(
                1L, null, "admin@scentstation.local", "Admin", 2, Set.of(Roles.PLATFORM_SUPER_ADMIN)
        );
        authService.logout(principal);

        assertThat(user.getTokenVersion()).isEqualTo(3);

        assertThatThrownBy(() -> authService.getCurrentUser(principal))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(apiEx.getCode()).isEqualTo("TOKEN_REVOKED");
                });
    }

    @Test
    void forbidsOperationsWhenActorIsViewerOrLacksRequiredRole() {
        AuthenticatedUser viewer = new AuthenticatedUser(
                5L, 10L, "viewer@brand-a.local", "Viewer", 0, Set.of(Roles.VIEWER)
        );
        AuthenticatedUser brandAdmin = new AuthenticatedUser(
                6L, 10L, "ba@brand-a.local", "Brand Admin", 0, Set.of(Roles.BRAND_ADMIN)
        );
=======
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
>>>>>>> rewrite-main

        assertThatThrownBy(() -> userService.listUsers(viewer, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));

<<<<<<< HEAD
        assertThatThrownBy(() -> roleService.listRoles(viewer))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));

        assertThatThrownBy(() -> brandService.createBrand(brandAdmin, new BrandRequest("New Brand", null, null)))
=======
        assertThatThrownBy(() -> brandService.createBrand(viewer, new CreateBrandRequest("New Brand", null, null)))
>>>>>>> rewrite-main
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void enforcesStrictBrandAVsBrandBTenantIsolation() {
<<<<<<< HEAD
        Brand brandA = brand(10L, "Brand A", "ACTIVE");
        User userInBrandB = user(20L, 20L, "ops@brand-b.local", "Brand B Ops", "Secret@123", "ACTIVE", 0);
        AuthenticatedUser brandAdminA = new AuthenticatedUser(
                11L, 10L, "ba@brand-a.local", "Brand A Admin", 0, Set.of(Roles.BRAND_ADMIN)
        );

        when(brandRepository.findById(10L)).thenReturn(Optional.of(brandA));
        when(userRepository.findById(20L)).thenReturn(Optional.of(userInBrandB));

        // Own brand read succeeds.
        BrandResponse ownBrand = brandService.getBrand(brandAdminA, 10L);
        assertThat(ownBrand.id()).isEqualTo(10L);

        // Cross-brand lookup returns 404 (BR13) to prevent tenant enumeration.
        assertThatThrownBy(() -> brandService.getBrand(brandAdminA, 20L))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> brandService.updateBrand(brandAdminA, 20L, new BrandRequest("Hijack", null, null)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> userService.getUser(brandAdminA, 20L))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> userService.listUsers(brandAdminA, 20L))
=======
        AuthenticatedUser brandAAdmin = new AuthenticatedUser(
                10L, 100L, "admin@brand-a.local", "Brand A Admin", 0, Set.of(Roles.BRAND_ADMIN)
        );
        User brandBUser = buildUser(20L, 200L, "staff@brand-b.local", "Admin@12345", "ACTIVE", 0);

        when(userRepository.findById(20L)).thenReturn(Optional.of(brandBUser));

        // Brand A admin cannot read Brand B user
        assertThatThrownBy(() -> userService.getUser(brandAAdmin, 20L))
>>>>>>> rewrite-main
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

<<<<<<< HEAD
        Role omRole = role(3L, Roles.OPERATIONS_MANAGER, "Operations Manager");
        when(roleRepository.findByRoleName(Roles.OPERATIONS_MANAGER)).thenReturn(Optional.of(omRole));

        assertThatThrownBy(() -> userService.createUser(
                brandAdminA,
                new CreateUserRequest(20L, "new@brand-b.local", "New User", "Secret@123", List.of(Roles.OPERATIONS_MANAGER))
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void roleServiceHidesPlatformSuperAdminFromBrandAdmin() {
        Role psa = role(1L, Roles.PLATFORM_SUPER_ADMIN, "Platform Super Administrator");
        Role ba = role(2L, Roles.BRAND_ADMIN, "Brand Administrator");
        Role om = role(3L, Roles.OPERATIONS_MANAGER, "Operations Manager");
        when(roleRepository.findAll()).thenReturn(List.of(psa, ba, om));

        AuthenticatedUser psaActor = new AuthenticatedUser(
                1L, null, "psa@scentstation.local", "PSA", 0, Set.of(Roles.PLATFORM_SUPER_ADMIN)
        );
        AuthenticatedUser baActor = new AuthenticatedUser(
                2L, 10L, "ba@brand-a.local", "BA", 0, Set.of(Roles.BRAND_ADMIN)
        );

        assertThat(roleService.listRoles(psaActor)).extracting(RoleResponse::roleName)
                .containsExactly(Roles.PLATFORM_SUPER_ADMIN, Roles.BRAND_ADMIN, Roles.OPERATIONS_MANAGER);
        assertThat(roleService.listRoles(baActor)).extracting(RoleResponse::roleName)
                .containsExactly(Roles.BRAND_ADMIN, Roles.OPERATIONS_MANAGER);
    }

    @Test
    void selfPasswordChangeRequiresValidCurrentPasswordAndRevokesSessions() {
        User staff = user(7L, 10L, "ops@brand-a.local", "Ops", "OldPass@123", "ACTIVE", 1);
        when(userRepository.findById(7L)).thenReturn(Optional.of(staff));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRoleRepository.findByIdUserId(7L)).thenReturn(List.of());

        AuthenticatedUser self = new AuthenticatedUser(
                7L, 10L, "ops@brand-a.local", "Ops", 1, Set.of(Roles.OPERATIONS_MANAGER)
        );

        assertThatThrownBy(() -> userService.changePassword(self, 7L, new PasswordResetRequest(null, "NewPass@123", null)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("CURRENT_PASSWORD_REQUIRED"));

        assertThatThrownBy(() -> userService.changePassword(self, 7L, new PasswordResetRequest("Wrong@123", "NewPass@123", null)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_CURRENT_PASSWORD"));

        UserResponse updated = userService.changePassword(self, 7L, new PasswordResetRequest("OldPass@123", null, "NewPass@123"));
        assertThat(updated.tokenVersion()).isEqualTo(2);
        assertThat(passwordEncoder.matches("NewPass@123", staff.getPasswordHash())).isTrue();
    }

    @Test
    void replaceRolesRevokesTokensAndPreventsBrandAdminPrivilegeEscalation() {
        User staff = user(8L, 10L, "staff@brand-a.local", "Staff", "Secret@123", "ACTIVE", 1);
        Role psaRole = role(1L, Roles.PLATFORM_SUPER_ADMIN, "Platform Super Administrator");
        Role teRole = role(4L, Roles.TECHNICIAN, "Technician");

        when(userRepository.findById(8L)).thenReturn(Optional.of(staff));
        when(userRoleRepository.findByIdUserId(8L)).thenReturn(List.of());
        when(roleRepository.findByRoleName(Roles.TECHNICIAN)).thenReturn(Optional.of(teRole));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthenticatedUser baActor = new AuthenticatedUser(
                2L, 10L, "ba@brand-a.local", "BA", 0, Set.of(Roles.BRAND_ADMIN)
        );

        // Brand Admin cannot escalate to PLATFORM_SUPER_ADMIN.
        assertThatThrownBy(() -> roleService.assignRoles(baActor, 8L, new RolesRequest(List.of(Roles.PLATFORM_SUPER_ADMIN))))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));

        // Valid role reassignment increments tokenVersion (FR1.8).
        UserResponse updated = roleService.assignRoles(baActor, 8L, new RolesRequest(List.of(Roles.TECHNICIAN)));
        assertThat(updated.roles()).containsExactly(Roles.TECHNICIAN);
        assertThat(updated.tokenVersion()).isEqualTo(2);
        assertThat(psaRole.getRoleName()).isEqualTo(Roles.PLATFORM_SUPER_ADMIN);
        verify(userRoleRepository).deleteByIdUserId(8L);
    }

    private Brand brand(Long id, String name, String status) {
=======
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
>>>>>>> rewrite-main
        Brand brand = new Brand();
        brand.setBrandId(id);
        brand.setName(name);
        brand.setStatus(status);
        brand.setCreatedAt(FIXED_NOW);
        return brand;
    }

<<<<<<< HEAD
    private Role role(Long id, String name, String description) {
        Role role = new Role();
        role.setRoleId(id);
        role.setRoleName(name);
        role.setDescription(description);
        return role;
    }

    private User user(Long id, Long brandId, String email, String fullName, String rawPassword, String status, int tokenVersion) {
        User user = new User();
        user.setUserId(id);
        user.setBrandId(brandId);
        user.setEmail(email);
        user.setFullName(fullName);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setStatus(status);
        user.setTokenVersion(tokenVersion);
        user.setCreatedAt(FIXED_NOW);
        return user;
    }

    private UserRole userRole(Long userId, Long roleId) {
        return new UserRole(new UserRoleId(userId, roleId), FIXED_NOW);
    }
=======
    private Role buildRole(Long id, String name) {
        Role role = new Role();
        role.setRoleId(id);
        role.setRoleName(name);
        role.setDescription(name);
        return role;
    }
>>>>>>> rewrite-main
}
