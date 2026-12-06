package vn.edu.uth.scentstation.domain.catalog.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.catalog.dto.CampaignResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateCampaignRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.EffectivePrice;
import vn.edu.uth.scentstation.domain.catalog.entity.Campaign;
import vn.edu.uth.scentstation.domain.catalog.repository.CampaignRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Promotional campaigns, free-trial campaigns, and temporary prices
 * (functional requirement 2).
 *
 * <p>Besides ordinary CRUD this service owns
 * {@link #resolveEffectivePrice} — the single place that decides what a
 * customer is charged. {@code OrderService} calls it instead of reading the
 * slot price directly, so a campaign cannot be bypassed by a second code path.
 */
@Service
public class CampaignService {

    public static final Set<String> VALID_TYPES = Set.of(
            Campaign.TYPE_TEMPORARY_PRICE,
            Campaign.TYPE_PROMOTION,
            Campaign.TYPE_FREE_TRIAL
    );

    public static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "INACTIVE", "EXPIRED");

    private final CampaignRepository campaignRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public CampaignService(CampaignRepository campaignRepository, AuditWriter auditWriter, Clock clock) {
        this.campaignRepository = campaignRepository;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    // ------------------------------------------------------------------
    // Pricing
    // ------------------------------------------------------------------

    /**
     * The price to charge for one spray, after any campaign that is live now.
     *
     * <p>When several campaigns match, the narrowest scope wins: a campaign on
     * the slot beats one on the machine, which beats one on the product. Ties
     * within a scope are broken by the cheaper price, so a customer is never
     * charged more because two campaigns overlapped. A campaign is never
     * allowed to raise the price above {@code basePrice}.
     *
     * @param basePrice the slot price, or the product price per spray when the
     *                  slot carries none; never null
     */
    @Transactional(readOnly = true)
    public EffectivePrice resolveEffectivePrice(
            Long brandId,
            Long slotId,
            Long machineId,
            Long productId,
            BigDecimal basePrice
    ) {
        if (basePrice == null) {
            throw ApiException.conflict("INVALID_PRICE", "Base price is required to resolve a campaign price");
        }
        if (brandId == null) {
            return EffectivePrice.ofBasePrice(basePrice);
        }

        Instant now = Instant.now(clock);
        List<Campaign> applicable = campaignRepository
                .findApplicable(brandId, slotId, machineId, productId, now)
                .stream()
                .filter(campaign -> campaign.isActiveAt(now))
                .toList();

        if (applicable.isEmpty()) {
            return EffectivePrice.ofBasePrice(basePrice);
        }

        Campaign winner = applicable.stream()
                .max(Comparator
                        .comparingInt(Campaign::scopeSpecificity)
                        .thenComparing(
                                campaign -> priceFor(campaign, basePrice),
                                Comparator.reverseOrder()
                        ))
                .orElseThrow();

        BigDecimal price = priceFor(winner, basePrice);
        if (price.compareTo(basePrice) > 0) {
            // A campaign exists to lower a price, never to raise one. Treat a
            // misconfigured campaign as absent rather than overcharging.
            return EffectivePrice.ofBasePrice(basePrice);
        }

        return new EffectivePrice(price, winner.getCampaignId(), winner.getName(), winner.getCampaignType());
    }

    private BigDecimal priceFor(Campaign campaign, BigDecimal basePrice) {
        if (Campaign.TYPE_FREE_TRIAL.equals(campaign.getCampaignType())) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        if (campaign.getOverridePrice() != null) {
            return campaign.getOverridePrice().setScale(2, RoundingMode.HALF_UP);
        }
        if (campaign.getDiscountPercent() != null) {
            BigDecimal keep = BigDecimal.valueOf(100).subtract(campaign.getDiscountPercent());
            return basePrice
                    .multiply(keep)
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        }
        return basePrice;
    }

    // ------------------------------------------------------------------
    // CRUD
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<CampaignResponse> listCampaigns(Long brandIdFilter) {
        AuthenticatedUser actor = TenantContext.requireUser();
        List<Campaign> campaigns;
        if (actor.isPlatformAdmin()) {
            campaigns = brandIdFilter != null
                    ? campaignRepository.findByBrandIdOrderByCampaignIdAsc(brandIdFilter)
                    : campaignRepository.findAllByOrderByCampaignIdAsc();
        } else {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (brandIdFilter != null && !brandIdFilter.equals(tenantBrandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access campaigns of another brand");
            }
            campaigns = campaignRepository.findByBrandIdOrderByCampaignIdAsc(tenantBrandId);
        }
        return campaigns.stream().map(CampaignResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public CampaignResponse getCampaign(Long campaignId) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Campaign campaign = campaignRepository.findById(campaignId)
                .orElseThrow(() -> ApiException.notFound("CAMPAIGN_NOT_FOUND", "Campaign not found: " + campaignId));
        if (!actor.isPlatformAdmin()) {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (!tenantBrandId.equals(campaign.getBrandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access campaign of another brand");
            }
        }
        return CampaignResponse.from(campaign);
    }

    @Transactional
    public CampaignResponse createCampaign(CreateCampaignRequest request) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Long targetBrandId = resolveTargetBrandId(actor, request.brandId());
        String type = normalizeType(request.campaignType());
        String status = request.status() != null && !request.status().isBlank()
                ? normalizeStatus(request.status())
                : "ACTIVE";

        validateWindow(request.startsAt(), request.endsAt());
        validateScope(request);
        validateEffect(type, request);

        Campaign campaign = new Campaign();
        campaign.setBrandId(targetBrandId);
        campaign.setName(request.name().trim());
        campaign.setCampaignType(type);
        campaign.setProductId(request.productId());
        campaign.setMachineId(request.machineId());
        campaign.setSlotId(request.slotId());
        campaign.setOverridePrice(
                Campaign.TYPE_FREE_TRIAL.equals(type) ? BigDecimal.ZERO : request.overridePrice()
        );
        campaign.setDiscountPercent(request.discountPercent());
        campaign.setStartsAt(request.startsAt());
        campaign.setEndsAt(request.endsAt());
        campaign.setStatus(status);
        campaign.setCreatedBy(actor.userId());
        campaign.setCreatedAt(Instant.now(clock));

        Campaign saved = campaignRepository.save(campaign);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("campaignId", saved.getCampaignId());
        after.put("brandId", saved.getBrandId());
        after.put("name", saved.getName());
        after.put("campaignType", saved.getCampaignType());
        after.put("productId", saved.getProductId());
        after.put("machineId", saved.getMachineId());
        after.put("slotId", saved.getSlotId());
        after.put("overridePrice", saved.getOverridePrice());
        after.put("discountPercent", saved.getDiscountPercent());
        after.put("startsAt", saved.getStartsAt());
        after.put("endsAt", saved.getEndsAt());
        after.put("status", saved.getStatus());

        // Requirement 16 lists price changes among the actions that must be
        // auditable, and a campaign is a price change with a timer on it.
        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "CAMPAIGN_CREATED",
                "CAMPAIGN",
                saved.getCampaignId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                after,
                null
        ));

        return CampaignResponse.from(saved);
    }

    @Transactional
    public CampaignResponse updateStatus(Long campaignId, String rawStatus) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Campaign campaign = campaignRepository.findById(campaignId)
                .orElseThrow(() -> ApiException.notFound("CAMPAIGN_NOT_FOUND", "Campaign not found: " + campaignId));
        if (!actor.isPlatformAdmin()) {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (!tenantBrandId.equals(campaign.getBrandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot modify campaign of another brand");
            }
        }

        String status = normalizeStatus(rawStatus);
        Map<String, Object> before = Map.of("status", campaign.getStatus());
        campaign.setStatus(status);
        Campaign saved = campaignRepository.save(campaign);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "CAMPAIGN_STATUS_CHANGED",
                "CAMPAIGN",
                saved.getCampaignId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                Map.of("status", saved.getStatus()),
                null
        ));

        return CampaignResponse.from(saved);
    }

    // ------------------------------------------------------------------
    // Validation helpers
    // ------------------------------------------------------------------

    private void validateWindow(Instant startsAt, Instant endsAt) {
        if (startsAt == null || endsAt == null) {
            throw ApiException.badRequest("INVALID_CAMPAIGN_WINDOW", "startsAt and endsAt are required");
        }
        if (!endsAt.isAfter(startsAt)) {
            throw ApiException.badRequest("INVALID_CAMPAIGN_WINDOW", "endsAt must be after startsAt");
        }
    }

    private void validateScope(CreateCampaignRequest request) {
        if (request.productId() == null && request.machineId() == null && request.slotId() == null) {
            throw ApiException.badRequest("CAMPAIGN_SCOPE_REQUIRED",
                    "A campaign must target a productId, a machineId, or a slotId");
        }
    }

    private void validateEffect(String type, CreateCampaignRequest request) {
        if (Campaign.TYPE_FREE_TRIAL.equals(type)) {
            return;
        }
        if (request.overridePrice() == null && request.discountPercent() == null) {
            throw ApiException.badRequest("CAMPAIGN_EFFECT_REQUIRED",
                    "A " + type + " campaign needs either overridePrice or discountPercent");
        }
        if (request.discountPercent() != null
                && request.discountPercent().compareTo(BigDecimal.valueOf(100)) > 0) {
            throw ApiException.badRequest("INVALID_DISCOUNT", "discountPercent must not exceed 100");
        }
    }

    private Long resolveTargetBrandId(AuthenticatedUser actor, Long requestedBrandId) {
        if (actor.isPlatformAdmin()) {
            if (requestedBrandId == null) {
                throw ApiException.badRequest("BRAND_ID_REQUIRED", "brandId is required for platform administrators");
            }
            return requestedBrandId;
        }
        Long tenantBrandId = requireTenantBrandId(actor);
        if (requestedBrandId != null && !requestedBrandId.equals(tenantBrandId)) {
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot create campaign for another brand");
        }
        return tenantBrandId;
    }

    private Long requireTenantBrandId(AuthenticatedUser actor) {
        if (actor.brandId() == null) {
            throw ApiException.forbidden("TENANT_REQUIRED", "User is not associated with a brand");
        }
        return actor.brandId();
    }

    private String normalizeType(String rawType) {
        String normalized = rawType.trim().toUpperCase(Locale.ROOT);
        if (!VALID_TYPES.contains(normalized)) {
            throw ApiException.badRequest("INVALID_CAMPAIGN_TYPE",
                    "Campaign type must be one of: TEMPORARY_PRICE, PROMOTION, FREE_TRIAL");
        }
        return normalized;
    }

    private String normalizeStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            throw ApiException.badRequest("INVALID_CAMPAIGN_STATUS", "Campaign status is required");
        }
        String normalized = rawStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(normalized)) {
            throw ApiException.badRequest("INVALID_CAMPAIGN_STATUS",
                    "Campaign status must be one of: ACTIVE, INACTIVE, EXPIRED");
        }
        return normalized;
    }
}
