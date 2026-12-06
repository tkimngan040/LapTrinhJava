package vn.edu.uth.scentstation.domain.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.domain.user.dto.RoleResponse;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.entity.Role;
import vn.edu.uth.scentstation.domain.user.repository.RoleRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;

import java.util.Comparator;
import java.util.List;

@Service
public class RoleService {

    private final RoleRepository roleRepository;
    private final UserService userService;

    public RoleService(RoleRepository roleRepository, UserService userService) {
        this.roleRepository = roleRepository;
        this.userService = userService;
    }

    @Transactional(readOnly = true)
    public List<RoleResponse> listRoles(AuthenticatedUser actor) {
        if (!actor.isPlatformAdmin() && !actor.hasRole(Roles.BRAND_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Insufficient role to list roles");
        }
        return roleRepository.findAll().stream()
                .sorted(Comparator.comparing(Role::getRoleId, Comparator.nullsLast(Comparator.naturalOrder())))
                .filter(role -> actor.isPlatformAdmin() || !Roles.PLATFORM_SUPER_ADMIN.equals(role.getRoleName()))
                .map(RoleResponse::from)
                .toList();
    }

    @Transactional
    public UserResponse assignRoles(AuthenticatedUser actor, Long userId, RolesRequest request) {
        return userService.replaceRoles(actor, userId, request);
    }
}
