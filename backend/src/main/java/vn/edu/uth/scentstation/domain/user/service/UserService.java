package vn.edu.uth.scentstation.domain.user.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.domain.user.dto.CreateBrandAdminRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.PasswordResetRequest;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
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

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
public class UserService {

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
    }

    @Transactional(readOnly = true)
    public List<UserResponse> listUsers(AuthenticatedUser actor, Long brandIdFilter) {
        requireUserAdmin(actor);

        List<User> users;
        if (actor.isPlatformAdmin()) {
            users = brandIdFilter != null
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
    }

    @Transactional(readOnly = true)
    public UserResponse getUser(AuthenticatedUser actor, Long userId) {
        requireUserAdmin(actor);
        User user = loadScopedUser(actor, userId);
        return UserResponse.from(user, loadRoleNames(user.getUserId()));
    }

    @Transactional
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

        Long targetBrandId;
        if (actor.isPlatformAdmin()) {
            targetBrandId = request.brandId();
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
            }
            targetBrandId = actorBrandId;
        }

        String normalizedEmail = normalizeEmail(request.email());
        ensureEmailAvailable(normalizedEmail, null);
        validatePassword(request.password());

        Instant now = Instant.now(clock);
        User user = new User();
        user.setBrandId(targetBrandId);
        user.setEmail(normalizedEmail);
        user.setFullName(request.fullName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(STATUS_ACTIVE);
        user.setTokenVersion(0);
        user.setCreatedAt(now);

        User saved = userRepository.save(user);
        List<UserRole> assignments = new ArrayList<>();
        for (Role role : resolvedRoles) {
            assignments.add(new UserRole(new UserRoleId(saved.getUserId(), role.getRoleId()), now));
        }
        userRoleRepository.saveAll(assignments);

        List<String> roleNames = resolvedRoles.stream().map(Role::getRoleName).toList();
        writeAudit(actor, saved.getBrandId(), "USER_CREATE", saved.getUserId(), null, snapshot(saved, roleNames));
        return UserResponse.from(saved, roleNames);
    }

    @Transactional
    public UserResponse updateUser(AuthenticatedUser actor, Long userId, UpdateUserRequest request) {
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
    }

    @Transactional
    public UserResponse lockUser(AuthenticatedUser actor, Long userId) {
        requireUserAdmin(actor);
        preventSelfStatusChange(actor, userId);
        return changeStatus(actor, userId, STATUS_LOCKED, true, "USER_LOCK");
    }

    @Transactional
    public UserResponse unlockUser(AuthenticatedUser actor, Long userId) {
        requireUserAdmin(actor);
        return changeStatus(actor, userId, STATUS_ACTIVE, false, "USER_UNLOCK");
    }

    @Transactional
    public UserResponse activateUser(AuthenticatedUser actor, Long userId) {
        requireUserAdmin(actor);
        return changeStatus(actor, userId, STATUS_ACTIVE, false, "USER_ACTIVATE");
    }

    @Transactional
    public UserResponse deactivateUser(AuthenticatedUser actor, Long userId) {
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
            AuthenticatedUser actor,
            Long userId,
            String targetStatus,
            boolean revokeTokens,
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
        if (!actor.isPlatformAdmin() && !actor.hasRole(Roles.BRAND_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Insufficient role to manage users");
        }
    }

    private Long requireActorBrandId(AuthenticatedUser actor) {
        if (actor.brandId() == null) {
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Brand-scoped administrator has no assigned brand");
        }
        return actor.brandId();
    }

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
    }
}
