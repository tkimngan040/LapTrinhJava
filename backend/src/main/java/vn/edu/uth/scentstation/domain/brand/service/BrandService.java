package vn.edu.uth.scentstation.domain.brand.service;

<<<<<<< HEAD
import org.springframework.beans.factory.ObjectProvider;
=======
>>>>>>> rewrite-main
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
<<<<<<< HEAD
import vn.edu.uth.scentstation.domain.brand.dto.BrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
=======
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
import vn.edu.uth.scentstation.domain.brand.dto.CreateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.UpdateBrandRequest;
>>>>>>> rewrite-main
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;

import java.time.Clock;
import java.time.Instant;
<<<<<<< HEAD
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
=======
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
>>>>>>> rewrite-main

@Service
public class BrandService {

<<<<<<< HEAD
    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_SUSPENDED = "SUSPENDED";

    private final BrandRepository brandRepository;
    private final Clock clock;
    private final ObjectProvider<AuditWriter> auditWriterProvider;

    public BrandService(
            BrandRepository brandRepository,
            Clock clock,
            ObjectProvider<AuditWriter> auditWriterProvider
    ) {
        this.brandRepository = brandRepository;
        this.clock = clock;
        this.auditWriterProvider = auditWriterProvider;
=======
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
>>>>>>> rewrite-main
    }

    @Transactional(readOnly = true)
    public List<BrandResponse> listBrands(AuthenticatedUser actor) {
<<<<<<< HEAD
        requirePlatformAdmin(actor);
        return brandRepository.findAll().stream()
                .sorted(Comparator.comparing(Brand::getBrandId, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(BrandResponse::from)
                .toList();
=======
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
>>>>>>> rewrite-main
    }

    @Transactional(readOnly = true)
    public BrandResponse getBrand(AuthenticatedUser actor, Long brandId) {
<<<<<<< HEAD
        if (!actor.isPlatformAdmin()) {
            if (actor.brandId() == null || !actor.brandId().equals(brandId)) {
                throw ApiException.notFound("BRAND_NOT_FOUND", "Brand not found");
            }
=======
        if (!actor.isPlatformAdmin() && !Objects.equals(actor.brandId(), brandId)) {
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Access to brand outside your tenant is forbidden");
>>>>>>> rewrite-main
        }
        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));
        return BrandResponse.from(brand);
    }

    @Transactional
<<<<<<< HEAD
    public BrandResponse createBrand(AuthenticatedUser actor, BrandRequest request) {
        requirePlatformAdmin(actor);
        String name = normalizeName(request.name());
        brandRepository.findByName(name).ifPresent(existing -> {
            throw ApiException.conflict("BRAND_NAME_EXISTS", "Brand name already exists");
        });

        Brand brand = new Brand();
        brand.setName(name);
        brand.setLogoUrl(normalizeOptional(request.logoUrl()));
        brand.setDescription(normalizeOptional(request.description()));
=======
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
>>>>>>> rewrite-main
        brand.setStatus(STATUS_ACTIVE);
        brand.setCreatedAt(Instant.now(clock));

        Brand saved = brandRepository.save(brand);
<<<<<<< HEAD
        writeAudit(actor, saved.getBrandId(), "BRAND_CREATE", saved.getBrandId(), null, snapshot(saved));
=======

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

>>>>>>> rewrite-main
        return BrandResponse.from(saved);
    }

    @Transactional
<<<<<<< HEAD
    public BrandResponse updateBrand(AuthenticatedUser actor, Long brandId, BrandRequest request) {
        if (!actor.isPlatformAdmin()) {
            if (!actor.hasRole(Roles.BRAND_ADMIN)) {
                throw ApiException.forbidden("FORBIDDEN", "Insufficient role to update brand");
            }
            if (actor.brandId() == null || !actor.brandId().equals(brandId)) {
                throw ApiException.notFound("BRAND_NOT_FOUND", "Brand not found");
            }
=======
    public BrandResponse updateBrand(AuthenticatedUser actor, Long brandId, UpdateBrandRequest request) {
        boolean allowed = actor.isPlatformAdmin()
                || (actor.hasRole(Roles.BRAND_ADMIN) && Objects.equals(actor.brandId(), brandId));
        if (!allowed) {
            throw ApiException.forbidden("FORBIDDEN", "Not authorized to update this brand");
>>>>>>> rewrite-main
        }

        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));

<<<<<<< HEAD
        Map<String, Object> before = snapshot(brand);
        String name = normalizeName(request.name());
        brandRepository.findByName(name)
                .filter(existing -> !existing.getBrandId().equals(brandId))
                .ifPresent(existing -> {
                    throw ApiException.conflict("BRAND_NAME_EXISTS", "Brand name already exists");
                });

        brand.setName(name);
        if (request.logoUrl() != null) {
            brand.setLogoUrl(normalizeOptional(request.logoUrl()));
        }
        if (request.description() != null) {
            brand.setDescription(normalizeOptional(request.description()));
        }

        Brand saved = brandRepository.save(brand);
        writeAudit(actor, saved.getBrandId(), "BRAND_UPDATE", saved.getBrandId(), before, snapshot(saved));
=======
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

>>>>>>> rewrite-main
        return BrandResponse.from(saved);
    }

    @Transactional
    public BrandResponse activateBrand(AuthenticatedUser actor, Long brandId) {
<<<<<<< HEAD
        requirePlatformAdmin(actor);
        return updateStatus(actor, brandId, STATUS_ACTIVE, "BRAND_ACTIVATE");
=======
        return transitionStatus(actor, brandId, STATUS_ACTIVE, "ACTIVATE_BRAND", "Activated brand");
>>>>>>> rewrite-main
    }

    @Transactional
    public BrandResponse suspendBrand(AuthenticatedUser actor, Long brandId) {
<<<<<<< HEAD
        requirePlatformAdmin(actor);
        return updateStatus(actor, brandId, STATUS_SUSPENDED, "BRAND_SUSPEND");
    }

    private BrandResponse updateStatus(AuthenticatedUser actor, Long brandId, String targetStatus, String action) {
        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));
        Map<String, Object> before = snapshot(brand);
        brand.setStatus(targetStatus);
        Brand saved = brandRepository.save(brand);
        writeAudit(actor, saved.getBrandId(), action, saved.getBrandId(), before, snapshot(saved));
        return BrandResponse.from(saved);
    }

    private void requirePlatformAdmin(AuthenticatedUser actor) {
        if (!actor.isPlatformAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only Platform Super Administrator can perform this action");
        }
    }

    private String normalizeName(String raw) {
        if (raw == null || raw.isBlank()) {
            throw ApiException.badRequest("INVALID_BRAND_NAME", "Brand name is required");
        }
        return raw.trim();
    }

    private String normalizeOptional(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Map<String, Object> snapshot(Brand brand) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", brand.getBrandId());
        map.put("name", brand.getName());
        map.put("logoUrl", brand.getLogoUrl());
        map.put("description", brand.getDescription());
        map.put("status", brand.getStatus());
        return map;
    }

    private void writeAudit(
            AuthenticatedUser actor,
            Long brandId,
            String action,
            Long targetId,
            Map<String, Object> before,
            Map<String, Object> after
    ) {
        AuditWriter writer = auditWriterProvider != null ? auditWriterProvider.getIfAvailable() : null;
        if (writer != null) {
            writer.write(new AuditEntry(
                    actor.userId(),
                    actor.email(),
                    brandId,
                    action,
                    "BRAND",
                    targetId,
                    null,
                    "API",
                    AuditEntry.SEVERITY_INFO,
                    before,
                    after,
                    null
            ));
        }
    }
=======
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
>>>>>>> rewrite-main
}
