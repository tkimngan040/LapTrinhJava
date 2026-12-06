package vn.edu.uth.scentstation.domain.inventory.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreateBatchRequest(
        Long brandId,
        @NotNull Long productId,
        @NotBlank @Size(max = 80) String batchNumber,
        @NotNull @Min(1) Integer quantity,
        LocalDate receivedDate,
        LocalDate expiryDate
) {
}
