package vn.edu.uth.scentstation.domain.user.controller;

import jakarta.validation.Valid;
<<<<<<< HEAD
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
=======
import org.springframework.http.ResponseEntity;
>>>>>>> rewrite-main
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
<<<<<<< HEAD
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.dto.UserSummary;
=======
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
>>>>>>> rewrite-main
import vn.edu.uth.scentstation.domain.user.service.AuthService;
import vn.edu.uth.scentstation.security.TenantContext;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
<<<<<<< HEAD
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("isAuthenticated()")
    public void logout() {
        authService.logout(TenantContext.requireUser());
    }

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public UserSummary me() {
        return authService.getCurrentUser(TenantContext.requireUser());
=======
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout() {
        authService.logout(TenantContext.requireUser());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public ResponseEntity<UserResponse> me() {
        return ResponseEntity.ok(authService.me(TenantContext.requireUser()));
>>>>>>> rewrite-main
    }
}
