package vn.edu.uth.scentstation.domain.catalog.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;

public record CreateCampaignRequest(
        Long brandId,

        @NotBlank(message = "Campaign name is required")
        @Size(max = 160, message = "Campaign name must be at most 160 characters")
        String name,

        @NotBlank(message = "Campaign type is required")
        String campaignType,

        Long productId,
        Long machineId,
        Long slotId,

        @DecimalMin(value = "0", message = "Override price cannot be negative")
        BigDecimal overridePrice,

        @DecimalMin(value = "0.01", message = "Discount percent must be greater than zero")
        BigDecimal discountPercent,

        @NotNull(message = "startsAt is required")
        Instant startsAt,

        @NotNull(message = "endsAt is required")
        Instant endsAt,

        String status
) {
}
