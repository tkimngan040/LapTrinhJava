package vn.edu.uth.scentstation.domain.user.dto;

import vn.edu.uth.scentstation.domain.user.entity.Role;

public record RoleResponse(
        Long roleId,
        String roleName,
        String description
) {

    public static RoleResponse from(Role role) {
        return new RoleResponse(
                role.getRoleId(),
                role.getRoleName(),
                role.getDescription()
        );
    }
}
