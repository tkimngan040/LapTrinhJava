package vn.edu.uth.scentstation.domain.brand.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.brand.dto.BrandRequest;
import vn.edu.uth.scentstation.domain.brand.dto.BrandResponse;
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
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public List<BrandResponse> listBrands() {
        return brandService.listBrands(TenantContext.requireUser());
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public BrandResponse getBrand(@PathVariable Long id) {
        return brandService.getBrand(TenantContext.requireUser(), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public BrandResponse createBrand(@Valid @RequestBody BrandRequest request) {
        return brandService.createBrand(TenantContext.requireUser(), request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public BrandResponse updateBrand(@PathVariable Long id, @Valid @RequestBody BrandRequest request) {
        return brandService.updateBrand(TenantContext.requireUser(), id, request);
    }

    @PatchMapping("/{id}/activate")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public BrandResponse activateBrand(@PathVariable Long id) {
        return brandService.activateBrand(TenantContext.requireUser(), id);
    }

    @PatchMapping("/{id}/suspend")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public BrandResponse suspendBrand(@PathVariable Long id) {
        return brandService.suspendBrand(TenantContext.requireUser(), id);
    }
}
