package vn.edu.uth.scentstation.domain.brand.dto;

import vn.edu.uth.scentstation.domain.brand.entity.Brand;

import java.time.Instant;

public record BrandResponse(
<<<<<<< HEAD
        Long id,
=======
        Long brandId,
>>>>>>> rewrite-main
        String name,
        String logoUrl,
        String description,
        String status,
        Instant createdAt
) {

    public static BrandResponse from(Brand brand) {
        return new BrandResponse(
                brand.getBrandId(),
                brand.getName(),
                brand.getLogoUrl(),
                brand.getDescription(),
                brand.getStatus(),
                brand.getCreatedAt()
        );
    }
}
