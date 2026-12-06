package vn.edu.uth.scentstation.domain.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
<<<<<<< HEAD
import vn.edu.uth.scentstation.domain.user.dto.RoleResponse;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.entity.Role;
import vn.edu.uth.scentstation.domain.user.repository.RoleRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;

import java.util.Comparator;
import java.util.List;
=======
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.user.dto.AssignRoleRequest;
import vn.edu.uth.scentstation.domain.user.dto.RoleResponse;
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
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
>>>>>>> rewrite-main

@Service
public class RoleService {

    private final RoleRepository roleRepository;
<<<<<<< HEAD
    private final UserService userService;

    public RoleService(RoleRepository roleRepository, UserService userService) {
        this.roleRepository = roleRepository;
        this.userService = userService;
=======
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public RoleService(
            RoleRepository roleRepository,
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.roleRepository = roleRepository;
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.auditWriter = auditWriter;
        this.clock = clock;
>>>>>>> rewrite-main
    }

    @Transactional(readOnly = true)
    public List<RoleResponse> listRoles(AuthenticatedUser actor) {
        if (!actor.isPlatformAdmin() && !actor.hasRole(Roles.BRAND_ADMIN)) {
<<<<<<< HEAD
            throw ApiException.forbidden("FORBIDDEN", "Insufficient role to list roles");
        }
        return roleRepository.findAll().stream()
                .sorted(Comparator.comparing(Role::getRoleId, Comparator.nullsLast(Comparator.naturalOrder())))
=======
            throw ApiException.forbidden("FORBIDDEN", "Insufficient role to view roles");
        }
        return roleRepository.findAllByOrderByRoleIdAsc().stream()
>>>>>>> rewrite-main
                .filter(role -> actor.isPlatformAdmin() || !Roles.PLATFORM_SUPER_ADMIN.equals(role.getRoleName()))
                .map(RoleResponse::from)
                .toList();
    }

    @Transactional
<<<<<<< HEAD
    public UserResponse assignRoles(AuthenticatedUser actor, Long userId, RolesRequest request) {
        return userService.replaceRoles(actor, userId, request);
=======
    public UserResponse assignRoles(AuthenticatedUser actor, Long userId, AssignRoleRequest request) {
        if (!actor.isPlatformAdmin() && !actor.hasRole(Roles.BRAND_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Insufficient role to assign roles");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found"));

        if (!actor.isPlatformAdmin()) {
            if (actor.brandId() == null || !actor.brandId().equals(user.getBrandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot assign roles for user outside your brand");
            }
        }

        Set<String> requestedRoleNames = new LinkedHashSet<>();
        for (String roleName : request.roles()) {
            if (roleName != null && !roleName.isBlank()) {
                requestedRoleNames.add(roleName.trim().toUpperCase(Locale.ROOT));
            }
        }
        if (requestedRoleNames.isEmpty()) {
            throw ApiException.badRequest("ROLES_REQUIRED", "At least one role is required");
        }

        if (!actor.isPlatformAdmin() && requestedRoleNames.contains(Roles.PLATFORM_SUPER_ADMIN)) {
            throw ApiException.forbidden("ROLE_FORBIDDEN", "Only Platform Super Admin can assign PLATFORM_SUPER_ADMIN");
        }

        List<Role> roles = roleRepository.findByRoleNameIn(requestedRoleNames);
        if (roles.size() != requestedRoleNames.size()) {
            throw ApiException.badRequest("INVALID_ROLE", "One or more specified roles do not exist");
        }

        List<String> previousRoles = loadRoleNames(userId);

        userRoleRepository.deleteByIdUserId(userId);
        userRoleRepository.flush();

        Instant now = Instant.now(clock);
        List<UserRole> newAssignments = roles.stream()
                .map(role -> new UserRole(new UserRoleId(userId, role.getRoleId()), now))
                .toList();
        userRoleRepository.saveAll(newAssignments);

        int prevVersion = user.getTokenVersion() != null ? user.getTokenVersion() : 0;
        user.setTokenVersion(prevVersion + 1);
        User saved = userRepository.save(user);

        List<String> updatedRoleNames = roles.stream().map(Role::getRoleName).sorted().toList();

        Map<String, Object> before = new LinkedHashMap<>();
        before.put("roles", previousRoles);
        before.put("tokenVersion", prevVersion);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("roles", updatedRoleNames);
        after.put("tokenVersion", saved.getTokenVersion());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "ASSIGN_ROLES",
                "USER",
                saved.getUserId(),
                null,
                "API",
                AuditEntry.SEVERITY_WARNING,
                before,
                after,
                "Replaced user role assignments"
        ));

        return UserResponse.from(saved, updatedRoleNames);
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
>>>>>>> rewrite-main
    }
}
