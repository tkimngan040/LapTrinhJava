package vn.edu.uth.scentstation.domain.catalog.dto;

import vn.edu.uth.scentstation.domain.catalog.entity.Campaign;

import java.math.BigDecimal;
import java.time.Instant;

public record CampaignResponse(
        Long campaignId,
        Long brandId,
        String name,
        String campaignType,
        Long productId,
        Long machineId,
        Long slotId,
        BigDecimal overridePrice,
        BigDecimal discountPercent,
        Instant startsAt,
        Instant endsAt,
        String status
) {

    public static CampaignResponse from(Campaign campaign) {
        return new CampaignResponse(
                campaign.getCampaignId(),
                campaign.getBrandId(),
                campaign.getName(),
                campaign.getCampaignType(),
                campaign.getProductId(),
                campaign.getMachineId(),
                campaign.getSlotId(),
                campaign.getOverridePrice(),
                campaign.getDiscountPercent(),
                campaign.getStartsAt(),
                campaign.getEndsAt(),
                campaign.getStatus()
        );
    }
}
