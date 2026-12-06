package vn.edu.uth.scentstation.domain.catalog.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * A time-boxed price override for a product, a machine, or a single slot.
 *
 * <p>Required by functional requirement 2, which asks a brand administrator to
 * be able to configure promotional campaigns, free-trial campaigns, or
 * temporary prices. The three scope columns are nullable because a campaign
 * narrows to exactly one level; the database rejects a row where all three are
 * null, which would otherwise apply to every product of the brand.
 */
@Entity
@Table(name = "campaigns")
public class Campaign {

    /** A straight replacement price, honouring {@code overridePrice}. */
    public static final String TYPE_TEMPORARY_PRICE = "TEMPORARY_PRICE";

    /** A percentage off the price that would otherwise apply. */
    public static final String TYPE_PROMOTION = "PROMOTION";

    /** Free of charge, so the effective price is always zero. */
    public static final String TYPE_FREE_TRIAL = "FREE_TRIAL";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "campaign_id")
    private Long campaignId;

    @Column(name = "brand_id", nullable = false)
    private Long brandId;

    @Column(name = "name", nullable = false, length = 160)
    private String name;

    @Column(name = "campaign_type", nullable = false, length = 20)
    private String campaignType;

    @Column(name = "product_id")
    private Long productId;

    @Column(name = "machine_id")
    private Long machineId;

    @Column(name = "slot_id")
    private Long slotId;

    @Column(name = "override_price", precision = 12, scale = 2)
    private BigDecimal overridePrice;

    @Column(name = "discount_percent", precision = 5, scale = 2)
    private BigDecimal discountPercent;

    @Column(name = "starts_at", nullable = false)
    private Instant startsAt;

    @Column(name = "ends_at", nullable = false)
    private Instant endsAt;

    @Column(name = "status", nullable = false, length = 20)
    private String status = "ACTIVE";

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public Campaign() {
    }

    /**
     * Whether this campaign should be considered when pricing an order at
     * {@code now}. Status is checked here as well as the window, so an
     * administrator can switch a campaign off without editing its dates.
     */
    public boolean isActiveAt(Instant now) {
        return "ACTIVE".equals(status)
                && startsAt != null
                && endsAt != null
                && !now.isBefore(startsAt)
                && now.isBefore(endsAt);
    }

    /**
     * How narrow this campaign is: a slot campaign beats a machine campaign,
     * which beats a product campaign. Used to pick a winner when several
     * campaigns match one order.
     */
    public int scopeSpecificity() {
        if (slotId != null) {
            return 3;
        }
        if (machineId != null) {
            return 2;
        }
        return 1;
    }

    public Long getCampaignId() {
        return campaignId;
    }

    public void setCampaignId(Long campaignId) {
        this.campaignId = campaignId;
    }

    public Long getBrandId() {
        return brandId;
    }

    public void setBrandId(Long brandId) {
        this.brandId = brandId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getCampaignType() {
        return campaignType;
    }

    public void setCampaignType(String campaignType) {
        this.campaignType = campaignType;
    }

    public Long getProductId() {
        return productId;
    }

    public void setProductId(Long productId) {
        this.productId = productId;
    }

    public Long getMachineId() {
        return machineId;
    }

    public void setMachineId(Long machineId) {
        this.machineId = machineId;
    }

    public Long getSlotId() {
        return slotId;
    }

    public void setSlotId(Long slotId) {
        this.slotId = slotId;
    }

    public BigDecimal getOverridePrice() {
        return overridePrice;
    }

    public void setOverridePrice(BigDecimal overridePrice) {
        this.overridePrice = overridePrice;
    }

    public BigDecimal getDiscountPercent() {
        return discountPercent;
    }

    public void setDiscountPercent(BigDecimal discountPercent) {
        this.discountPercent = discountPercent;
    }

    public Instant getStartsAt() {
        return startsAt;
    }

    public void setStartsAt(Instant startsAt) {
        this.startsAt = startsAt;
    }

    public Instant getEndsAt() {
        return endsAt;
    }

    public void setEndsAt(Instant endsAt) {
        this.endsAt = endsAt;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(Long createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
