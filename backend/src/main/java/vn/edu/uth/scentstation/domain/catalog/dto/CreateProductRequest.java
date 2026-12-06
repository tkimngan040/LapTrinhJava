package vn.edu.uth.scentstation.domain.catalog.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CreateProductRequest(
        Long brandId,
        @NotBlank(message = "Product name is required")
        @Size(max = 160, message = "Product name must be at most 160 characters")
        String name,
        String description,
        @Size(max = 400, message = "Image URL must be at most 400 characters")
        String imageUrl,
        @Size(max = 300, message = "Fragrance notes must be at most 300 characters")
        String fragranceNotes,
        @NotNull(message = "Price per spray is required")
        @DecimalMin(value = "0.00", message = "Price per spray must be >= 0")
        BigDecimal pricePerSpray,
        String status
) {
}
