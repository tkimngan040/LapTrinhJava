package vn.edu.uth.scentstation.domain.user.dto;

import jakarta.validation.constraints.Email;
<<<<<<< HEAD
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
=======
import jakarta.validation.constraints.NotBlank;
>>>>>>> rewrite-main
import jakarta.validation.constraints.Size;

import java.util.List;

public record CreateUserRequest(
<<<<<<< HEAD
        @Min(value = 1, message = "Brand ID must be positive")
        Long brandId,
        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        @Size(max = 160, message = "Email must not exceed 160 characters")
        String email,
        @NotBlank(message = "Full name is required")
        @Size(max = 120, message = "Full name must not exceed 120 characters")
        String fullName,
        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 60, message = "Password must be between 8 and 60 characters")
        String password,
        @NotEmpty(message = "At least one role is required")
        List<@NotBlank(message = "Role name must not be blank") String> roles
=======
        Long brandId,

        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        @Size(max = 160, message = "Email must be at most 160 characters")
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 100, message = "Password must be between 8 and 100 characters")
        String password,

        @NotBlank(message = "Full name is required")
        @Size(max = 120, message = "Full name must be at most 120 characters")
        String fullName,

        List<String> roles
>>>>>>> rewrite-main
) {
}
