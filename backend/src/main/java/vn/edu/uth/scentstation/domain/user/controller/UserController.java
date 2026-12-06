package vn.edu.uth.scentstation.domain.user.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
<<<<<<< HEAD
=======
import org.springframework.http.ResponseEntity;
>>>>>>> rewrite-main
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
<<<<<<< HEAD
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.user.dto.CreateBrandAdminRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.PasswordResetRequest;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
import vn.edu.uth.scentstation.domain.user.dto.UpdateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
=======
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.user.dto.AssignRoleRequest;
import vn.edu.uth.scentstation.domain.user.dto.ChangePasswordRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.UpdateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.service.RoleService;
>>>>>>> rewrite-main
import vn.edu.uth.scentstation.domain.user.service.UserService;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
<<<<<<< HEAD

    public UserController(UserService userService) {
        this.userService = userService;
=======
    private final RoleService roleService;

    public UserController(UserService userService, RoleService roleService) {
        this.userService = userService;
        this.roleService = roleService;
>>>>>>> rewrite-main
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public List<UserResponse> listUsers(@RequestParam(name = "brandId", required = false) Long brandId) {
        return userService.listUsers(TenantContext.requireUser(), brandId);
=======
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
>>>>>>> rewrite-main
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse getUser(@PathVariable Long id) {
        return userService.getUser(TenantContext.requireUser(), id);
    }

    @PostMapping("/brand-admin")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public UserResponse createBrandAdmin(@Valid @RequestBody CreateBrandAdminRequest request) {
        return userService.createBrandAdmin(TenantContext.requireUser(), request);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse createUser(@Valid @RequestBody CreateUserRequest request) {
        return userService.createUser(TenantContext.requireUser(), request);
=======
    public ResponseEntity<UserResponse> getUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.getUser(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse updateUser(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest request) {
        return userService.updateUser(TenantContext.requireUser(), id, request);
=======
    public ResponseEntity<UserResponse> updateUser(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateUserRequest request
    ) {
        return ResponseEntity.ok(userService.updateUser(TenantContext.requireUser(), id, request));
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/lock")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse lockUser(@PathVariable Long id) {
        return userService.lockUser(TenantContext.requireUser(), id);
=======
    public ResponseEntity<UserResponse> lockUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.lockUser(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/unlock")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse unlockUser(@PathVariable Long id) {
        return userService.unlockUser(TenantContext.requireUser(), id);
=======
    public ResponseEntity<UserResponse> unlockUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.unlockUser(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/activate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse activateUser(@PathVariable Long id) {
        return userService.activateUser(TenantContext.requireUser(), id);
=======
    public ResponseEntity<UserResponse> activateUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.activateUser(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/deactivate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse deactivateUser(@PathVariable Long id) {
        return userService.deactivateUser(TenantContext.requireUser(), id);
=======
    public ResponseEntity<UserResponse> deactivateUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(userService.deactivateUser(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/password")
    @PreAuthorize("isAuthenticated()")
<<<<<<< HEAD
    public UserResponse changePassword(@PathVariable Long id, @Valid @RequestBody PasswordResetRequest request) {
        return userService.changePassword(TenantContext.requireUser(), id, request);
=======
    public ResponseEntity<Void> changePassword(
            @PathVariable("id") Long id,
            @Valid @RequestBody ChangePasswordRequest request
    ) {
        userService.changePassword(TenantContext.requireUser(), id, request);
        return ResponseEntity.noContent().build();
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/roles")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public UserResponse replaceRoles(@PathVariable Long id, @Valid @RequestBody RolesRequest request) {
        return userService.replaceRoles(TenantContext.requireUser(), id, request);
=======
    public ResponseEntity<UserResponse> assignRoles(
            @PathVariable("id") Long id,
            @Valid @RequestBody AssignRoleRequest request
    ) {
        return ResponseEntity.ok(roleService.assignRoles(TenantContext.requireUser(), id, request));
>>>>>>> rewrite-main
    }
}
