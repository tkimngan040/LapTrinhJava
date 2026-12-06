package vn.edu.uth.scentstation.domain.catalog.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdateCampaignStatusRequest(
        @NotBlank(message = "Campaign status is required")
        String status
) {
}
