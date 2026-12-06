package vn.edu.uth.scentstation.domain.catalog.dto;

import vn.edu.uth.scentstation.domain.catalog.entity.Location;

public record LocationResponse(
        Long locationId,
        Long brandId,
        String name,
        String address,
        String status
) {

    public static LocationResponse from(Location location) {
        return new LocationResponse(
                location.getLocationId(),
                location.getBrandId(),
                location.getName(),
                location.getAddress(),
                location.getStatus()
        );
    }
}
