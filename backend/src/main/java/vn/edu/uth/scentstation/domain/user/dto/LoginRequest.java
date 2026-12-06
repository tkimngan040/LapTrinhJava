package vn.edu.uth.scentstation.domain.user.dto;

<<<<<<< HEAD
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Accepts either {@code username} (canonical per OpenAPI) or {@code email} as the login identifier.
 */
public record LoginRequest(
        @Size(max = 160, message = "Username must not exceed 160 characters")
        String username,
        @Size(max = 160, message = "Email must not exceed 160 characters")
        String email,
        @NotBlank(message = "Password is required")
        String password
) {

    public String resolvedIdentifier() {
        if (username != null && !username.isBlank()) {
            return username;
        }
        return email;
    }
=======
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        String email,

        @NotBlank(message = "Password is required")
        String password
) {
>>>>>>> rewrite-main
}
