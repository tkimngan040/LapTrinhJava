package vn.edu.uth.scentstation.domain.inventory.controller;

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
import vn.edu.uth.scentstation.domain.inventory.dto.BatchResponse;
import vn.edu.uth.scentstation.domain.inventory.dto.BottleResponse;
import vn.edu.uth.scentstation.domain.inventory.dto.CreateBatchRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.CreateBottleRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.MovementResponse;
import vn.edu.uth.scentstation.domain.inventory.dto.RecordMovementRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.RefillRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.StockLevelResponse;
import vn.edu.uth.scentstation.domain.inventory.service.InventoryService;
import vn.edu.uth.scentstation.domain.inventory.service.StockLevelService;

import java.util.List;

@RestController
@RequestMapping("/api/inventory")
public class InventoryController {

    private final InventoryService inventoryService;
    private final StockLevelService stockLevelService;

    public InventoryController(InventoryService inventoryService, StockLevelService stockLevelService) {
        this.inventoryService = inventoryService;
        this.stockLevelService = stockLevelService;
    }

    @GetMapping("/batches")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN','VIEWER')")
    public List<BatchResponse> listBatches() {
        return inventoryService.listBatches();
    }

    @PostMapping("/batches")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF')")
    public BatchResponse createBatch(@Valid @RequestBody CreateBatchRequest request) {
        return inventoryService.createBatch(request);
    }

    @GetMapping("/bottles")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN','VIEWER')")
    public List<BottleResponse> listBottles(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long productId,
            @RequestParam(required = false) Long slotId
    ) {
        return inventoryService.listBottles(status, productId, slotId);
    }

    @PostMapping("/bottles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF')")
    public BottleResponse createBottle(@Valid @RequestBody CreateBottleRequest request) {
        return inventoryService.createBottle(request);
    }

    @GetMapping("/movements")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN','VIEWER')")
    public List<MovementResponse> listMovements(@RequestParam(required = false) Long bottleId) {
        return inventoryService.listMovements(bottleId);
    }

    @GetMapping("/stock-levels")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN','VIEWER')")
    public List<StockLevelResponse> listStockLevels(
            @RequestParam(required = false) Long machineId,
            @RequestParam(defaultValue = "false") boolean lowStockOnly
    ) {
        return stockLevelService.listStockLevels(machineId, lowStockOnly);
    }

    @PostMapping("/slots/{id}/install")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN')")
    public BottleResponse installBottle(@PathVariable Long id, @Valid @RequestBody RefillRequest request) {
        return inventoryService.installBottle(id, request);
    }

    @PostMapping("/slots/{id}/refill")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN')")
    public BottleResponse refillSlot(@PathVariable Long id, @Valid @RequestBody RefillRequest request) {
        return inventoryService.refillSlot(id, request);
    }

    @PostMapping("/slots/{id}/replace")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN')")
    public BottleResponse replaceBottle(@PathVariable Long id, @Valid @RequestBody RefillRequest request) {
        return inventoryService.replaceBottle(id, request);
    }

    @PostMapping("/slots/{id}/remove")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF','TECHNICIAN')")
    public BottleResponse removeBottle(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) RefillRequest request
    ) {
        return inventoryService.removeBottle(id, request);
    }

    @PatchMapping("/bottles/{id}/adjust")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF')")
    public BottleResponse adjustBottle(
            @PathVariable Long id,
            @Valid @RequestBody RecordMovementRequest request
    ) {
        return inventoryService.adjustBottle(id, request);
    }

    @PatchMapping("/bottles/{id}/status")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF')")
    public BottleResponse updateBottleStatus(
            @PathVariable Long id,
            @Valid @RequestBody RecordMovementRequest request
    ) {
        return inventoryService.updateBottleStatus(id, request);
    }
}
