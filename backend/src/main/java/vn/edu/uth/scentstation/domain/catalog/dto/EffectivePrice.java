package vn.edu.uth.scentstation.domain.catalog.dto;

import java.math.BigDecimal;

/**
 * The price a customer is actually charged, and the campaign that produced it.
 *
 * <p>{@code campaignId} and {@code campaignName} are null when no campaign
 * applied, in which case {@code price} is the base price that was passed in.
 * The order stores this value as its price snapshot, so the figure survives
 * later changes to the campaign (business rule: the price of an order is fixed
 * at the time the order is created).
 */
public record EffectivePrice(
        BigDecimal price,
        Long campaignId,
        String campaignName,
        String campaignType
) {

    public static EffectivePrice ofBasePrice(BigDecimal basePrice) {
        return new EffectivePrice(basePrice, null, null, null);
    }

    public boolean hasCampaign() {
        return campaignId != null;
    }
}
