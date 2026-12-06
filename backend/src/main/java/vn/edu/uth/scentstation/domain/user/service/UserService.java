package vn.edu.uth.scentstation.domain.user.service;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.domain.user.dto.ChangePasswordRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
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

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
public class UserService {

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
    }

    @Transactional(readOnly = true)
    public List<UserResponse> listUsers(AuthenticatedUser actor, Long brandIdFilter) {
        requireUserManagementRole(actor);

        List<User> users;
        if (actor.isPlatformAdmin()) {
            users = brandIdFilter != null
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
    }

    @Transactional(readOnly = true)
    public UserResponse getUser(AuthenticatedUser actor, Long userId) {
        requireUserManagementRole(actor);
        User user = loadUserWithTenantCheck(actor, userId);
        return UserResponse.from(user, loadRoleNames(user.getUserId()));
    }

    @Transactional
    public UserResponse createUser(AuthenticatedUser actor, CreateUserRequest request) {
        requireUserManagementRole(actor);

        Long targetBrandId;
        if (actor.isPlatformAdmin()) {
            targetBrandId = request.brandId();
        } else {
            Long actorBrandId = requireActorBrandId(actor);
            if (request.brandId() != null && !request.brandId().equals(actorBrandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot create user for another brand");
            }
            targetBrandId = actorBrandId;
        }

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
        user.setStatus(STATUS_ACTIVE);
        user.setTokenVersion(0);
        user.setCreatedAt(now);

        User saved = userRepository.save(user);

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
    }

    @Transactional
    public UserResponse updateUser(AuthenticatedUser actor, Long userId, UpdateUserRequest request) {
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
    }

    @Transactional
    public UserResponse lockUser(AuthenticatedUser actor, Long userId) {
        requireUserManagementRole(actor);
        if (Objects.equals(actor.userId(), userId)) {
            throw ApiException.badRequest("SELF_ACTION_FORBIDDEN", "Cannot lock your own account");
        }
        return transitionStatus(actor, userId, STATUS_LOCKED, true, "LOCK_USER", "Locked user account");
    }

    @Transactional
    public UserResponse unlockUser(AuthenticatedUser actor, Long userId) {
        requireUserManagementRole(actor);
        return transitionStatus(actor, userId, STATUS_ACTIVE, false, "UNLOCK_USER", "Unlocked user account");
    }

    @Transactional
    public UserResponse activateUser(AuthenticatedUser actor, Long userId) {
        requireUserManagementRole(actor);
        return transitionStatus(actor, userId, STATUS_ACTIVE, false, "ACTIVATE_USER", "Activated user account");
    }

    @Transactional
    public UserResponse deactivateUser(AuthenticatedUser actor, Long userId) {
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
            AuthenticatedUser actor,
            Long userId,
            String targetStatus,
            boolean revokeTokens,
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
        if (!actor.isPlatformAdmin() && !actor.hasRole(Roles.BRAND_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Insufficient role to manage users");
        }
    }

    private Long requireActorBrandId(AuthenticatedUser actor) {
        if (actor.brandId() == null) {
            throw ApiException.forbidden("TENANT_CONTEXT_MISSING", "Brand context is required");
        }
        return actor.brandId();
    }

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
    }
}
