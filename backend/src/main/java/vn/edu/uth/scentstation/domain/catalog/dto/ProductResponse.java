package vn.edu.uth.scentstation.domain.catalog.dto;

import vn.edu.uth.scentstation.domain.catalog.entity.Product;

import java.math.BigDecimal;

public record ProductResponse(
        Long productId,
        Long brandId,
        String name,
        String description,
        String imageUrl,
        String fragranceNotes,
        BigDecimal pricePerSpray,
        String status
) {

    public static ProductResponse from(Product product) {
        return new ProductResponse(
                product.getProductId(),
                product.getBrandId(),
                product.getName(),
                product.getDescription(),
                product.getImageUrl(),
                product.getFragranceNotes(),
                product.getPricePerSpray(),
                product.getStatus()
        );
    }
}
