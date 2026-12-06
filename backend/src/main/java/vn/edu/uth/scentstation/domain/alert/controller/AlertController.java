package vn.edu.uth.scentstation.domain.alert.controller;

import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.alert.dto.AcknowledgeAlertRequest;
import vn.edu.uth.scentstation.domain.alert.dto.AlertResponse;
import vn.edu.uth.scentstation.domain.alert.dto.IncidentResponse;
import vn.edu.uth.scentstation.domain.alert.dto.NotificationResponse;
import vn.edu.uth.scentstation.domain.alert.service.AlertService;

import java.util.List;

@RestController
@RequestMapping("/api/alerts")
public class AlertController {

    private final AlertService alertService;

    public AlertController(AlertService alertService) {
        this.alertService = alertService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','INVENTORY_STAFF','VIEWER')")
    public List<AlertResponse> listAlerts(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) String alertType,
            @RequestParam(required = false) Long machineId
    ) {
        return alertService.listAlerts(status, severity, alertType, machineId);
    }

    @PatchMapping("/{id}/acknowledge")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','INVENTORY_STAFF')")
    public AlertResponse acknowledge(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) AcknowledgeAlertRequest request
    ) {
        return alertService.acknowledge(id, request != null ? request.note() : null);
    }

    @PatchMapping("/{id}/assign")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")
    public AlertResponse assign(
            @PathVariable Long id,
            @Valid @RequestBody AcknowledgeAlertRequest request
    ) {
        return alertService.assign(id, request.assignedTo());
    }

    @PatchMapping("/{id}/resolve")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public AlertResponse resolve(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) AcknowledgeAlertRequest request
    ) {
        String resolution = request != null
                ? (request.resolution() != null ? request.resolution() : request.note())
                : null;
        return alertService.resolve(id, resolution);
    }

    @PatchMapping("/{id}/reopen")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public AlertResponse reopen(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) AcknowledgeAlertRequest request
    ) {
        String reason = request != null
                ? (request.reason() != null ? request.reason() : request.note())
                : null;
        return alertService.reopen(id, reason);
    }

    @GetMapping("/incidents")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','VIEWER')")
    public List<IncidentResponse> listIncidents() {
        return alertService.listIncidents();
    }

    @GetMapping("/notifications")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','INVENTORY_STAFF','VIEWER')")
    public List<NotificationResponse> listNotifications() {
        return alertService.listNotifications();
    }
}
