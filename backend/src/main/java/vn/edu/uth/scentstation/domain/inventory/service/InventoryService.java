package vn.edu.uth.scentstation.domain.inventory.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.common.contract.InventoryConsumption;
import vn.edu.uth.scentstation.domain.alert.service.AlertService;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.domain.inventory.dto.BatchResponse;
import vn.edu.uth.scentstation.domain.inventory.dto.BottleResponse;
import vn.edu.uth.scentstation.domain.inventory.dto.CreateBatchRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.CreateBottleRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.MovementResponse;
import vn.edu.uth.scentstation.domain.inventory.dto.RecordMovementRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.RefillRequest;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBatch;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBottle;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryMovement;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryBatchRepository;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryBottleRepository;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryMovementRepository;
import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;
import vn.edu.uth.scentstation.domain.order.repository.DispenseCommandRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

@Service
public class InventoryService implements InventoryConsumption {

    private static final int DEFAULT_LOW_STOCK_THRESHOLD_ML = 10;

    private static final Set<String> VALID_BOTTLE_STATUSES = Set.of(
            "AVAILABLE", "INSTALLED", "NEARLY_EMPTY", "EMPTY", "DAMAGED", "EXPIRED"
    );

    private final InventoryBatchRepository batchRepository;
    private final InventoryBottleRepository bottleRepository;
    private final InventoryMovementRepository movementRepository;
    private final DispenseCommandRepository dispenseCommandRepository;
    private final MachineSlotRepository machineSlotRepository;
    private final ProductRepository productRepository;
    private final AlertService alertService;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public InventoryService(
            InventoryBatchRepository batchRepository,
            InventoryBottleRepository bottleRepository,
            InventoryMovementRepository movementRepository,
            DispenseCommandRepository dispenseCommandRepository,
            MachineSlotRepository machineSlotRepository,
            ProductRepository productRepository,
            AlertService alertService,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.batchRepository = batchRepository;
        this.bottleRepository = bottleRepository;
        this.movementRepository = movementRepository;
        this.dispenseCommandRepository = dispenseCommandRepository;
        this.machineSlotRepository = machineSlotRepository;
        this.productRepository = productRepository;
        this.alertService = alertService;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void recordConfirmedSpray(Long dispenseCommandId) {
        if (dispenseCommandId == null) {
            throw ApiException.badRequest("dispenseCommandId is required");
        }
        if (movementRepository.existsByCommandId(dispenseCommandId)) {
            return;
        }

        DispenseCommand command = dispenseCommandRepository.findById(dispenseCommandId)
                .orElseThrow(() -> ApiException.notFound("COMMAND_NOT_FOUND",
                        "Dispense command not found: " + dispenseCommandId));

        if (Boolean.TRUE.equals(command.getInventoryApplied())) {
            return;
        }

        InventoryBottle bottle = bottleRepository.findBySlotId(command.getSlotId())
                .orElseThrow(() -> ApiException.conflict("NO_BOTTLE_INSTALLED",
                        "No bottle is installed in slot " + command.getSlotId()));

        int dose = command.getDoseMl() != null ? command.getDoseMl() : 1;
        if (dose <= 0) {
            throw ApiException.badRequest("INVALID_DOSE", "Dispense dose must be positive");
        }

        int before = bottle.getRemainingQuantityMl() != null ? bottle.getRemainingQuantityMl() : 0;
        if (before < dose) {
            throw ApiException.conflict("INSUFFICIENT_VOLUME",
                    "Bottle " + bottle.getBottleCode() + " has insufficient volume (" + before + " ml < " + dose + " ml)");
        }

        int after = before - dose;
        Optional<MachineSlot> slotOpt = machineSlotRepository.findById(command.getSlotId());
        int threshold = slotOpt
                .map(MachineSlot::getLowStockThreshold)
                .map(Number::intValue)
                .orElse(DEFAULT_LOW_STOCK_THRESHOLD_ML);

        String previousBottleStatus = bottle.getStatus();
        String newBottleStatus = computeInstalledBottleStatus(after, threshold);
        bottle.setRemainingQuantityMl(after);
        bottle.setStatus(newBottleStatus);
        bottleRepository.save(bottle);

        Long machineId = command.getMachineId();
        if (slotOpt.isPresent()) {
            MachineSlot slot = slotOpt.get();
            if (machineId == null) {
                machineId = slot.getMachineId();
            }
            slot.setStatus(computeSlotStatus(after, threshold));
            machineSlotRepository.save(slot);
        }

        command.setInventoryApplied(true);
        dispenseCommandRepository.save(command);

        String movementType = "DIAGNOSTIC".equalsIgnoreCase(command.getPurpose()) ? "DIAGNOSTIC" : "DISPENSE";
        Long brandId = bottle.getBrandId() != null ? bottle.getBrandId() : command.getBrandId();
        Instant now = Instant.now(clock);

        InventoryMovement movement = new InventoryMovement();
        movement.setBrandId(brandId);
        movement.setBottleId(bottle.getBottleId());
        movement.setPerformedBy(command.getRequestedBy());
        movement.setCommandId(dispenseCommandId);
        movement.setMovementType(movementType);
        movement.setQuantityMl(-dose);
        movement.setQuantityBeforeMl(before);
        movement.setQuantityAfterMl(after);
        movement.setReason("Confirmed " + movementType.toLowerCase(Locale.ROOT)
                + " command " + command.getCommandReference());
        movement.setCreatedAt(now);
        movement.setMachineId(machineId);
        movement.setSlotId(command.getSlotId());
        movementRepository.save(movement);

        if (after <= threshold && alertService != null && brandId != null && machineId != null) {
            alertService.raiseLowStockAlert(brandId, machineId, command.getSlotId(),
                    bottle.getBottleId(), after, threshold);
        }

        auditWriter.write(new AuditEntry(
                command.getRequestedBy(),
                command.getRequestedBy() != null ? "user:" + command.getRequestedBy() : "system:dispense",
                brandId,
                "INVENTORY_SPRAY_DEDUCTED",
                "INVENTORY_BOTTLE",
                bottle.getBottleId(),
                machineId,
                "MQTT",
                AuditEntry.SEVERITY_INFO,
                Map.of("remainingQuantityMl", before, "status", previousBottleStatus),
                Map.of("remainingQuantityMl", after, "status", newBottleStatus, "commandId", dispenseCommandId),
                movement.getReason()
        ));
    }

    @Transactional(readOnly = true)
    public List<BatchResponse> listBatches() {
        AuthenticatedUser user = TenantContext.requireUser();
        List<InventoryBatch> batches = user.isPlatformAdmin()
                ? batchRepository.findAllByOrderByReceivedDateDescBatchIdDesc()
                : batchRepository.findByBrandIdOrderByReceivedDateDescBatchIdDesc(user.brandId());
        return batches.stream().map(BatchResponse::from).toList();
    }

    @Transactional
    public BatchResponse createBatch(CreateBatchRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        Product product = productRepository.findById(request.productId())
                .orElseThrow(() -> ApiException.notFound("PRODUCT_NOT_FOUND",
                        "Product not found: " + request.productId()));

        Long brandId = user.isPlatformAdmin()
                ? (request.brandId() != null ? request.brandId() : product.getBrandId())
                : user.brandId();
        if (!Objects.equals(product.getBrandId(), brandId)) {
            throw ApiException.forbidden("Product does not belong to your brand");
        }

        String batchNumber = request.batchNumber().trim();
        if (batchRepository.findByBrandIdAndBatchNumber(brandId, batchNumber).isPresent()) {
            throw ApiException.conflict("DUPLICATE_BATCH_NUMBER",
                    "Batch number already exists for brand: " + batchNumber);
        }

        Instant now = Instant.now(clock);
        LocalDate receivedDate = request.receivedDate() != null
                ? request.receivedDate()
                : LocalDate.now(clock);

        InventoryBatch batch = new InventoryBatch();
        batch.setBrandId(brandId);
        batch.setProductId(product.getProductId());
        batch.setBatchNumber(batchNumber);
        batch.setQuantity(request.quantity());
        batch.setReceivedAt(now);
        batch.setReceivedDate(receivedDate);
        batch.setExpiryDate(request.expiryDate());
        batch.setStatus("ACTIVE");
        InventoryBatch saved = batchRepository.save(batch);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                brandId,
                "INVENTORY_BATCH_CREATED",
                "INVENTORY_BATCH",
                saved.getBatchId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                Map.of("batchNumber", saved.getBatchNumber(), "productId", saved.getProductId(),
                        "quantity", saved.getQuantity()),
                null
        ));
        return BatchResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<BottleResponse> listBottles(String status, Long productId, Long slotId) {
        AuthenticatedUser user = TenantContext.requireUser();
        List<InventoryBottle> bottles = user.isPlatformAdmin()
                ? bottleRepository.findAllByOrderByBottleIdDesc()
                : bottleRepository.findByBrandIdOrderByBottleIdDesc(user.brandId());
        return bottles.stream()
                .filter(b -> status == null || status.isBlank() || status.equalsIgnoreCase(b.getStatus()))
                .filter(b -> productId == null || Objects.equals(productId, b.getProductId()))
                .filter(b -> slotId == null || Objects.equals(slotId, b.getSlotId()))
                .map(BottleResponse::from)
                .toList();
    }

    @Transactional
    public BottleResponse createBottle(CreateBottleRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        String bottleCode = request.bottleCode().trim();
        if (bottleRepository.findByBottleCode(bottleCode).isPresent()) {
            throw ApiException.conflict("DUPLICATE_BOTTLE_CODE",
                    "Bottle code already exists: " + bottleCode);
        }

        Long brandId = user.isPlatformAdmin() ? request.brandId() : user.brandId();
        Long productId = request.productId();

        if (request.batchId() != null) {
            InventoryBatch batch = batchRepository.findById(request.batchId())
                    .orElseThrow(() -> ApiException.notFound("BATCH_NOT_FOUND",
                            "Inventory batch not found: " + request.batchId()));
            if (!user.isPlatformAdmin() && !Objects.equals(batch.getBrandId(), user.brandId())) {
                throw ApiException.forbidden("Batch does not belong to your brand");
            }
            if (brandId == null) {
                brandId = batch.getBrandId();
            }
            if (productId == null) {
                productId = batch.getProductId();
            }
        }

        if (productId != null) {
            final Long lookupProductId = productId;
            Product product = productRepository.findById(lookupProductId)
                    .orElseThrow(() -> ApiException.notFound("PRODUCT_NOT_FOUND",
                            "Product not found: " + lookupProductId));
            if (brandId == null) {
                brandId = product.getBrandId();
            } else if (!Objects.equals(product.getBrandId(), brandId)) {
                throw ApiException.forbidden("Product does not belong to brand " + brandId);
            }
        }

        InventoryBottle bottle = new InventoryBottle();
        bottle.setBrandId(brandId);
        bottle.setBatchId(request.batchId());
        bottle.setProductId(productId);
        bottle.setBottleCode(bottleCode);
        bottle.setInitialQuantityMl(request.initialQuantityMl());
        bottle.setRemainingQuantityMl(request.initialQuantityMl());
        bottle.setStatus("AVAILABLE");
        InventoryBottle saved = bottleRepository.save(bottle);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                brandId,
                "INVENTORY_BOTTLE_REGISTERED",
                "INVENTORY_BOTTLE",
                saved.getBottleId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                Map.of("bottleCode", saved.getBottleCode(), "initialQuantityMl", saved.getInitialQuantityMl()),
                null
        ));
        return BottleResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<MovementResponse> listMovements(Long bottleId) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (bottleId != null) {
            loadBottleForTenant(bottleId, user);
            return movementRepository.findByBottleIdOrderByCreatedAtDesc(bottleId).stream()
                    .map(MovementResponse::from)
                    .toList();
        }
        List<InventoryMovement> movements = user.isPlatformAdmin()
                ? movementRepository.findAllByOrderByCreatedAtDesc()
                : movementRepository.findByBrandIdOrderByCreatedAtDesc(user.brandId());
        return movements.stream().map(MovementResponse::from).toList();
    }

    @Transactional
    public BottleResponse installBottle(Long slotId, RefillRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (request == null || request.bottleId() == null) {
            throw ApiException.badRequest("bottleId is required to install a bottle");
        }
        MachineSlot slot = loadSlotForTenant(slotId, user);
        if (bottleRepository.findBySlotId(slotId).isPresent()) {
            throw ApiException.conflict("SLOT_OCCUPIED",
                    "Slot " + slotId + " already has an installed bottle; use replace instead");
        }

        InventoryBottle bottle = loadBottleForTenant(request.bottleId(), user);
        if (!Objects.equals(bottle.getBrandId(), slot.getBrandId())) {
            throw ApiException.forbidden("Bottle and slot must belong to the same brand");
        }
        if (bottle.getSlotId() != null) {
            throw ApiException.conflict("BOTTLE_ALREADY_INSTALLED",
                    "Bottle " + bottle.getBottleCode() + " is already installed in slot " + bottle.getSlotId());
        }
        if ("DAMAGED".equals(bottle.getStatus()) || "EXPIRED".equals(bottle.getStatus())) {
            throw ApiException.conflict("BOTTLE_UNUSABLE",
                    "Cannot install a bottle with status " + bottle.getStatus());
        }

        Instant now = Instant.now(clock);
        int threshold = slot.getLowStockThreshold() != null
                ? slot.getLowStockThreshold().intValue()
                : DEFAULT_LOW_STOCK_THRESHOLD_ML;
        int remaining = bottle.getRemainingQuantityMl();

        bottle.setSlotId(slotId);
        bottle.setInstalledAt(now);
        bottle.setRemovedAt(null);
        bottle.setStatus(computeInstalledBottleStatus(remaining, threshold));
        InventoryBottle saved = bottleRepository.save(bottle);

        if (slot.getProductId() == null && bottle.getProductId() != null) {
            slot.setProductId(bottle.getProductId());
        }
        slot.setStatus(computeSlotStatus(remaining, threshold));
        machineSlotRepository.save(slot);
        if (alertService != null) {
            alertService.clearInventoryMismatchCondition(slotId);
        }

        InventoryMovement movement = new InventoryMovement();
        movement.setBrandId(slot.getBrandId());
        movement.setBottleId(saved.getBottleId());
        movement.setPerformedBy(user.userId());
        movement.setMovementType("INSTALL");
        movement.setQuantityMl(0);
        movement.setQuantityBeforeMl(remaining);
        movement.setQuantityAfterMl(remaining);
        movement.setReason(request.reason() != null && !request.reason().isBlank()
                ? request.reason().trim() : "Installed bottle on slot " + slot.getSlotNumber());
        movement.setCreatedAt(now);
        movement.setMachineId(slot.getMachineId());
        movement.setSlotId(slotId);
        movement.setNewBottleId(saved.getBottleId());
        movementRepository.save(movement);

        if (remaining > threshold && alertService != null) {
            alertService.clearLowStockCondition(slotId);
        } else if (remaining <= threshold && alertService != null) {
            alertService.raiseLowStockAlert(slot.getBrandId(), slot.getMachineId(), slotId,
                    saved.getBottleId(), remaining, threshold);
        }

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                slot.getBrandId(),
                "INVENTORY_BOTTLE_INSTALLED",
                "INVENTORY_BOTTLE",
                saved.getBottleId(),
                slot.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                Map.of("slotId", slotId, "bottleCode", saved.getBottleCode(), "remainingQuantityMl", remaining),
                movement.getReason()
        ));
        return BottleResponse.from(saved);
    }

    @Transactional
    public BottleResponse refillSlot(Long slotId, RefillRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (request == null || request.addedMl() == null || request.addedMl() <= 0) {
            throw ApiException.badRequest("addedMl must be a positive integer");
        }
        MachineSlot slot = loadSlotForTenant(slotId, user);
        InventoryBottle bottle = bottleRepository.findBySlotId(slotId)
                .orElseThrow(() -> ApiException.notFound("NO_BOTTLE_INSTALLED",
                        "No bottle is installed in slot " + slotId));

        Instant now = Instant.now(clock);
        int before = bottle.getRemainingQuantityMl();
        int after = before + request.addedMl();
        int threshold = slot.getLowStockThreshold() != null
                ? slot.getLowStockThreshold().intValue()
                : DEFAULT_LOW_STOCK_THRESHOLD_ML;

        if (bottle.getInitialQuantityMl() == null || after > bottle.getInitialQuantityMl()) {
            bottle.setInitialQuantityMl(after);
        }
        bottle.setRemainingQuantityMl(after);
        bottle.setStatus(computeInstalledBottleStatus(after, threshold));
        InventoryBottle saved = bottleRepository.save(bottle);

        slot.setStatus(computeSlotStatus(after, threshold));
        machineSlotRepository.save(slot);

        InventoryMovement movement = new InventoryMovement();
        movement.setBrandId(slot.getBrandId());
        movement.setBottleId(saved.getBottleId());
        movement.setPerformedBy(user.userId());
        movement.setMovementType("REFILL");
        movement.setQuantityMl(request.addedMl());
        movement.setQuantityBeforeMl(before);
        movement.setQuantityAfterMl(after);
        movement.setReason(request.reason() != null && !request.reason().isBlank()
                ? request.reason().trim() : "Refilled slot " + slot.getSlotNumber());
        movement.setCreatedAt(now);
        movement.setMachineId(slot.getMachineId());
        movement.setSlotId(slotId);
        movementRepository.save(movement);

        if (after > threshold && alertService != null) {
            alertService.clearLowStockCondition(slotId);
        }

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                slot.getBrandId(),
                "INVENTORY_SLOT_REFILLED",
                "INVENTORY_BOTTLE",
                saved.getBottleId(),
                slot.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                Map.of("remainingQuantityMl", before),
                Map.of("remainingQuantityMl", after, "addedMl", request.addedMl()),
                movement.getReason()
        ));
        return BottleResponse.from(saved);
    }

    @Transactional
    public BottleResponse replaceBottle(Long slotId, RefillRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (request == null || request.bottleId() == null) {
            throw ApiException.badRequest("bottleId is required to replace a bottle");
        }
        MachineSlot slot = loadSlotForTenant(slotId, user);
        InventoryBottle newBottle = loadBottleForTenant(request.bottleId(), user);
        if (!Objects.equals(newBottle.getBrandId(), slot.getBrandId())) {
            throw ApiException.forbidden("Replacement bottle must belong to the same brand");
        }
        if (newBottle.getSlotId() != null) {
            throw ApiException.conflict("BOTTLE_ALREADY_INSTALLED",
                    "Replacement bottle is already installed in slot " + newBottle.getSlotId());
        }
        if ("DAMAGED".equals(newBottle.getStatus()) || "EXPIRED".equals(newBottle.getStatus())) {
            throw ApiException.conflict("BOTTLE_UNUSABLE",
                    "Cannot install a bottle with status " + newBottle.getStatus());
        }

        Instant now = Instant.now(clock);
        Long previousBottleId = null;
        Optional<InventoryBottle> currentOpt = bottleRepository.findBySlotId(slotId);
        if (currentOpt.isPresent()) {
            InventoryBottle current = currentOpt.get();
            previousBottleId = current.getBottleId();
            int prevRemaining = current.getRemainingQuantityMl();
            current.setSlotId(null);
            current.setRemovedAt(now);
            current.setStatus(prevRemaining <= 0 ? "EMPTY" : "AVAILABLE");
            bottleRepository.saveAndFlush(current);

            InventoryMovement removeMove = new InventoryMovement();
            removeMove.setBrandId(slot.getBrandId());
            removeMove.setBottleId(current.getBottleId());
            removeMove.setPerformedBy(user.userId());
            removeMove.setMovementType("REMOVE");
            removeMove.setQuantityMl(0);
            removeMove.setQuantityBeforeMl(prevRemaining);
            removeMove.setQuantityAfterMl(prevRemaining);
            removeMove.setReason(request.reason() != null && !request.reason().isBlank()
                    ? request.reason().trim() : "Replaced bottle on slot " + slot.getSlotNumber());
            removeMove.setCreatedAt(now);
            removeMove.setMachineId(slot.getMachineId());
            removeMove.setSlotId(slotId);
            removeMove.setPreviousBottleId(current.getBottleId());
            removeMove.setNewBottleId(newBottle.getBottleId());
            movementRepository.save(removeMove);
        }

        int threshold = slot.getLowStockThreshold() != null
                ? slot.getLowStockThreshold().intValue()
                : DEFAULT_LOW_STOCK_THRESHOLD_ML;
        int newRemaining = newBottle.getRemainingQuantityMl();

        newBottle.setSlotId(slotId);
        newBottle.setInstalledAt(now);
        newBottle.setRemovedAt(null);
        newBottle.setStatus(computeInstalledBottleStatus(newRemaining, threshold));
        InventoryBottle saved = bottleRepository.save(newBottle);

        if (newBottle.getProductId() != null) {
            slot.setProductId(newBottle.getProductId());
        }
        slot.setStatus(computeSlotStatus(newRemaining, threshold));
        machineSlotRepository.save(slot);

        if (alertService != null) {
            alertService.clearInventoryMismatchCondition(slotId);
        }

        InventoryMovement installMove = new InventoryMovement();
        installMove.setBrandId(slot.getBrandId());
        installMove.setBottleId(saved.getBottleId());
        installMove.setPerformedBy(user.userId());
        installMove.setMovementType("INSTALL");
        installMove.setQuantityMl(0);
        installMove.setQuantityBeforeMl(newRemaining);
        installMove.setQuantityAfterMl(newRemaining);
        installMove.setReason(request.reason() != null && !request.reason().isBlank()
                ? request.reason().trim() : "Installed replacement bottle on slot " + slot.getSlotNumber());
        installMove.setCreatedAt(now);
        installMove.setMachineId(slot.getMachineId());
        installMove.setSlotId(slotId);
        installMove.setPreviousBottleId(previousBottleId);
        installMove.setNewBottleId(saved.getBottleId());
        movementRepository.save(installMove);

        if (newRemaining > threshold && alertService != null) {
            alertService.clearLowStockCondition(slotId);
        } else if (newRemaining <= threshold && alertService != null) {
            alertService.raiseLowStockAlert(slot.getBrandId(), slot.getMachineId(), slotId,
                    saved.getBottleId(), newRemaining, threshold);
        }

        Map<String, Object> afterMap = new LinkedHashMap<>();
        afterMap.put("slotId", slotId);
        afterMap.put("previousBottleId", previousBottleId);
        afterMap.put("newBottleId", saved.getBottleId());
        afterMap.put("remainingQuantityMl", newRemaining);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                slot.getBrandId(),
                "INVENTORY_BOTTLE_REPLACED",
                "INVENTORY_BOTTLE",
                saved.getBottleId(),
                slot.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                previousBottleId != null ? Map.of("bottleId", previousBottleId) : null,
                afterMap,
                installMove.getReason()
        ));
        return BottleResponse.from(saved);
    }

    @Transactional
    public BottleResponse removeBottle(Long slotId, RefillRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        MachineSlot slot = loadSlotForTenant(slotId, user);
        InventoryBottle bottle = bottleRepository.findBySlotId(slotId)
                .orElseThrow(() -> ApiException.notFound("NO_BOTTLE_INSTALLED",
                        "No bottle is installed in slot " + slotId));

        Instant now = Instant.now(clock);
        int remaining = bottle.getRemainingQuantityMl();
        bottle.setSlotId(null);
        bottle.setRemovedAt(now);
        bottle.setStatus(remaining <= 0 ? "EMPTY" : "AVAILABLE");
        InventoryBottle saved = bottleRepository.save(bottle);

        slot.setStatus("EMPTY");
        machineSlotRepository.save(slot);
        if (alertService != null) {
            alertService.clearInventoryMismatchCondition(slotId);
        }

        String reason = request != null && request.reason() != null && !request.reason().isBlank()
                ? request.reason().trim()
                : "Removed bottle from slot " + slot.getSlotNumber();

        InventoryMovement movement = new InventoryMovement();
        movement.setBrandId(slot.getBrandId());
        movement.setBottleId(saved.getBottleId());
        movement.setPerformedBy(user.userId());
        movement.setMovementType("REMOVE");
        movement.setQuantityMl(0);
        movement.setQuantityBeforeMl(remaining);
        movement.setQuantityAfterMl(remaining);
        movement.setReason(reason);
        movement.setCreatedAt(now);
        movement.setMachineId(slot.getMachineId());
        movement.setSlotId(slotId);
        movement.setPreviousBottleId(saved.getBottleId());
        movementRepository.save(movement);

        if (alertService != null) {
            alertService.clearLowStockCondition(slotId);
        }

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                slot.getBrandId(),
                "INVENTORY_BOTTLE_REMOVED",
                "INVENTORY_BOTTLE",
                saved.getBottleId(),
                slot.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                Map.of("slotId", slotId),
                Map.of("status", saved.getStatus(), "remainingQuantityMl", remaining),
                reason
        ));
        return BottleResponse.from(saved);
    }

    @Transactional
    public BottleResponse adjustBottle(Long bottleId, RecordMovementRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (request == null || request.reason() == null || request.reason().isBlank()) {
            throw ApiException.badRequest("REASON_REQUIRED",
                    "Reason is required for manual inventory adjustment");
        }
        if (request.deltaMl() == null || request.deltaMl() == 0) {
            throw ApiException.badRequest("INVALID_DELTA", "deltaMl must be a non-zero integer");
        }

        InventoryBottle bottle = loadBottleForTenant(bottleId, user);
        int before = bottle.getRemainingQuantityMl() != null ? bottle.getRemainingQuantityMl() : 0;
        int after = before + request.deltaMl();
        if (after < 0) {
            throw ApiException.conflict("INSUFFICIENT_VOLUME",
                    "Manual adjustment cannot reduce bottle volume below 0 ml (current: " + before + " ml, delta: " + request.deltaMl() + " ml)");
        }

        Instant now = Instant.now(clock);
        if (bottle.getInitialQuantityMl() == null || after > bottle.getInitialQuantityMl()) {
            bottle.setInitialQuantityMl(after);
        }
        bottle.setRemainingQuantityMl(after);

        Long machineId = null;
        if (bottle.getSlotId() != null) {
            Optional<MachineSlot> slotOpt = machineSlotRepository.findById(bottle.getSlotId());
            int threshold = slotOpt
                    .map(MachineSlot::getLowStockThreshold)
                    .map(Number::intValue)
                    .orElse(DEFAULT_LOW_STOCK_THRESHOLD_ML);
            bottle.setStatus(computeInstalledBottleStatus(after, threshold));
            if (slotOpt.isPresent()) {
                MachineSlot slot = slotOpt.get();
                machineId = slot.getMachineId();
                slot.setStatus(computeSlotStatus(after, threshold));
                machineSlotRepository.save(slot);
                if (alertService != null) {
                    if (after <= threshold) {
                        alertService.raiseLowStockAlert(slot.getBrandId(), slot.getMachineId(),
                                slot.getSlotId(), bottle.getBottleId(), after, threshold);
                    } else {
                        alertService.clearLowStockCondition(slot.getSlotId());
                    }
                }
            }
        } else if (after == 0) {
            bottle.setStatus("EMPTY");
        } else if ("EMPTY".equals(bottle.getStatus())) {
            bottle.setStatus("AVAILABLE");
        }

        InventoryBottle saved = bottleRepository.save(bottle);

        InventoryMovement movement = new InventoryMovement();
        movement.setBrandId(saved.getBrandId());
        movement.setBottleId(saved.getBottleId());
        movement.setPerformedBy(user.userId());
        movement.setMovementType("ADJUST");
        movement.setQuantityMl(request.deltaMl());
        movement.setQuantityBeforeMl(before);
        movement.setQuantityAfterMl(after);
        movement.setReason(request.reason().trim());
        movement.setCreatedAt(now);
        movement.setMachineId(machineId);
        movement.setSlotId(saved.getSlotId());
        movementRepository.save(movement);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "INVENTORY_BOTTLE_ADJUSTED",
                "INVENTORY_BOTTLE",
                saved.getBottleId(),
                machineId,
                "API",
                AuditEntry.SEVERITY_WARNING,
                Map.of("remainingQuantityMl", before),
                Map.of("remainingQuantityMl", after, "deltaMl", request.deltaMl()),
                movement.getReason()
        ));
        return BottleResponse.from(saved);
    }

    @Transactional
    public BottleResponse updateBottleStatus(Long bottleId, RecordMovementRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (request == null || request.status() == null || request.status().isBlank()) {
            throw ApiException.badRequest("status is required");
        }
        String newStatus = request.status().trim().toUpperCase(Locale.ROOT);
        if (!VALID_BOTTLE_STATUSES.contains(newStatus)) {
            throw ApiException.badRequest("INVALID_STATUS", "Unsupported bottle status: " + newStatus);
        }

        InventoryBottle bottle = loadBottleForTenant(bottleId, user);
        String oldStatus = bottle.getStatus();
        Instant now = Instant.now(clock);
        Long machineId = null;

        if (("DAMAGED".equals(newStatus) || "EXPIRED".equals(newStatus)) && bottle.getSlotId() != null) {
            Long oldSlotId = bottle.getSlotId();
            Optional<MachineSlot> slotOpt = machineSlotRepository.findById(oldSlotId);
            if (slotOpt.isPresent()) {
                MachineSlot slot = slotOpt.get();
                machineId = slot.getMachineId();
                slot.setStatus("EMPTY");
                machineSlotRepository.save(slot);
            }
            bottle.setSlotId(null);
            bottle.setRemovedAt(now);
        }

        bottle.setStatus(newStatus);
        InventoryBottle saved = bottleRepository.save(bottle);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "INVENTORY_BOTTLE_STATUS_UPDATED",
                "INVENTORY_BOTTLE",
                saved.getBottleId(),
                machineId,
                "API",
                AuditEntry.SEVERITY_INFO,
                Map.of("status", oldStatus),
                Map.of("status", newStatus),
                request.reason()
        ));
        return BottleResponse.from(saved);
    }

    private InventoryBottle loadBottleForTenant(Long bottleId, AuthenticatedUser user) {
        InventoryBottle bottle = bottleRepository.findById(bottleId)
                .orElseThrow(() -> ApiException.notFound("BOTTLE_NOT_FOUND", "Bottle not found: " + bottleId));
        if (!user.isPlatformAdmin() && bottle.getBrandId() != null
                && !Objects.equals(bottle.getBrandId(), user.brandId())) {
            throw ApiException.forbidden("Access denied for bottle " + bottleId);
        }
        return bottle;
    }

    private MachineSlot loadSlotForTenant(Long slotId, AuthenticatedUser user) {
        MachineSlot slot = machineSlotRepository.findById(slotId)
                .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND", "Machine slot not found: " + slotId));
        if (!user.isPlatformAdmin() && !Objects.equals(slot.getBrandId(), user.brandId())) {
            throw ApiException.forbidden("Access denied for slot " + slotId);
        }
        return slot;
    }

    private static String computeInstalledBottleStatus(int remainingMl, int thresholdMl) {
        if (remainingMl <= 0) {
            return "EMPTY";
        }
        if (remainingMl <= thresholdMl) {
            return "NEARLY_EMPTY";
        }
        return "INSTALLED";
    }

    private static String computeSlotStatus(int remainingMl, int thresholdMl) {
        if (remainingMl <= 0) {
            return "EMPTY";
        }
        if (remainingMl <= thresholdMl) {
            return "LOW";
        }
        return "AVAILABLE";
    }
}
