package vn.edu.uth.scentstation.domain.inventory.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateBottleRequest(
        Long brandId,
        Long batchId,
        Long productId,
        @NotBlank @Size(max = 80) String bottleCode,
        @NotNull @Min(1) Integer initialQuantityMl
) {
}
