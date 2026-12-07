package vn.edu.uth.scentstation.domain.catalog;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateProductRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.ProductResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.UpdateProductRequest;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.domain.catalog.service.ProductService;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private AuditWriter auditWriter;

    private ProductService productService;

    private final AuthenticatedUser brandAAdmin = new AuthenticatedUser(
            10L, 100L, "admin@brand-a.local", "Brand A Admin", 0, Set.of(Roles.BRAND_ADMIN)
    );
    private final AuthenticatedUser platformAdmin = new AuthenticatedUser(
            1L, null, "admin@scentstation.local", "Platform Admin", 0, Set.of(Roles.PLATFORM_SUPER_ADMIN)
    );

    @BeforeEach
    void setUp() {
        productService = new ProductService(productRepository, auditWriter);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void createAndReadProductWithinBrandWritesAudit() {
        TenantContext.set(brandAAdmin);
        when(productRepository.save(any(Product.class))).thenAnswer(inv -> {
            Product p = inv.getArgument(0);
            p.setProductId(501L);
            return p;
        });

        CreateProductRequest request = new CreateProductRequest(
                null,
                "Midnight Oud",
                "Warm woody scent",
                "https://cdn.example.com/oud.jpg",
                "Oud, Amber, Cedar",
                new BigDecimal("15000.00"),
                null
        );

        ProductResponse created = productService.createProduct(request);

        assertThat(created.productId()).isEqualTo(501L);
        assertThat(created.brandId()).isEqualTo(100L);
        assertThat(created.name()).isEqualTo("Midnight Oud");
        assertThat(created.pricePerSpray()).isEqualByComparingTo("15000.00");
        assertThat(created.status()).isEqualTo("ACTIVE");

        ArgumentCaptor<AuditEntry> auditCaptor = ArgumentCaptor.forClass(AuditEntry.class);
        verify(auditWriter).write(auditCaptor.capture());
        assertThat(auditCaptor.getValue().action()).isEqualTo("PRODUCT_CREATED");
        assertThat(auditCaptor.getValue().brandId()).isEqualTo(100L);
        assertThat(auditCaptor.getValue().targetId()).isEqualTo(501L);
    }

    @Test
    void updateProductStatusAndPriceSucceedForValidValues() {
        TenantContext.set(brandAAdmin);
        Product existing = buildProduct(501L, 100L, "Midnight Oud", new BigDecimal("15000.00"), "ACTIVE");
        when(productRepository.findById(501L)).thenReturn(Optional.of(existing));
        when(productRepository.save(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));

        ProductResponse updated = productService.updateProduct(
                501L,
                new UpdateProductRequest(
                        "Midnight Oud Intense",
                        "Richer woody scent",
                        null,
                        "Oud, Leather",
                        new BigDecimal("18000.00"),
                        "INACTIVE"
                )
        );
        assertThat(updated.name()).isEqualTo("Midnight Oud Intense");
        assertThat(updated.pricePerSpray()).isEqualByComparingTo("18000.00");
        assertThat(updated.status()).isEqualTo("INACTIVE");

        ProductResponse discontinued = productService.updateProductStatus(501L, "DISCONTINUED");
        assertThat(discontinued.status()).isEqualTo("DISCONTINUED");

        ProductResponse repriced = productService.updateProductPrice(501L, new BigDecimal("22500.50"));
        assertThat(repriced.pricePerSpray()).isEqualByComparingTo("22500.50");
    }

    @Test
    void rejectsNegativePriceAndInvalidStatus() {
        TenantContext.set(brandAAdmin);
        Product existing = buildProduct(501L, 100L, "Midnight Oud", new BigDecimal("15000.00"), "ACTIVE");
        when(productRepository.findById(501L)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> productService.createProduct(new CreateProductRequest(
                null, "Bad Price", null, null, null, new BigDecimal("-1.00"), "ACTIVE"
        )))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(apiEx.getCode()).isEqualTo("INVALID_PRICE");
                });

        assertThatThrownBy(() -> productService.updateProductPrice(501L, new BigDecimal("-0.01")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(apiEx.getCode()).isEqualTo("INVALID_PRICE");
                });

        assertThatThrownBy(() -> productService.updateProductStatus(501L, "DRAFT"))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(apiEx.getCode()).isEqualTo("INVALID_PRODUCT_STATUS");
                });

        verify(productRepository, never()).save(any(Product.class));
    }

    @Test
    void enforcesStrictTenantIsolationBetweenBrands() {
        TenantContext.set(brandAAdmin);
        Product brandBProduct = buildProduct(601L, 200L, "Brand B Scent", new BigDecimal("12000.00"), "ACTIVE");
        when(productRepository.findById(601L)).thenReturn(Optional.of(brandBProduct));

        assertThatThrownBy(() -> productService.getProduct(601L))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        assertThatThrownBy(() -> productService.listProducts(200L, null, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        assertThatThrownBy(() -> productService.createProduct(new CreateProductRequest(
                200L, "Cross Tenant", null, null, null, new BigDecimal("10000.00"), "ACTIVE"
        )))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        assertThatThrownBy(() -> productService.updateProductPrice(601L, new BigDecimal("9999.00")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("TENANT_ACCESS_DENIED");
                });

        // Platform admin can list across brands
        TenantContext.set(platformAdmin);
        when(productRepository.findAllByOrderByProductIdAsc()).thenReturn(List.of(brandBProduct));
        List<ProductResponse> all = productService.listProducts(null, null, null);
        assertThat(all).hasSize(1);
        assertThat(all.get(0).productId()).isEqualTo(601L);
    }

    private Product buildProduct(Long id, Long brandId, String name, BigDecimal price, String status) {
        Product product = new Product();
        product.setProductId(id);
        product.setBrandId(brandId);
        product.setName(name);
        product.setPricePerSpray(price);
        product.setStatus(status);
        return product;
    }
}
