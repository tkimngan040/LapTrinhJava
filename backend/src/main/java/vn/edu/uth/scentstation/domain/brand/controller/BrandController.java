package vn.edu.uth.scentstation.domain.brand.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
import vn.edu.uth.scentstation.domain.brand.dto.CreateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.UpdateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.service.BrandService;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.List;

@RestController
@RequestMapping("/api/brands")
public class BrandController {

    private final BrandService brandService;

    public BrandController(BrandService brandService) {
        this.brandService = brandService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<BrandResponse>> listBrands() {
        return ResponseEntity.ok(brandService.listBrands(TenantContext.requireUser()));
    }

    @PostMapping
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<BrandResponse> createBrand(@Valid @RequestBody CreateBrandRequest request) {
        BrandResponse created = brandService.createBrand(TenantContext.requireUser(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<BrandResponse> getBrand(@PathVariable("id") Long id) {
        return ResponseEntity.ok(brandService.getBrand(TenantContext.requireUser(), id));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public ResponseEntity<BrandResponse> updateBrand(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateBrandRequest request
    ) {
        return ResponseEntity.ok(brandService.updateBrand(TenantContext.requireUser(), id, request));
    }

    @PatchMapping("/{id}/activate")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<BrandResponse> activateBrand(@PathVariable("id") Long id) {
        return ResponseEntity.ok(brandService.activateBrand(TenantContext.requireUser(), id));
    }

    @PatchMapping("/{id}/suspend")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<BrandResponse> suspendBrand(@PathVariable("id") Long id) {
        return ResponseEntity.ok(brandService.suspendBrand(TenantContext.requireUser(), id));
    }
}
