package vn.edu.uth.scentstation.domain.user.dto;

import jakarta.validation.constraints.Size;

/**
 * Supports admin reset ({@code password}) as well as self-service password change
 * ({@code currentPassword} + {@code newPassword} or {@code password}).
 */
public record PasswordResetRequest(
        String currentPassword,
        @Size(max = 60, message = "Password must not exceed 60 characters")
        String password,
        @Size(max = 60, message = "New password must not exceed 60 characters")
        String newPassword
) {

    public String resolvedNewPassword() {
        if (newPassword != null && !newPassword.isBlank()) {
            return newPassword;
        }
        return password;
    }
}
