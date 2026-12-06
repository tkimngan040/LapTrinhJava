package vn.edu.uth.scentstation.domain.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record AssignRoleRequest(
        @NotEmpty(message = "At least one role is required")
        List<@NotBlank(message = "Role name must not be blank") String> roles
) {
}
