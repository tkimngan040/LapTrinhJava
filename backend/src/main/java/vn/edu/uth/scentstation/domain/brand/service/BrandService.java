package vn.edu.uth.scentstation.domain.brand.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.dto.BrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class BrandService {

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
    }

    @Transactional(readOnly = true)
    public List<BrandResponse> listBrands(AuthenticatedUser actor) {
        requirePlatformAdmin(actor);
        return brandRepository.findAll().stream()
                .sorted(Comparator.comparing(Brand::getBrandId, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(BrandResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public BrandResponse getBrand(AuthenticatedUser actor, Long brandId) {
        if (!actor.isPlatformAdmin()) {
            if (actor.brandId() == null || !actor.brandId().equals(brandId)) {
                throw ApiException.notFound("BRAND_NOT_FOUND", "Brand not found");
            }
        }
        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));
        return BrandResponse.from(brand);
    }

    @Transactional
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
        brand.setStatus(STATUS_ACTIVE);
        brand.setCreatedAt(Instant.now(clock));

        Brand saved = brandRepository.save(brand);
        writeAudit(actor, saved.getBrandId(), "BRAND_CREATE", saved.getBrandId(), null, snapshot(saved));
        return BrandResponse.from(saved);
    }

    @Transactional
    public BrandResponse updateBrand(AuthenticatedUser actor, Long brandId, BrandRequest request) {
        if (!actor.isPlatformAdmin()) {
            if (!actor.hasRole(Roles.BRAND_ADMIN)) {
                throw ApiException.forbidden("FORBIDDEN", "Insufficient role to update brand");
            }
            if (actor.brandId() == null || !actor.brandId().equals(brandId)) {
                throw ApiException.notFound("BRAND_NOT_FOUND", "Brand not found");
            }
        }

        Brand brand = brandRepository.findById(brandId)
                .orElseThrow(() -> ApiException.notFound("BRAND_NOT_FOUND", "Brand not found"));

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
        return BrandResponse.from(saved);
    }

    @Transactional
    public BrandResponse activateBrand(AuthenticatedUser actor, Long brandId) {
        requirePlatformAdmin(actor);
        return updateStatus(actor, brandId, STATUS_ACTIVE, "BRAND_ACTIVATE");
    }

    @Transactional
    public BrandResponse suspendBrand(AuthenticatedUser actor, Long brandId) {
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
}
