package vn.edu.uth.scentstation.domain.catalog.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateLocationRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.LocationResponse;
import vn.edu.uth.scentstation.domain.catalog.entity.Location;
import vn.edu.uth.scentstation.domain.catalog.repository.LocationRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class LocationService {

    public static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "INACTIVE");

    private final LocationRepository locationRepository;
    private final AuditWriter auditWriter;

    public LocationService(LocationRepository locationRepository, AuditWriter auditWriter) {
        this.locationRepository = locationRepository;
        this.auditWriter = auditWriter;
    }

    @Transactional(readOnly = true)
    public List<LocationResponse> listLocations(Long brandIdFilter) {
        AuthenticatedUser actor = TenantContext.requireUser();
        List<Location> locations;
        if (actor.isPlatformAdmin()) {
            locations = brandIdFilter != null
                    ? locationRepository.findByBrandIdOrderByLocationIdAsc(brandIdFilter)
                    : locationRepository.findAllByOrderByLocationIdAsc();
        } else {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (brandIdFilter != null && !brandIdFilter.equals(tenantBrandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access locations of another brand");
            }
            locations = locationRepository.findByBrandIdOrderByLocationIdAsc(tenantBrandId);
        }
        return locations.stream().map(LocationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public LocationResponse getLocation(Long locationId) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> ApiException.notFound("LOCATION_NOT_FOUND", "Location not found: " + locationId));
        if (!actor.isPlatformAdmin()) {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (!tenantBrandId.equals(location.getBrandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access location of another brand");
            }
        }
        return LocationResponse.from(location);
    }

    @Transactional
    public LocationResponse createLocation(CreateLocationRequest request) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Long targetBrandId = resolveTargetBrandId(actor, request.brandId());
        if (request.name() == null || request.name().isBlank()) {
            throw ApiException.badRequest("INVALID_NAME", "Location name is required");
        }
        String status = request.status() != null && !request.status().isBlank()
                ? normalizeStatus(request.status())
                : "ACTIVE";

        Location location = new Location();
        location.setBrandId(targetBrandId);
        location.setName(request.name().trim());
        location.setAddress(trimToNull(request.address()));
        location.setStatus(status);

        Location saved = locationRepository.save(location);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("locationId", saved.getLocationId());
        after.put("brandId", saved.getBrandId());
        after.put("name", saved.getName());
        after.put("status", saved.getStatus());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "LOCATION_CREATED",
                "LOCATION",
                saved.getLocationId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                after,
                null
        ));

        return LocationResponse.from(saved);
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
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot create location for another brand");
        }
        return tenantBrandId;
    }

    private Long requireTenantBrandId(AuthenticatedUser actor) {
        if (actor.brandId() == null) {
            throw ApiException.forbidden("TENANT_REQUIRED", "User is not associated with a brand");
        }
        return actor.brandId();
    }

    private String normalizeStatus(String rawStatus) {
        String normalized = rawStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(normalized)) {
            throw ApiException.badRequest("INVALID_LOCATION_STATUS", "Location status must be ACTIVE or INACTIVE");
        }
        return normalized;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
