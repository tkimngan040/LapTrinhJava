package vn.edu.uth.scentstation.domain.user.service;

<<<<<<< HEAD
import org.springframework.beans.factory.ObjectProvider;
=======
>>>>>>> rewrite-main
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
<<<<<<< HEAD
import vn.edu.uth.scentstation.domain.user.dto.CreateBrandAdminRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.PasswordResetRequest;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
=======
import vn.edu.uth.scentstation.domain.user.dto.ChangePasswordRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
>>>>>>> rewrite-main
import vn.edu.uth.scentstation.domain.user.dto.UpdateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.entity.Role;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.entity.UserRole;
import vn.edu.uth.scentstation.domain.user.entity.UserRoleId;
import vn.edu.uth.scentstation.domain.user.repository.RoleRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRoleRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;

<<<<<<< HEAD
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
=======
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
>>>>>>> rewrite-main
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
public class UserService {

<<<<<<< HEAD
    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_LOCKED = "LOCKED";
    public static final String STATUS_DISABLED = "DISABLED";

    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final int MAX_BCRYPT_BYTES = 72;

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserRoleRepository userRoleRepository;
    private final BrandRepository brandRepository;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final ObjectProvider<AuditWriter> auditWriterProvider;

    public UserService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            UserRoleRepository userRoleRepository,
            BrandRepository brandRepository,
            PasswordEncoder passwordEncoder,
            Clock clock,
            ObjectProvider<AuditWriter> auditWriterProvider
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.userRoleRepository = userRoleRepository;
        this.brandRepository = brandRepository;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.auditWriterProvider = auditWriterProvider;
=======
    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_LOCKED = "LOCKED";
    private static final String STATUS_DISABLED = "DISABLED";

    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RoleRepository roleRepository;
    private final BrandRepository brandRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public UserService(
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            RoleRepository roleRepository,
            BrandRepository brandRepository,
            PasswordEncoder passwordEncoder,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.brandRepository = brandRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditWriter = auditWriter;
        this.clock = clock;
>>>>>>> rewrite-main
    }

    @Transactional(readOnly = true)
    public List<UserResponse> listUsers(AuthenticatedUser actor, Long brandIdFilter) {
<<<<<<< HEAD
        requireUserAdmin(actor);
=======
        requireUserManagementRole(actor);
>>>>>>> rewrite-main

        List<User> users;
        if (actor.isPlatformAdmin()) {
            users = brandIdFilter != null
<<<<<<< HEAD
                    ? userRepository.findByBrandId(brandIdFilter)
                    : userRepository.findAll();
        } else {
            Long actorBrandId = requireActorBrandId(actor);
            if (brandIdFilter != null && !actorBrandId.equals(brandIdFilter)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot query users belonging to another brand");
            }
            users = userRepository.findByBrandId(actorBrandId);
        }

        return users.stream()
                .sorted(Comparator.comparing(User::getUserId, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(user -> UserResponse.from(user, loadRoleNames(user.getUserId())))
                .toList();
=======
                    ? userRepository.findByBrandIdOrderByUserIdAsc(brandIdFilter)
                    : userRepository.findAllByOrderByUserIdAsc();
        } else {
            Long actorBrandId = requireActorBrandId(actor);
            if (brandIdFilter != null && !brandIdFilter.equals(actorBrandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot list users from another brand");
            }
            users = userRepository.findByBrandIdOrderByUserIdAsc(actorBrandId);
        }

        return mapUsersWithRoles(users);
>>>>>>> rewrite-main
    }

    @Transactional(readOnly = true)
    public UserResponse getUser(AuthenticatedUser actor, Long userId) {
<<<<<<< HEAD
        requireUserAdmin(actor);
        User user = loadScopedUser(actor, userId);
=======
        requireUserManagementRole(actor);
        User user = loadUserWithTenantCheck(actor, userId);
>>>>>>> rewrite-main
        return UserResponse.from(user, loadRoleNames(user.getUserId()));
    }

    @Transactional
<<<<<<< HEAD
    public UserResponse createBrandAdmin(AuthenticatedUser actor, CreateBrandAdminRequest request) {
        if (!actor.isPlatformAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only Platform Super Administrator can create a Brand Admin");
        }
        if (!brandRepository.existsById(request.brandId())) {
            throw ApiException.notFound("BRAND_NOT_FOUND", "Brand not found");
        }

        String normalizedEmail = normalizeEmail(request.email());
        ensureEmailAvailable(normalizedEmail, null);
        validatePassword(request.password());

        Role brandAdminRole = roleRepository.findByRoleName(Roles.BRAND_ADMIN)
                .orElseThrow(() -> ApiException.badRequest("INVALID_ROLE", "Role BRAND_ADMIN is not configured"));

        Instant now = Instant.now(clock);
        User user = new User();
        user.setBrandId(request.brandId());
        user.setEmail(normalizedEmail);
        user.setFullName(request.fullName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(STATUS_ACTIVE);
        user.setTokenVersion(0);
        user.setCreatedAt(now);

        User saved = userRepository.save(user);
        userRoleRepository.save(new UserRole(new UserRoleId(saved.getUserId(), brandAdminRole.getRoleId()), now));

        List<String> roles = List.of(brandAdminRole.getRoleName());
        writeAudit(actor, saved.getBrandId(), "USER_CREATE_BRAND_ADMIN", saved.getUserId(), null, snapshot(saved, roles));
        return UserResponse.from(saved, roles);
    }

    @Transactional
    public UserResponse createUser(AuthenticatedUser actor, CreateUserRequest request) {
        requireUserAdmin(actor);

        Set<String> normalizedRoles = normalizeRoleNames(request.roles());
        List<Role> resolvedRoles = resolveRoles(normalizedRoles);
        boolean assignsPlatformRole = normalizedRoles.contains(Roles.PLATFORM_SUPER_ADMIN);
=======
    public UserResponse createUser(AuthenticatedUser actor, CreateUserRequest request) {
        requireUserManagementRole(actor);
>>>>>>> rewrite-main

        Long targetBrandId;
        if (actor.isPlatformAdmin()) {
            targetBrandId = request.brandId();
<<<<<<< HEAD
            if (assignsPlatformRole && targetBrandId != null) {
                throw ApiException.badRequest("INVALID_TENANT_SCOPE", "Platform Super Administrator must not be bound to a brand");
            }
            if (!assignsPlatformRole && targetBrandId == null) {
                throw ApiException.badRequest("BRAND_REQUIRED", "Brand-scoped user must be assigned to a brand");
            }
            if (targetBrandId != null && !brandRepository.existsById(targetBrandId)) {
                throw ApiException.notFound("BRAND_NOT_FOUND", "Brand not found");
            }
        } else {
            Long actorBrandId = requireActorBrandId(actor);
            if (assignsPlatformRole) {
                throw ApiException.forbidden("FORBIDDEN", "Brand Admin cannot assign PLATFORM_SUPER_ADMIN role");
            }
            if (request.brandId() != null && !actorBrandId.equals(request.brandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot create user in another brand");
=======
        } else {
            Long actorBrandId = requireActorBrandId(actor);
            if (request.brandId() != null && !request.brandId().equals(actorBrandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot create user for another brand");
>>>>>>> rewrite-main
            }
            targetBrandId = actorBrandId;
        }

<<<<<<< HEAD
        String normalizedEmail = normalizeEmail(request.email());
        ensureEmailAvailable(normalizedEmail, null);
        validatePassword(request.password());

        Instant now = Instant.now(clock);
        User user = new User();
        user.setBrandId(targetBrandId);
        user.setEmail(normalizedEmail);
        user.setFullName(request.fullName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
=======
        List<String> requestedRoles = normalizeRequestedRoles(request.roles());
        if (!actor.isPlatformAdmin() && requestedRoles.contains(Roles.PLATFORM_SUPER_ADMIN)) {
            throw ApiException.forbidden("ROLE_FORBIDDEN", "Only Platform Super Admin can assign PLATFORM_SUPER_ADMIN");
        }

        boolean isPlatformUser = requestedRoles.contains(Roles.PLATFORM_SUPER_ADMIN);
        if (targetBrandId == null && !isPlatformUser) {
            throw ApiException.badRequest("BRAND_REQUIRED", "brandId is required for non-platform users");
        }
        if (targetBrandId != null && !brandRepository.existsById(targetBrandId)) {
            throw ApiException.notFound("BRAND_NOT_FOUND", "Brand not found");
        }

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw ApiException.conflict("EMAIL_EXISTS", "A user with this email already exists");
        }

        List<Role> roles = resolveRoles(requestedRoles);
        Instant now = Instant.now(clock);

        User user = new User();
        user.setBrandId(targetBrandId);
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(request.fullName().trim());
>>>>>>> rewrite-main
        user.setStatus(STATUS_ACTIVE);
        user.setTokenVersion(0);
        user.setCreatedAt(now);

        User saved = userRepository.save(user);
<<<<<<< HEAD
        List<UserRole> assignments = new ArrayList<>();
        for (Role role : resolvedRoles) {
            assignments.add(new UserRole(new UserRoleId(saved.getUserId(), role.getRoleId()), now));
        }
        userRoleRepository.saveAll(assignments);

        List<String> roleNames = resolvedRoles.stream().map(Role::getRoleName).toList();
        writeAudit(actor, saved.getBrandId(), "USER_CREATE", saved.getUserId(), null, snapshot(saved, roleNames));
        return UserResponse.from(saved, roleNames);
=======

        List<UserRole> assignments = roles.stream()
                .map(role -> new UserRole(new UserRoleId(saved.getUserId(), role.getRoleId()), now))
                .toList();
        userRoleRepository.saveAll(assignments);

        List<String> assignedRoleNames = roles.stream().map(Role::getRoleName).sorted().toList();

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("email", saved.getEmail());
        after.put("fullName", saved.getFullName());
        after.put("brandId", saved.getBrandId());
        after.put("status", saved.getStatus());
        after.put("roles", assignedRoleNames);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "CREATE_USER",
                "USER",
                saved.getUserId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                after,
                "Created user account"
        ));

        return UserResponse.from(saved, assignedRoleNames);
    }

    @Transactional
    public UserResponse createBrandAdmin(AuthenticatedUser actor, CreateUserRequest request) {
        if (!actor.isPlatformAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only Platform Super Admin can create a Brand Admin");
        }
        if (request.brandId() == null) {
            throw ApiException.badRequest("BRAND_REQUIRED", "brandId is required for Brand Admin");
        }
        CreateUserRequest brandAdminRequest = new CreateUserRequest(
                request.brandId(),
                request.email(),
                request.password(),
                request.fullName(),
                List.of(Roles.BRAND_ADMIN)
        );
        return createUser(actor, brandAdminRequest);
>>>>>>> rewrite-main
    }

    @Transactional
    public UserResponse updateUser(AuthenticatedUser actor, Long userId, UpdateUserRequest request) {
<<<<<<< HEAD
        requireUserAdmin(actor);
        User user = loadScopedUser(actor, userId);
        List<String> currentRoles = loadRoleNames(userId);
        if (!actor.isPlatformAdmin() && currentRoles.contains(Roles.PLATFORM_SUPER_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Brand Admin cannot modify a Platform Super Administrator");
        }

        Map<String, Object> before = snapshot(user, currentRoles);
        String normalizedEmail = normalizeEmail(request.email());
        ensureEmailAvailable(normalizedEmail, userId);

        user.setEmail(normalizedEmail);
        user.setFullName(request.fullName().trim());
        User saved = userRepository.save(user);

        writeAudit(actor, saved.getBrandId(), "USER_UPDATE", saved.getUserId(), before, snapshot(saved, currentRoles));
        return UserResponse.from(saved, currentRoles);
=======
        requireUserManagementRole(actor);
        User user = loadUserWithTenantCheck(actor, userId);

        Map<String, Object> before = new LinkedHashMap<>();
        before.put("fullName", user.getFullName());
        before.put("email", user.getEmail());

        user.setFullName(request.fullName().trim());
        if (request.email() != null && !request.email().isBlank()) {
            String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
            if (!normalizedEmail.equalsIgnoreCase(user.getEmail())) {
                if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
                    throw ApiException.conflict("EMAIL_EXISTS", "A user with this email already exists");
                }
                user.setEmail(normalizedEmail);
            }
        }

        User saved = userRepository.save(user);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("fullName", saved.getFullName());
        after.put("email", saved.getEmail());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "UPDATE_USER",
                "USER",
                saved.getUserId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                after,
                "Updated user profile"
        ));

        return UserResponse.from(saved, loadRoleNames(saved.getUserId()));
>>>>>>> rewrite-main
    }

    @Transactional
    public UserResponse lockUser(AuthenticatedUser actor, Long userId) {
<<<<<<< HEAD
        requireUserAdmin(actor);
        preventSelfStatusChange(actor, userId);
        return changeStatus(actor, userId, STATUS_LOCKED, true, "USER_LOCK");
=======
        requireUserManagementRole(actor);
        if (Objects.equals(actor.userId(), userId)) {
            throw ApiException.badRequest("SELF_ACTION_FORBIDDEN", "Cannot lock your own account");
        }
        return transitionStatus(actor, userId, STATUS_LOCKED, true, "LOCK_USER", "Locked user account");
>>>>>>> rewrite-main
    }

    @Transactional
    public UserResponse unlockUser(AuthenticatedUser actor, Long userId) {
<<<<<<< HEAD
        requireUserAdmin(actor);
        return changeStatus(actor, userId, STATUS_ACTIVE, false, "USER_UNLOCK");
=======
        requireUserManagementRole(actor);
        return transitionStatus(actor, userId, STATUS_ACTIVE, false, "UNLOCK_USER", "Unlocked user account");
>>>>>>> rewrite-main
    }

    @Transactional
    public UserResponse activateUser(AuthenticatedUser actor, Long userId) {
<<<<<<< HEAD
        requireUserAdmin(actor);
        return changeStatus(actor, userId, STATUS_ACTIVE, false, "USER_ACTIVATE");
=======
        requireUserManagementRole(actor);
        return transitionStatus(actor, userId, STATUS_ACTIVE, false, "ACTIVATE_USER", "Activated user account");
>>>>>>> rewrite-main
    }

    @Transactional
    public UserResponse deactivateUser(AuthenticatedUser actor, Long userId) {
<<<<<<< HEAD
        requireUserAdmin(actor);
        preventSelfStatusChange(actor, userId);
        return changeStatus(actor, userId, STATUS_DISABLED, true, "USER_DEACTIVATE");
    }

    @Transactional
    public UserResponse changePassword(AuthenticatedUser actor, Long userId, PasswordResetRequest request) {
        String newPassword = request != null ? request.resolvedNewPassword() : null;
        validatePassword(newPassword);

        boolean selfChange = actor.userId().equals(userId);
        User user;
        if (selfChange) {
            user = userRepository.findById(userId)
                    .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found"));
            if (request.currentPassword() == null || request.currentPassword().isBlank()) {
                throw ApiException.badRequest("CURRENT_PASSWORD_REQUIRED", "Current password is required");
            }
            if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
                throw ApiException.badRequest("INVALID_CURRENT_PASSWORD", "Current password is incorrect");
            }
        } else {
            requireUserAdmin(actor);
            user = loadScopedUser(actor, userId);
            List<String> targetRoles = loadRoleNames(userId);
            if (!actor.isPlatformAdmin() && targetRoles.contains(Roles.PLATFORM_SUPER_ADMIN)) {
                throw ApiException.forbidden("FORBIDDEN", "Brand Admin cannot reset a Platform Super Administrator password");
            }
        }

        int nextVersion = (user.getTokenVersion() != null ? user.getTokenVersion() : 0) + 1;
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setTokenVersion(nextVersion);
        User saved = userRepository.save(user);

        List<String> roles = loadRoleNames(saved.getUserId());
        writeAudit(
                actor,
                saved.getBrandId(),
                selfChange ? "USER_PASSWORD_SELF_CHANGE" : "USER_PASSWORD_RESET",
                saved.getUserId(),
                null,
                Map.of("tokenVersion", nextVersion)
        );
        return UserResponse.from(saved, roles);
    }

    @Transactional
    public UserResponse replaceRoles(AuthenticatedUser actor, Long userId, RolesRequest request) {
        requireUserAdmin(actor);
        User user = loadScopedUser(actor, userId);

        List<String> currentRoles = loadRoleNames(userId);
        Set<String> normalizedRoles = normalizeRoleNames(request.roles());
        boolean assignsPlatformRole = normalizedRoles.contains(Roles.PLATFORM_SUPER_ADMIN);

        if (!actor.isPlatformAdmin()) {
            if (assignsPlatformRole || currentRoles.contains(Roles.PLATFORM_SUPER_ADMIN)) {
                throw ApiException.forbidden("FORBIDDEN", "Brand Admin cannot assign or modify PLATFORM_SUPER_ADMIN");
            }
        }
        if (assignsPlatformRole && user.getBrandId() != null) {
            throw ApiException.badRequest("INVALID_TENANT_SCOPE", "Brand-scoped user cannot hold PLATFORM_SUPER_ADMIN");
        }
        if (!assignsPlatformRole && user.getBrandId() == null) {
            throw ApiException.badRequest("INVALID_TENANT_SCOPE", "Platform user must hold PLATFORM_SUPER_ADMIN");
        }

        List<Role> resolvedRoles = resolveRoles(normalizedRoles);
        Map<String, Object> before = snapshot(user, currentRoles);

        userRoleRepository.deleteByIdUserId(userId);
        Instant now = Instant.now(clock);
        List<UserRole> assignments = new ArrayList<>();
        for (Role role : resolvedRoles) {
            assignments.add(new UserRole(new UserRoleId(userId, role.getRoleId()), now));
        }
        userRoleRepository.saveAll(assignments);

        int nextVersion = (user.getTokenVersion() != null ? user.getTokenVersion() : 0) + 1;
        user.setTokenVersion(nextVersion);
        User saved = userRepository.save(user);

        List<String> nextRoleNames = resolvedRoles.stream().map(Role::getRoleName).toList();
        writeAudit(actor, saved.getBrandId(), "USER_ROLES_UPDATE", saved.getUserId(), before, snapshot(saved, nextRoleNames));
        return UserResponse.from(saved, nextRoleNames);
    }

    private UserResponse changeStatus(
=======
        requireUserManagementRole(actor);
        if (Objects.equals(actor.userId(), userId)) {
            throw ApiException.badRequest("SELF_ACTION_FORBIDDEN", "Cannot deactivate your own account");
        }
        return transitionStatus(actor, userId, STATUS_DISABLED, true, "DEACTIVATE_USER", "Deactivated user account");
    }

    @Transactional
    public void changePassword(AuthenticatedUser actor, Long userId, ChangePasswordRequest request) {
        boolean isSelf = Objects.equals(actor.userId(), userId);
        User user;
        if (isSelf) {
            user = userRepository.findById(userId)
                    .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found"));
            if (request.currentPassword() == null || request.currentPassword().isBlank()
                    || !passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
                throw ApiException.badRequest("INVALID_PASSWORD", "Current password is incorrect");
            }
        } else {
            requireUserManagementRole(actor);
            user = loadUserWithTenantCheck(actor, userId);
        }

        int prevVersion = user.getTokenVersion() != null ? user.getTokenVersion() : 0;
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setTokenVersion(prevVersion + 1);
        userRepository.save(user);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                user.getBrandId(),
                "CHANGE_PASSWORD",
                "USER",
                user.getUserId(),
                null,
                "API",
                AuditEntry.SEVERITY_WARNING,
                Map.of("tokenVersion", prevVersion),
                Map.of("tokenVersion", prevVersion + 1),
                isSelf ? "User changed own password" : "Administrator reset user password"
        ));
    }

    private UserResponse transitionStatus(
>>>>>>> rewrite-main
            AuthenticatedUser actor,
            Long userId,
            String targetStatus,
            boolean revokeTokens,
<<<<<<< HEAD
            String action
    ) {
        User user = loadScopedUser(actor, userId);
        List<String> roles = loadRoleNames(userId);
        if (!actor.isPlatformAdmin() && roles.contains(Roles.PLATFORM_SUPER_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Brand Admin cannot modify a Platform Super Administrator");
        }

        Map<String, Object> before = snapshot(user, roles);
        user.setStatus(targetStatus);
        if (revokeTokens) {
            int nextVersion = (user.getTokenVersion() != null ? user.getTokenVersion() : 0) + 1;
            user.setTokenVersion(nextVersion);
        }
        User saved = userRepository.save(user);

        writeAudit(actor, saved.getBrandId(), action, saved.getUserId(), before, snapshot(saved, roles));
        return UserResponse.from(saved, roles);
    }

    private User loadScopedUser(AuthenticatedUser actor, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found"));
        if (!actor.isPlatformAdmin()) {
            Long actorBrandId = requireActorBrandId(actor);
            if (!actorBrandId.equals(user.getBrandId())) {
                // Return 404 on cross-tenant lookups to prevent tenant enumeration (BR13).
                throw ApiException.notFound("USER_NOT_FOUND", "User not found");
            }
        }
        return user;
    }

    private void requireUserAdmin(AuthenticatedUser actor) {
=======
            String action,
            String reason
    ) {
        User user = loadUserWithTenantCheck(actor, userId);
        String previousStatus = user.getStatus();
        int previousVersion = user.getTokenVersion() != null ? user.getTokenVersion() : 0;

        user.setStatus(targetStatus);
        if (revokeTokens) {
            user.setTokenVersion(previousVersion + 1);
        }
        User saved = userRepository.save(user);

        Map<String, Object> before = new LinkedHashMap<>();
        before.put("status", previousStatus);
        before.put("tokenVersion", previousVersion);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("status", saved.getStatus());
        after.put("tokenVersion", saved.getTokenVersion());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                action,
                "USER",
                saved.getUserId(),
                null,
                "API",
                revokeTokens ? AuditEntry.SEVERITY_WARNING : AuditEntry.SEVERITY_INFO,
                before,
                after,
                reason
        ));

        return UserResponse.from(saved, loadRoleNames(saved.getUserId()));
    }

    private void requireUserManagementRole(AuthenticatedUser actor) {
>>>>>>> rewrite-main
        if (!actor.isPlatformAdmin() && !actor.hasRole(Roles.BRAND_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Insufficient role to manage users");
        }
    }

    private Long requireActorBrandId(AuthenticatedUser actor) {
        if (actor.brandId() == null) {
<<<<<<< HEAD
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Brand-scoped administrator has no assigned brand");
=======
            throw ApiException.forbidden("TENANT_CONTEXT_MISSING", "Brand context is required");
>>>>>>> rewrite-main
        }
        return actor.brandId();
    }

<<<<<<< HEAD
    private void preventSelfStatusChange(AuthenticatedUser actor, Long userId) {
        if (actor.userId().equals(userId)) {
            throw ApiException.badRequest("CANNOT_MODIFY_SELF", "Administrators cannot lock or disable their own account");
        }
    }

    private String normalizeEmail(String raw) {
        if (raw == null || raw.isBlank()) {
            throw ApiException.badRequest("INVALID_EMAIL", "Email is required");
        }
        return raw.trim().toLowerCase(Locale.ROOT);
    }

    private void ensureEmailAvailable(String normalizedEmail, Long currentUserId) {
        userRepository.findByEmail(normalizedEmail)
                .filter(existing -> currentUserId == null || !existing.getUserId().equals(currentUserId))
                .ifPresent(existing -> {
                    throw ApiException.conflict("EMAIL_EXISTS", "Email is already registered");
                });
    }

    private void validatePassword(String password) {
        if (password == null || password.isBlank()) {
            throw ApiException.badRequest("INVALID_PASSWORD", "Password is required");
        }
        if (password.length() < MIN_PASSWORD_LENGTH) {
            throw ApiException.badRequest("INVALID_PASSWORD", "Password must be at least 8 characters");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BCRYPT_BYTES) {
            throw ApiException.badRequest("INVALID_PASSWORD", "Password exceeds maximum BCrypt byte length (72 bytes)");
        }
    }

    private Set<String> normalizeRoleNames(List<String> roles) {
        if (roles == null || roles.isEmpty()) {
            throw ApiException.badRequest("INVALID_ROLE", "At least one role is required");
        }
        Set<String> normalized = new LinkedHashSet<>();
        for (String role : roles) {
            if (role == null || role.isBlank()) {
                throw ApiException.badRequest("INVALID_ROLE", "Role name must not be blank");
            }
            normalized.add(role.trim().toUpperCase(Locale.ROOT));
        }
        return normalized;
    }

    private List<Role> resolveRoles(Set<String> roleNames) {
        List<Role> resolved = new ArrayList<>();
        for (String roleName : roleNames) {
            Role role = roleRepository.findByRoleName(roleName)
                    .orElseThrow(() -> ApiException.badRequest("INVALID_ROLE", "Unknown role: " + roleName));
            resolved.add(role);
        }
        resolved.sort(Comparator.comparing(Role::getRoleId, Comparator.nullsLast(Comparator.naturalOrder())));
        return resolved;
    }

    private List<String> loadRoleNames(Long userId) {
        List<Long> roleIds = userRoleRepository.findByIdUserId(userId).stream()
                .map(UserRole::getId)
                .filter(Objects::nonNull)
                .map(UserRoleId::getRoleId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (roleIds.isEmpty()) {
            return List.of();
        }
        return roleRepository.findAllById(roleIds).stream()
                .sorted(Comparator.comparing(Role::getRoleId, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(Role::getRoleName)
                .toList();
    }

    private Map<String, Object> snapshot(User user, List<String> roles) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", user.getUserId());
        map.put("brandId", user.getBrandId());
        map.put("email", user.getEmail());
        map.put("fullName", user.getFullName());
        map.put("status", user.getStatus());
        map.put("tokenVersion", user.getTokenVersion());
        map.put("roles", roles);
        return map;
    }

    private void writeAudit(
            AuthenticatedUser actor,
            Long brandId,
            String action,
            Long targetId,
            Map<String, Object> before,
            Map<String, Object> after
    ) {
        AuditWriter writer = auditWriterProvider != null ? auditWriterProvider.getIfAvailable() : null;
        if (writer != null) {
            writer.write(new AuditEntry(
                    actor.userId(),
                    actor.email(),
                    brandId,
                    action,
                    "USER",
                    targetId,
                    null,
                    "API",
                    AuditEntry.SEVERITY_INFO,
                    before,
                    after,
                    null
            ));
        }
=======
    private User loadUserWithTenantCheck(AuthenticatedUser actor, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found"));
        if (!actor.isPlatformAdmin()) {
            Long actorBrandId = requireActorBrandId(actor);
            if (!actorBrandId.equals(user.getBrandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Access to user outside your brand is forbidden");
            }
        }
        return user;
    }

    private List<String> normalizeRequestedRoles(List<String> roles) {
        if (roles == null || roles.isEmpty()) {
            return List.of(Roles.VIEWER);
        }
        Set<String> normalized = new LinkedHashSet<>();
        for (String role : roles) {
            if (role != null && !role.isBlank()) {
                normalized.add(role.trim().toUpperCase(Locale.ROOT));
            }
        }
        if (normalized.isEmpty()) {
            return List.of(Roles.VIEWER);
        }
        return List.copyOf(normalized);
    }

    private List<Role> resolveRoles(List<String> roleNames) {
        List<Role> roles = roleRepository.findByRoleNameIn(roleNames);
        if (roles.size() != roleNames.size()) {
            throw ApiException.badRequest("INVALID_ROLE", "One or more specified roles do not exist");
        }
        return roles;
    }

    private List<String> loadRoleNames(Long userId) {
        List<UserRole> userRoles = userRoleRepository.findByIdUserId(userId);
        if (userRoles.isEmpty()) {
            return List.of();
        }
        Set<Long> roleIds = new LinkedHashSet<>();
        for (UserRole ur : userRoles) {
            roleIds.add(ur.getId().getRoleId());
        }
        return roleRepository.findAllById(roleIds).stream()
                .map(Role::getRoleName)
                .sorted()
                .toList();
    }

    private List<UserResponse> mapUsersWithRoles(List<User> users) {
        if (users.isEmpty()) {
            return List.of();
        }
        List<Long> userIds = users.stream().map(User::getUserId).toList();
        List<UserRole> allUserRoles = userRoleRepository.findByIdUserIdIn(userIds);
        Map<Long, String> roleNameById = new HashMap<>();
        for (Role role : roleRepository.findAll()) {
            roleNameById.put(role.getRoleId(), role.getRoleName());
        }
        Map<Long, List<String>> rolesByUserId = new HashMap<>();
        for (UserRole ur : allUserRoles) {
            String roleName = roleNameById.get(ur.getId().getRoleId());
            if (roleName != null) {
                rolesByUserId.computeIfAbsent(ur.getId().getUserId(), k -> new ArrayList<>()).add(roleName);
            }
        }
        return users.stream()
                .map(u -> {
                    List<String> roleNames = rolesByUserId.getOrDefault(u.getUserId(), List.of())
                            .stream()
                            .sorted()
                            .toList();
                    return UserResponse.from(u, roleNames);
                })
                .toList();
>>>>>>> rewrite-main
    }
}
