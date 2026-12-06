package vn.edu.uth.scentstation.domain.brand.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
import vn.edu.uth.scentstation.domain.brand.dto.CreateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.UpdateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class BrandService {

    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_SUSPENDED = "SUSPENDED";

    private final BrandRepository brandRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public BrandService(
            BrandRepository brandRepository,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.brandRepository = brandRepository;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<BrandResponse> listBrands(AuthenticatedUser actor) {
        if (actor.isPlatformAdmin()) {
            return brandRepository.findAllByOrderByBrandIdAsc().stream()
                    .map(BrandResponse::from)
                    .toList();
        }
        if (actor.brandId() == null) {
            return List.of();
        }
        return brandRepository.findById(actor.brandId())
                .map(brand -> List.of(BrandResponse.from(brand)))
                .orElseGet(List::of);
    }

    @Transactional(readOnly = true)
    public BrandResponse getBrand(AuthenticatedUser actor, Long brandId) {
        if (!actor.isPlatformAdmin() && !Objects.equals(actor.brandId(), brandId)) {
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Access to brand outside your tenant is forbidden");
        }
        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));
        return BrandResponse.from(brand);
    }

    @Transactional
    public BrandResponse createBrand(AuthenticatedUser actor, CreateBrandRequest request) {
        if (!actor.isPlatformAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only Platform Super Admin can create brands");
        }
        String trimmedName = request.name().trim();
        if (brandRepository.existsByNameIgnoreCase(trimmedName)) {
            throw ApiException.conflict("BRAND_NAME_EXISTS", "A brand with this name already exists");
        }

        Brand brand = new Brand();
        brand.setName(trimmedName);
        brand.setLogoUrl(trimToNull(request.logoUrl()));
        brand.setDescription(trimToNull(request.description()));
        brand.setStatus(STATUS_ACTIVE);
        brand.setCreatedAt(Instant.now(clock));

        Brand saved = brandRepository.save(brand);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("name", saved.getName());
        after.put("logoUrl", saved.getLogoUrl());
        after.put("description", saved.getDescription());
        after.put("status", saved.getStatus());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "CREATE_BRAND",
                "BRAND",
                saved.getBrandId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                after,
                "Created brand"
        ));

        return BrandResponse.from(saved);
    }

    @Transactional
    public BrandResponse updateBrand(AuthenticatedUser actor, Long brandId, UpdateBrandRequest request) {
        boolean allowed = actor.isPlatformAdmin()
                || (actor.hasRole(Roles.BRAND_ADMIN) && Objects.equals(actor.brandId(), brandId));
        if (!allowed) {
            throw ApiException.forbidden("FORBIDDEN", "Not authorized to update this brand");
        }

        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));

        String trimmedName = request.name().trim();
        if (!trimmedName.equalsIgnoreCase(brand.getName()) && brandRepository.existsByNameIgnoreCase(trimmedName)) {
            throw ApiException.conflict("BRAND_NAME_EXISTS", "A brand with this name already exists");
        }

        Map<String, Object> before = new LinkedHashMap<>();
        before.put("name", brand.getName());
        before.put("logoUrl", brand.getLogoUrl());
        before.put("description", brand.getDescription());

        brand.setName(trimmedName);
        brand.setLogoUrl(trimToNull(request.logoUrl()));
        brand.setDescription(trimToNull(request.description()));

        Brand saved = brandRepository.save(brand);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("name", saved.getName());
        after.put("logoUrl", saved.getLogoUrl());
        after.put("description", saved.getDescription());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "UPDATE_BRAND",
                "BRAND",
                saved.getBrandId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                after,
                "Updated brand details"
        ));

        return BrandResponse.from(saved);
    }

    @Transactional
    public BrandResponse activateBrand(AuthenticatedUser actor, Long brandId) {
        return transitionStatus(actor, brandId, STATUS_ACTIVE, "ACTIVATE_BRAND", "Activated brand");
    }

    @Transactional
    public BrandResponse suspendBrand(AuthenticatedUser actor, Long brandId) {
        return transitionStatus(actor, brandId, STATUS_SUSPENDED, "SUSPEND_BRAND", "Suspended brand");
    }

    private BrandResponse transitionStatus(
            AuthenticatedUser actor,
            Long brandId,
            String targetStatus,
            String action,
            String reason
    ) {
        if (!actor.isPlatformAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only Platform Super Admin can change brand status");
        }
        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));

        String previousStatus = brand.getStatus();
        brand.setStatus(targetStatus);
        Brand saved = brandRepository.save(brand);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                action,
                "BRAND",
                saved.getBrandId(),
                null,
                "API",
                STATUS_SUSPENDED.equals(targetStatus) ? AuditEntry.SEVERITY_WARNING : AuditEntry.SEVERITY_INFO,
                Map.of("status", previousStatus),
                Map.of("status", saved.getStatus()),
                reason
        ));

        return BrandResponse.from(saved);
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
