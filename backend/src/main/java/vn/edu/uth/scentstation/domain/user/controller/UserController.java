package vn.edu.uth.scentstation.domain.user.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.user.dto.AssignRoleRequest;
import vn.edu.uth.scentstation.domain.user.dto.ChangePasswordRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.UpdateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.service.RoleService;
import vn.edu.uth.scentstation.domain.user.service.UserService;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
    private final RoleService roleService;

    public UserController(UserService userService, RoleService roleService) {
        this.userService = userService;
        this.roleService = roleService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<List<UserResponse>> listUsers(
            @RequestParam(name = "brandId", required = false) Long brandId
    ) {
        return ResponseEntity.ok(userService.listUsers(TenantContext.requireUser(), brandId));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> createUser(@Valid @RequestBody CreateUserRequest request) {
        UserResponse created = userService.createUser(TenantContext.requireUser(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/brand-admin")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<UserResponse> createBrandAdmin(@Valid @RequestBody CreateUserRequest request) {
        UserResponse created = userService.createBrandAdmin(TenantContext.requireUser(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> getUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.getUser(TenantContext.requireUser(), id));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> updateUser(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateUserRequest request
    ) {
        return ResponseEntity.ok(userService.updateUser(TenantContext.requireUser(), id, request));
    }

    @PatchMapping("/{id}/lock")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> lockUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.lockUser(TenantContext.requireUser(), id));
    }

    @PatchMapping("/{id}/unlock")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> unlockUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.unlockUser(TenantContext.requireUser(), id));
    }

    @PatchMapping("/{id}/activate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> activateUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.activateUser(TenantContext.requireUser(), id));
    }

    @PatchMapping("/{id}/deactivate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> deactivateUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.deactivateUser(TenantContext.requireUser(), id));
    }

    @PatchMapping("/{id}/password")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> changePassword(
            @PathVariable("id") Long id,
            @Valid @RequestBody ChangePasswordRequest request
    ) {
        userService.changePassword(TenantContext.requireUser(), id, request);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/roles")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<UserResponse> assignRoles(
            @PathVariable("id") Long id,
            @Valid @RequestBody AssignRoleRequest request
    ) {
        return ResponseEntity.ok(roleService.assignRoles(TenantContext.requireUser(), id, request));
    }
}
