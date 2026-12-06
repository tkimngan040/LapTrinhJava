package vn.edu.uth.scentstation.domain.catalog.controller;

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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateMachineRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.MachineDetailResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.MachineResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.UpdateMachineRequest;
import vn.edu.uth.scentstation.domain.catalog.service.MachineService;

import java.util.List;

@RestController
@RequestMapping("/api/machines")
public class MachineController {

    private final MachineService machineService;

    public MachineController(MachineService machineService) {
        this.machineService = machineService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<MachineResponse> listMachines(@RequestParam(required = false) Long brandId) {
        return machineService.listMachines(brandId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER')")
    public MachineResponse createMachine(@Valid @RequestBody CreateMachineRequest request) {
        return machineService.createMachine(request);
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public MachineDetailResponse getMachine(@PathVariable Long id) {
        return machineService.getMachineDetail(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER', 'TECHNICIAN')")
    public MachineResponse updateMachine(
            @PathVariable Long id,
            @Valid @RequestBody UpdateMachineRequest request
    ) {
        return machineService.updateMachine(id, request);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER', 'TECHNICIAN')")
    public MachineResponse updateMachineStatus(
            @PathVariable Long id,
            @RequestBody UpdateMachineStatusRequest request
    ) {
        String status = request.operatingStatus() != null ? request.operatingStatus() : request.status();
        return machineService.updateMachineStatus(id, status);
    }

    public record UpdateMachineStatusRequest(String operatingStatus, String status) {
    }
}
