package vn.edu.uth.scentstation.domain.brand.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record BrandRequest(
        @NotBlank(message = "Brand name is required")
        @Size(max = 120, message = "Brand name must not exceed 120 characters")
        String name,
        @Size(max = 400, message = "Logo URL must not exceed 400 characters")
        String logoUrl,
        String description
) {
}
