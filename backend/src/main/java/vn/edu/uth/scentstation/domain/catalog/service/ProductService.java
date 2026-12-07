package vn.edu.uth.scentstation.domain.catalog.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateProductRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.ProductResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.UpdateProductRequest;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class ProductService {

    public static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "INACTIVE", "DISCONTINUED");

    private final ProductRepository productRepository;
    private final AuditWriter auditWriter;

    public ProductService(ProductRepository productRepository, AuditWriter auditWriter) {
        this.productRepository = productRepository;
        this.auditWriter = auditWriter;
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> listProducts(Long brandIdFilter, String statusFilter, String search) {
        AuthenticatedUser actor = TenantContext.requireUser();
        List<Product> products;
        if (actor.isPlatformAdmin()) {
            products = brandIdFilter != null
                    ? productRepository.findByBrandIdOrderByProductIdAsc(brandIdFilter)
                    : productRepository.findAllByOrderByProductIdAsc();
        } else {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (brandIdFilter != null && !brandIdFilter.equals(tenantBrandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access products of another brand");
            }
            products = productRepository.findByBrandIdOrderByProductIdAsc(tenantBrandId);
        }

        String normalizedStatus = (statusFilter != null && !statusFilter.isBlank())
                ? normalizeStatus(statusFilter)
                : null;
        String normalizedSearch = (search != null && !search.isBlank())
                ? search.trim().toLowerCase(Locale.ROOT)
                : null;

        return products.stream()
                .filter(p -> normalizedStatus == null || normalizedStatus.equals(p.getStatus()))
                .filter(p -> normalizedSearch == null || matchesSearch(p, normalizedSearch))
                .map(ProductResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public ProductResponse getProduct(Long productId) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Product product = findAndAuthorize(actor, productId);
        return ProductResponse.from(product);
    }

    @Transactional
    public ProductResponse createProduct(CreateProductRequest request) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Long targetBrandId = resolveTargetBrandId(actor, request.brandId());
        validateName(request.name());
        validatePrice(request.pricePerSpray());
        String status = request.status() != null && !request.status().isBlank()
                ? normalizeStatus(request.status())
                : "ACTIVE";

        Product product = new Product();
        product.setBrandId(targetBrandId);
        product.setName(request.name().trim());
        product.setDescription(trimToNull(request.description()));
        product.setImageUrl(trimToNull(request.imageUrl()));
        product.setFragranceNotes(trimToNull(request.fragranceNotes()));
        product.setPricePerSpray(request.pricePerSpray());
        product.setStatus(status);

        Product saved = productRepository.save(product);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "PRODUCT_CREATED",
                "PRODUCT",
                saved.getProductId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                snapshot(saved),
                null
        ));

        return ProductResponse.from(saved);
    }

    @Transactional
    public ProductResponse updateProduct(Long productId, UpdateProductRequest request) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Product product = findAndAuthorize(actor, productId);
        validateName(request.name());
        validatePrice(request.pricePerSpray());

        Map<String, Object> before = snapshot(product);

        product.setName(request.name().trim());
        product.setDescription(trimToNull(request.description()));
        product.setImageUrl(trimToNull(request.imageUrl()));
        product.setFragranceNotes(trimToNull(request.fragranceNotes()));
        product.setPricePerSpray(request.pricePerSpray());
        if (request.status() != null && !request.status().isBlank()) {
            product.setStatus(normalizeStatus(request.status()));
        }

        Product saved = productRepository.save(product);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "PRODUCT_UPDATED",
                "PRODUCT",
                saved.getProductId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                null
        ));

        return ProductResponse.from(saved);
    }

    @Transactional
    public ProductResponse updateProductStatus(Long productId, String rawStatus) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Product product = findAndAuthorize(actor, productId);
        String newStatus = normalizeStatus(rawStatus);

        Map<String, Object> before = Map.of("status", product.getStatus());
        product.setStatus(newStatus);
        Product saved = productRepository.save(product);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "PRODUCT_STATUS_UPDATED",
                "PRODUCT",
                saved.getProductId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                Map.of("status", saved.getStatus()),
                null
        ));

        return ProductResponse.from(saved);
    }

    @Transactional
    public ProductResponse updateProductPrice(Long productId, BigDecimal newPrice) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Product product = findAndAuthorize(actor, productId);
        validatePrice(newPrice);

        Map<String, Object> before = Map.of("pricePerSpray", product.getPricePerSpray());
        product.setPricePerSpray(newPrice);
        Product saved = productRepository.save(product);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "PRODUCT_PRICE_UPDATED",
                "PRODUCT",
                saved.getProductId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                Map.of("pricePerSpray", saved.getPricePerSpray()),
                null
        ));

        return ProductResponse.from(saved);
    }

    private Product findAndAuthorize(AuthenticatedUser actor, Long productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> ApiException.notFound("PRODUCT_NOT_FOUND", "Product not found: " + productId));
        if (!actor.isPlatformAdmin()) {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (!tenantBrandId.equals(product.getBrandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access product of another brand");
            }
        }
        return product;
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
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot create product for another brand");
        }
        return tenantBrandId;
    }

    private Long requireTenantBrandId(AuthenticatedUser actor) {
        if (actor.brandId() == null) {
            throw ApiException.forbidden("TENANT_REQUIRED", "User is not associated with a brand");
        }
        return actor.brandId();
    }

    private void validateName(String name) {
        if (name == null || name.isBlank()) {
            throw ApiException.badRequest("INVALID_NAME", "Product name is required");
        }
    }

    private void validatePrice(BigDecimal price) {
        if (price == null || price.compareTo(BigDecimal.ZERO) < 0) {
            throw ApiException.badRequest("INVALID_PRICE", "Price per spray must be >= 0");
        }
    }

    private String normalizeStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            throw ApiException.badRequest("INVALID_PRODUCT_STATUS", "Product status is required");
        }
        String normalized = rawStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(normalized)) {
            throw ApiException.badRequest(
                    "INVALID_PRODUCT_STATUS",
                    "Product status must be one of: ACTIVE, INACTIVE, DISCONTINUED"
            );
        }
        return normalized;
    }

    private boolean matchesSearch(Product product, String query) {
        if (product.getName() != null && product.getName().toLowerCase(Locale.ROOT).contains(query)) {
            return true;
        }
        if (product.getFragranceNotes() != null && product.getFragranceNotes().toLowerCase(Locale.ROOT).contains(query)) {
            return true;
        }
        return product.getDescription() != null && product.getDescription().toLowerCase(Locale.ROOT).contains(query);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Map<String, Object> snapshot(Product product) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("productId", product.getProductId());
        map.put("brandId", product.getBrandId());
        map.put("name", product.getName());
        map.put("pricePerSpray", product.getPricePerSpray());
        map.put("status", product.getStatus());
        return map;
    }
}
