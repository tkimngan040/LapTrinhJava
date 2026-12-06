package vn.edu.uth.scentstation.domain.maintenance.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.maintenance.dto.CreateTicketRequest;
import vn.edu.uth.scentstation.domain.maintenance.dto.TaskResponse;
import vn.edu.uth.scentstation.domain.maintenance.dto.TicketResponse;
import vn.edu.uth.scentstation.domain.maintenance.dto.UpdateTicketStatusRequest;
import vn.edu.uth.scentstation.domain.maintenance.service.MaintenanceService;

import java.util.List;

@RestController
@RequestMapping("/api/maintenance")
public class MaintenanceController {

    private final MaintenanceService maintenanceService;

    public MaintenanceController(MaintenanceService maintenanceService) {
        this.maintenanceService = maintenanceService;
    }

    @GetMapping("/tickets")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','VIEWER')")
    public List<TicketResponse> listTickets(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long machineId,
            @RequestParam(required = false) Long assignedTo
    ) {
        return maintenanceService.listTickets(status, machineId, assignedTo);
    }

    @PostMapping("/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public TicketResponse createTicket(@Valid @RequestBody CreateTicketRequest request) {
        return maintenanceService.createTicket(request);
    }

    @GetMapping("/tickets/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','VIEWER')")
    public TicketResponse getTicket(@PathVariable Long id) {
        return maintenanceService.getTicket(id);
    }

    @PatchMapping("/tickets/{id}/assign")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")
    public TicketResponse assignTicket(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTicketStatusRequest request
    ) {
        return maintenanceService.assignTicket(id, request.assignedTo());
    }

    @PatchMapping("/tickets/{id}/repair")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public TicketResponse recordRepair(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTicketStatusRequest request
    ) {
        return maintenanceService.recordRepair(id, request);
    }

    @PatchMapping("/tickets/{id}/status")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public TicketResponse updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateTicketStatusRequest request
    ) {
        return maintenanceService.updateStatus(id, request);
    }

    @PostMapping("/tickets/{id}/start")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public TicketResponse startTicket(@PathVariable Long id) {
        return maintenanceService.startTicket(id);
    }

    @PostMapping("/tickets/{id}/test")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public TicketResponse triggerDiagnosticTest(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) UpdateTicketStatusRequest request
    ) {
        return maintenanceService.triggerDiagnosticTest(id, request != null ? request.slotId() : null);
    }

    @PostMapping("/tickets/{id}/close")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public TicketResponse closeTicket(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) UpdateTicketStatusRequest request
    ) {
        return maintenanceService.closeTicket(id, request != null ? request.note() : null);
    }

    @GetMapping("/tickets/{id}/tasks")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','VIEWER')")
    public List<TaskResponse> listTasks(@PathVariable Long id) {
        return maintenanceService.listTasks(id);
    }

    @PatchMapping("/tickets/{id}/tasks/{taskId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")
    public TaskResponse updateTaskStatus(
            @PathVariable Long id,
            @PathVariable Long taskId,
            @Valid @RequestBody UpdateTicketStatusRequest request
    ) {
        return maintenanceService.updateTaskStatus(id, taskId, request.status(), request.note());
    }
}
