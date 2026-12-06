package vn.edu.uth.scentstation.domain.user.controller;

import jakarta.validation.Valid;
<<<<<<< HEAD
=======
import org.springframework.http.ResponseEntity;
>>>>>>> rewrite-main
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
<<<<<<< HEAD
import vn.edu.uth.scentstation.domain.user.dto.RoleResponse;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
=======
import vn.edu.uth.scentstation.domain.user.dto.AssignRoleRequest;
import vn.edu.uth.scentstation.domain.user.dto.RoleResponse;
>>>>>>> rewrite-main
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
<<<<<<< HEAD
    public List<RoleResponse> listRoles() {
        return roleService.listRoles(TenantContext.requireUser());
=======
    public ResponseEntity<List<RoleResponse>> listRoles() {
        return ResponseEntity.ok(roleService.listRoles(TenantContext.requireUser()));
>>>>>>> rewrite-main
    }

    @PutMapping("/users/{userId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse assignRoles(@PathVariable Long userId, @Valid @RequestBody RolesRequest request) {
        return roleService.assignRoles(TenantContext.requireUser(), userId, request);
=======
    public ResponseEntity<UserResponse> assignRoles(
            @PathVariable("userId") Long userId,
            @Valid @RequestBody AssignRoleRequest request
    ) {
        return ResponseEntity.ok(roleService.assignRoles(TenantContext.requireUser(), userId, request));
>>>>>>> rewrite-main
    }
}
