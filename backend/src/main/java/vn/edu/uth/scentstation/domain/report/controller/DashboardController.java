package vn.edu.uth.scentstation.domain.report.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.report.dto.DashboardSummaryResponse;
import vn.edu.uth.scentstation.domain.report.service.DashboardService;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','INVENTORY_STAFF','VIEWER')")
    public DashboardSummaryResponse getSummary(
            @RequestParam(name = "brandId", required = false) Long brandId
    ) {
        return dashboardService.getSummary(brandId);
    }
}
