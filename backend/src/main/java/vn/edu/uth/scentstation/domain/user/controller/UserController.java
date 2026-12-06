package vn.edu.uth.scentstation.domain.user.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.user.dto.CreateBrandAdminRequest;
import vn.edu.uth.scentstation.domain.user.dto.CreateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.PasswordResetRequest;
import vn.edu.uth.scentstation.domain.user.dto.RolesRequest;
import vn.edu.uth.scentstation.domain.user.dto.UpdateUserRequest;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.service.UserService;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public List<UserResponse> listUsers(@RequestParam(name = "brandId", required = false) Long brandId) {
        return userService.listUsers(TenantContext.requireUser(), brandId);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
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
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse updateUser(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest request) {
        return userService.updateUser(TenantContext.requireUser(), id, request);
    }

    @PatchMapping("/{id}/lock")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse lockUser(@PathVariable Long id) {
        return userService.lockUser(TenantContext.requireUser(), id);
    }

    @PatchMapping("/{id}/unlock")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse unlockUser(@PathVariable Long id) {
        return userService.unlockUser(TenantContext.requireUser(), id);
    }

    @PatchMapping("/{id}/activate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse activateUser(@PathVariable Long id) {
        return userService.activateUser(TenantContext.requireUser(), id);
    }

    @PatchMapping("/{id}/deactivate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse deactivateUser(@PathVariable Long id) {
        return userService.deactivateUser(TenantContext.requireUser(), id);
    }

    @PatchMapping("/{id}/password")
    @PreAuthorize("isAuthenticated()")
    public UserResponse changePassword(@PathVariable Long id, @Valid @RequestBody PasswordResetRequest request) {
        return userService.changePassword(TenantContext.requireUser(), id, request);
    }

    @PatchMapping("/{id}/roles")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public UserResponse replaceRoles(@PathVariable Long id, @Valid @RequestBody RolesRequest request) {
        return userService.replaceRoles(TenantContext.requireUser(), id, request);
    }
}
