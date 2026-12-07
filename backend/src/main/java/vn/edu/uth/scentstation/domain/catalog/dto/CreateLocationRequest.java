package vn.edu.uth.scentstation.domain.catalog.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateLocationRequest(
        Long brandId,
        @NotBlank(message = "Location name is required")
        @Size(max = 160, message = "Location name must be at most 160 characters")
        String name,
        String address,
        String status
) {
}
