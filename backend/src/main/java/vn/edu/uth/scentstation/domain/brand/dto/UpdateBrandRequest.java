package vn.edu.uth.scentstation.domain.brand.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateBrandRequest(
        @NotBlank(message = "Brand name is required")
        @Size(max = 120, message = "Brand name must be at most 120 characters")
        String name,

        @Size(max = 400, message = "Logo URL must be at most 400 characters")
        String logoUrl,

        String description
) {
}
