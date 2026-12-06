package vn.edu.uth.scentstation.domain.brand.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
<<<<<<< HEAD
=======
import org.springframework.http.ResponseEntity;
>>>>>>> rewrite-main
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
<<<<<<< HEAD
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.brand.dto.BrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
=======
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
import vn.edu.uth.scentstation.domain.brand.dto.CreateBrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.UpdateBrandRequest;
>>>>>>> rewrite-main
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
<<<<<<< HEAD
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public List<BrandResponse> listBrands() {
        return brandService.listBrands(TenantContext.requireUser());
=======
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<BrandResponse>> listBrands() {
        return ResponseEntity.ok(brandService.listBrands(TenantContext.requireUser()));
    }

    @PostMapping
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<BrandResponse> createBrand(@Valid @RequestBody CreateBrandRequest request) {
        BrandResponse created = brandService.createBrand(TenantContext.requireUser(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
>>>>>>> rewrite-main
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
<<<<<<< HEAD
    public BrandResponse getBrand(@PathVariable Long id) {
        return brandService.getBrand(TenantContext.requireUser(), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public BrandResponse createBrand(@Valid @RequestBody BrandRequest request) {
        return brandService.createBrand(TenantContext.requireUser(), request);
=======
    public ResponseEntity<BrandResponse> getBrand(@PathVariable("id") Long id) {
        return ResponseEntity.ok(brandService.getBrand(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
<<<<<<< HEAD
    public BrandResponse updateBrand(@PathVariable Long id, @Valid @RequestBody BrandRequest request) {
        return brandService.updateBrand(TenantContext.requireUser(), id, request);
=======
    public ResponseEntity<BrandResponse> updateBrand(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateBrandRequest request
    ) {
        return ResponseEntity.ok(brandService.updateBrand(TenantContext.requireUser(), id, request));
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/activate")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
<<<<<<< HEAD
    public BrandResponse activateBrand(@PathVariable Long id) {
        return brandService.activateBrand(TenantContext.requireUser(), id);
=======
    public ResponseEntity<BrandResponse> activateBrand(@PathVariable("id") Long id) {
        return ResponseEntity.ok(brandService.activateBrand(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }

    @PatchMapping("/{id}/suspend")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
<<<<<<< HEAD
    public BrandResponse suspendBrand(@PathVariable Long id) {
        return brandService.suspendBrand(TenantContext.requireUser(), id);
=======
    public ResponseEntity<BrandResponse> suspendBrand(@PathVariable("id") Long id) {
        return ResponseEntity.ok(brandService.suspendBrand(TenantContext.requireUser(), id));
>>>>>>> rewrite-main
    }
}
