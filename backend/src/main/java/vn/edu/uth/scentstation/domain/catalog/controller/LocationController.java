package vn.edu.uth.scentstation.domain.catalog.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateLocationRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.LocationResponse;
import vn.edu.uth.scentstation.domain.catalog.service.LocationService;

import java.util.List;

@RestController
@RequestMapping("/api/locations")
public class LocationController {

    private final LocationService locationService;

    public LocationController(LocationService locationService) {
        this.locationService = locationService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<LocationResponse> listLocations(@RequestParam(required = false) Long brandId) {
        return locationService.listLocations(brandId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER')")
    public LocationResponse createLocation(@Valid @RequestBody CreateLocationRequest request) {
        return locationService.createLocation(request);
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public LocationResponse getLocation(@PathVariable Long id) {
        return locationService.getLocation(id);
    }
}
