package vn.edu.uth.scentstation.domain.catalog;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.catalog.dto.CampaignResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateCampaignRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.EffectivePrice;
import vn.edu.uth.scentstation.domain.catalog.entity.Campaign;
import vn.edu.uth.scentstation.domain.catalog.repository.CampaignRepository;
import vn.edu.uth.scentstation.domain.catalog.service.CampaignService;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Campaign pricing and validation (functional requirement 2).
 *
 * <p>The pricing tests matter more than the CRUD ones: {@code OrderService}
 * freezes whatever {@code resolveEffectivePrice} returns into the order, so a
 * wrong answer here overcharges or undercharges a real customer and the figure
 * cannot be corrected afterwards.
 */
@ExtendWith(MockitoExtension.class)
class CampaignServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-06T10:00:00Z");
    private static final Long BRAND = 100L;
    private static final Long SLOT = 7L;
    private static final Long MACHINE = 3L;
    private static final Long PRODUCT = 42L;
    private static final BigDecimal BASE = new BigDecimal("20000.00");

    @Mock
    private CampaignRepository campaignRepository;

    @Mock
    private AuditWriter auditWriter;

    private CampaignService campaignService;

    private final AuthenticatedUser brandAdmin = new AuthenticatedUser(
            10L, BRAND, "admin@brand-a.local", "Brand A Admin", 0, Set.of(Roles.BRAND_ADMIN)
    );

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
        campaignService = new CampaignService(campaignRepository, auditWriter, clock);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    // ------------------------------------------------------------------
    // Pricing
    // ------------------------------------------------------------------

    @Test
    void noCampaignLeavesBasePriceUntouched() {
        whenApplicableReturns(List.of());

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.price()).isEqualByComparingTo(BASE);
        assertThat(price.hasCampaign()).isFalse();
        assertThat(price.campaignId()).isNull();
    }

    @Test
    void temporaryPriceReplacesBasePrice() {
        Campaign campaign = campaign(1L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("15000.00"), null);
        campaign.setProductId(PRODUCT);
        whenApplicableReturns(List.of(campaign));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.price()).isEqualByComparingTo("15000.00");
        assertThat(price.campaignId()).isEqualTo(1L);
        assertThat(price.campaignType()).isEqualTo(Campaign.TYPE_TEMPORARY_PRICE);
    }

    @Test
    void freeTrialChargesNothing() {
        Campaign campaign = campaign(2L, Campaign.TYPE_FREE_TRIAL, null, null);
        campaign.setProductId(PRODUCT);
        whenApplicableReturns(List.of(campaign));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.price()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(price.campaignType()).isEqualTo(Campaign.TYPE_FREE_TRIAL);
    }

    @Test
    void promotionAppliesPercentageDiscount() {
        Campaign campaign = campaign(3L, Campaign.TYPE_PROMOTION, null, new BigDecimal("25.00"));
        campaign.setProductId(PRODUCT);
        whenApplicableReturns(List.of(campaign));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        // 20000 less 25 per cent
        assertThat(price.price()).isEqualByComparingTo("15000.00");
    }

    @Test
    void slotScopeBeatsProductScopeEvenWhenDearer() {
        Campaign productWide = campaign(4L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("9000.00"), null);
        productWide.setProductId(PRODUCT);
        Campaign slotOnly = campaign(5L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("12000.00"), null);
        slotOnly.setSlotId(SLOT);
        whenApplicableReturns(List.of(productWide, slotOnly));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        // The narrower campaign wins, which is the point of the scope columns:
        // a brand sets a product-wide price and then overrides one slot.
        assertThat(price.campaignId()).isEqualTo(5L);
        assertThat(price.price()).isEqualByComparingTo("12000.00");
    }

    @Test
    void cheaperCampaignWinsWithinTheSameScope() {
        Campaign dearer = campaign(6L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("18000.00"), null);
        dearer.setProductId(PRODUCT);
        Campaign cheaper = campaign(7L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("11000.00"), null);
        cheaper.setProductId(PRODUCT);
        whenApplicableReturns(List.of(dearer, cheaper));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.campaignId()).isEqualTo(7L);
        assertThat(price.price()).isEqualByComparingTo("11000.00");
    }

    @Test
    void campaignIsIgnoredWhenItWouldRaiseThePrice() {
        Campaign dearer = campaign(8L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("30000.00"), null);
        dearer.setProductId(PRODUCT);
        whenApplicableReturns(List.of(dearer));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        // A campaign exists to lower a price. A misconfigured one must not let
        // the kiosk quietly charge more than the slot price on the menu.
        assertThat(price.price()).isEqualByComparingTo(BASE);
        assertThat(price.hasCampaign()).isFalse();
    }

    @Test
    void inactiveCampaignIsIgnoredEvenInsideItsWindow() {
        Campaign campaign = campaign(9L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("1000.00"), null);
        campaign.setProductId(PRODUCT);
        campaign.setStatus("INACTIVE");
        whenApplicableReturns(List.of(campaign));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.price()).isEqualByComparingTo(BASE);
        assertThat(price.hasCampaign()).isFalse();
    }

    @Test
    void expiredCampaignIsIgnored() {
        Campaign campaign = campaign(10L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("1000.00"), null);
        campaign.setProductId(PRODUCT);
        campaign.setStartsAt(NOW.minusSeconds(7200));
        campaign.setEndsAt(NOW.minusSeconds(3600));
        whenApplicableReturns(List.of(campaign));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.price()).isEqualByComparingTo(BASE);
    }

    @Test
    void campaignStartingLaterIsIgnored() {
        Campaign campaign = campaign(11L, Campaign.TYPE_TEMPORARY_PRICE, new BigDecimal("1000.00"), null);
        campaign.setProductId(PRODUCT);
        campaign.setStartsAt(NOW.plusSeconds(3600));
        campaign.setEndsAt(NOW.plusSeconds(7200));
        whenApplicableReturns(List.of(campaign));

        EffectivePrice price = campaignService.resolveEffectivePrice(BRAND, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.price()).isEqualByComparingTo(BASE);
    }

    @Test
    void nullBrandSkipsCampaignLookupAltogether() {
        EffectivePrice price = campaignService.resolveEffectivePrice(null, SLOT, MACHINE, PRODUCT, BASE);

        assertThat(price.price()).isEqualByComparingTo(BASE);
    }

    // ------------------------------------------------------------------
    // Creation and validation
    // ------------------------------------------------------------------

    @Test
    void createTemporaryPriceCampaignWritesAudit() {
        TenantContext.set(brandAdmin);
        when(campaignRepository.save(any(Campaign.class))).thenAnswer(inv -> {
            Campaign c = inv.getArgument(0);
            c.setCampaignId(900L);
            return c;
        });

        CampaignResponse response = campaignService.createCampaign(new CreateCampaignRequest(
                null,
                "Tet sale",
                "temporary_price",
                PRODUCT,
                null,
                null,
                new BigDecimal("12000.00"),
                null,
                NOW,
                NOW.plusSeconds(86400),
                null
        ));

        assertThat(response.campaignId()).isEqualTo(900L);
        assertThat(response.brandId()).isEqualTo(BRAND);
        assertThat(response.campaignType()).isEqualTo(Campaign.TYPE_TEMPORARY_PRICE);
        assertThat(response.status()).isEqualTo("ACTIVE");

        ArgumentCaptor<AuditEntry> captor = ArgumentCaptor.forClass(AuditEntry.class);
        verify(auditWriter).write(captor.capture());
        assertThat(captor.getValue().action()).isEqualTo("CAMPAIGN_CREATED");
        assertThat(captor.getValue().targetId()).isEqualTo(900L);
    }

    @Test
    void freeTrialCampaignStoresZeroOverridePrice() {
        TenantContext.set(brandAdmin);
        when(campaignRepository.save(any(Campaign.class))).thenAnswer(inv -> {
            Campaign c = inv.getArgument(0);
            c.setCampaignId(901L);
            return c;
        });

        CampaignResponse response = campaignService.createCampaign(new CreateCampaignRequest(
                null, "Free week", "FREE_TRIAL", PRODUCT, null, null,
                null, null, NOW, NOW.plusSeconds(86400), null
        ));

        assertThat(response.overridePrice()).isEqualByComparingTo(BigDecimal.ZERO);
    }

    @Test
    void campaignWithoutAnyScopeIsRejected() {
        TenantContext.set(brandAdmin);

        assertThatThrownBy(() -> campaignService.createCampaign(new CreateCampaignRequest(
                null, "Everything", "TEMPORARY_PRICE", null, null, null,
                new BigDecimal("1000.00"), null, NOW, NOW.plusSeconds(86400), null
        )))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("productId");
    }

    @Test
    void promotionWithoutPriceOrDiscountIsRejected() {
        TenantContext.set(brandAdmin);

        assertThatThrownBy(() -> campaignService.createCampaign(new CreateCampaignRequest(
                null, "Empty promo", "PROMOTION", PRODUCT, null, null,
                null, null, NOW, NOW.plusSeconds(86400), null
        )))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("overridePrice");
    }

    @Test
    void windowEndingBeforeItStartsIsRejected() {
        TenantContext.set(brandAdmin);

        assertThatThrownBy(() -> campaignService.createCampaign(new CreateCampaignRequest(
                null, "Backwards", "TEMPORARY_PRICE", PRODUCT, null, null,
                new BigDecimal("1000.00"), null, NOW, NOW.minusSeconds(60), null
        )))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("endsAt");
    }

    @Test
    void unknownCampaignTypeIsRejected() {
        TenantContext.set(brandAdmin);

        assertThatThrownBy(() -> campaignService.createCampaign(new CreateCampaignRequest(
                null, "Mystery", "BUY_ONE_GET_ONE", PRODUCT, null, null,
                new BigDecimal("1000.00"), null, NOW, NOW.plusSeconds(86400), null
        )))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("TEMPORARY_PRICE");
    }

    @Test
    void brandAdminCannotCreateCampaignForAnotherBrand() {
        TenantContext.set(brandAdmin);

        assertThatThrownBy(() -> campaignService.createCampaign(new CreateCampaignRequest(
                999L, "Other brand", "TEMPORARY_PRICE", PRODUCT, null, null,
                new BigDecimal("1000.00"), null, NOW, NOW.plusSeconds(86400), null
        )))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("another brand");
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private void whenApplicableReturns(List<Campaign> campaigns) {
        when(campaignRepository.findApplicable(
                eq(BRAND), eq(SLOT), eq(MACHINE), eq(PRODUCT), any(Instant.class)
        )).thenReturn(campaigns);
    }

    private Campaign campaign(Long id, String type, BigDecimal overridePrice, BigDecimal discountPercent) {
        Campaign campaign = new Campaign();
        campaign.setCampaignId(id);
        campaign.setBrandId(BRAND);
        campaign.setName("Campaign " + id);
        campaign.setCampaignType(type);
        campaign.setOverridePrice(overridePrice);
        campaign.setDiscountPercent(discountPercent);
        campaign.setStartsAt(NOW.minusSeconds(3600));
        campaign.setEndsAt(NOW.plusSeconds(3600));
        campaign.setStatus("ACTIVE");
        return campaign;
    }
}
