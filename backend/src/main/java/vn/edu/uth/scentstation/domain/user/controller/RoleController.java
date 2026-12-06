package vn.edu.uth.scentstation.domain.user.controller;

import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.user.dto.RoleResponse;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.service.RoleService;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.List;

@RestController
@RequestMapping("/api/roles")
public class RoleController {

    private final RoleService roleService;

    public RoleController(RoleService roleService) {
        this.roleService = roleService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public List<RoleResponse> listRoles() {
        return roleService.listRoles(TenantContext.requireUser());
    }

    @PutMapping("/users/{userId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse assignRoles(@PathVariable Long userId, @Valid @RequestBody RolesRequest request) {
        return roleService.assignRoles(TenantContext.requireUser(), userId, request);
    }
}
