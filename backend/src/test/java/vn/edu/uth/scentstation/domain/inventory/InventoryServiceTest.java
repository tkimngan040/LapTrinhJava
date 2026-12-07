package vn.edu.uth.scentstation.domain.inventory;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.alert.service.AlertService;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.domain.inventory.dto.BottleResponse;
import vn.edu.uth.scentstation.domain.inventory.dto.RecordMovementRequest;
import vn.edu.uth.scentstation.domain.inventory.dto.RefillRequest;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBottle;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryMovement;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryBatchRepository;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryBottleRepository;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryMovementRepository;
import vn.edu.uth.scentstation.domain.inventory.service.InventoryService;
import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;
import vn.edu.uth.scentstation.domain.order.repository.DispenseCommandRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InventoryServiceTest {

    @Mock
    private InventoryBatchRepository batchRepository;

    @Mock
    private InventoryBottleRepository bottleRepository;

    @Mock
    private InventoryMovementRepository movementRepository;

    @Mock
    private DispenseCommandRepository dispenseCommandRepository;

    @Mock
    private MachineSlotRepository machineSlotRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private AlertService alertService;

    @Mock
    private AuditWriter auditWriter;

    private InventoryService inventoryService;

    @BeforeEach
    void setUp() {
        Clock fixedClock = Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC);
        inventoryService = new InventoryService(
                batchRepository,
                bottleRepository,
                movementRepository,
                dispenseCommandRepository,
                machineSlotRepository,
                productRepository,
                alertService,
                auditWriter,
                fixedClock
        );
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void recordConfirmedSprayDeductsExactDoseAndWritesMovement() {
        DispenseCommand command = buildCommand(101L, 10L, 1L, 5L, 2, "CUSTOMER");
        InventoryBottle bottle = buildBottle(201L, 1L, 10L, "BTL-001", 100, 12, "INSTALLED");
        MachineSlot slot = buildSlot(10L, 1L, 5L, 10);

        when(movementRepository.existsByCommandId(101L)).thenReturn(false);
        when(dispenseCommandRepository.findById(101L)).thenReturn(Optional.of(command));
        when(bottleRepository.findBySlotId(10L)).thenReturn(Optional.of(bottle));
        when(machineSlotRepository.findById(10L)).thenReturn(Optional.of(slot));
        when(bottleRepository.save(any(InventoryBottle.class))).thenAnswer(inv -> inv.getArgument(0));
        when(movementRepository.save(any(InventoryMovement.class))).thenAnswer(inv -> inv.getArgument(0));

        inventoryService.recordConfirmedSpray(101L);

        assertEquals(10, bottle.getRemainingQuantityMl());
        assertEquals("NEARLY_EMPTY", bottle.getStatus());
        assertEquals("LOW", slot.getStatus());
        assertTrue(command.getInventoryApplied());

        ArgumentCaptor<InventoryMovement> movementCaptor = ArgumentCaptor.forClass(InventoryMovement.class);
        verify(movementRepository).save(movementCaptor.capture());
        InventoryMovement savedMovement = movementCaptor.getValue();
        assertEquals("DISPENSE", savedMovement.getMovementType());
        assertEquals(101L, savedMovement.getCommandId());
        assertEquals(-2, savedMovement.getQuantityMl());
        assertEquals(12, savedMovement.getQuantityBeforeMl());
        assertEquals(10, savedMovement.getQuantityAfterMl());

        verify(alertService).raiseLowStockAlert(1L, 5L, 10L, 201L, 10, 10);
        verify(auditWriter).write(any(AuditEntry.class));
    }

    @Test
    void recordConfirmedSprayIsIdempotentByCommandId() {
        DispenseCommand command = buildCommand(102L, 10L, 1L, 5L, 3, "CUSTOMER");
        InventoryBottle bottle = buildBottle(202L, 1L, 10L, "BTL-002", 100, 50, "INSTALLED");
        MachineSlot slot = buildSlot(10L, 1L, 5L, 10);

        when(movementRepository.existsByCommandId(102L)).thenReturn(false, true);
        when(dispenseCommandRepository.findById(102L)).thenReturn(Optional.of(command));
        when(bottleRepository.findBySlotId(10L)).thenReturn(Optional.of(bottle));
        when(machineSlotRepository.findById(10L)).thenReturn(Optional.of(slot));
        when(bottleRepository.save(any(InventoryBottle.class))).thenAnswer(inv -> inv.getArgument(0));
        when(movementRepository.save(any(InventoryMovement.class))).thenAnswer(inv -> inv.getArgument(0));

        inventoryService.recordConfirmedSpray(102L);
        inventoryService.recordConfirmedSpray(102L);

        assertEquals(47, bottle.getRemainingQuantityMl());
        verify(bottleRepository, times(1)).save(any(InventoryBottle.class));
        verify(movementRepository, times(1)).save(any(InventoryMovement.class));
        verify(auditWriter, times(1)).write(any(AuditEntry.class));
    }

    @Test
    void recordConfirmedSprayNeverAllowsNegativeStock() {
        DispenseCommand command = buildCommand(103L, 10L, 1L, 5L, 5, "CUSTOMER");
        InventoryBottle bottle = buildBottle(203L, 1L, 10L, "BTL-003", 100, 3, "NEARLY_EMPTY");

        when(movementRepository.existsByCommandId(103L)).thenReturn(false);
        when(dispenseCommandRepository.findById(103L)).thenReturn(Optional.of(command));
        when(bottleRepository.findBySlotId(10L)).thenReturn(Optional.of(bottle));

        ApiException ex = assertThrows(ApiException.class, () -> inventoryService.recordConfirmedSpray(103L));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("INSUFFICIENT_VOLUME", ex.getCode());
        assertEquals(3, bottle.getRemainingQuantityMl());
        verify(bottleRepository, never()).save(any());
        verify(movementRepository, never()).save(any());
    }

    @Test
    void manualAdjustmentNeverAllowsNegativeStock() {
        setInventoryStaffUser(1L);
        InventoryBottle bottle = buildBottle(204L, 1L, null, "BTL-004", 100, 4, "AVAILABLE");
        when(bottleRepository.findById(204L)).thenReturn(Optional.of(bottle));

        RecordMovementRequest request = new RecordMovementRequest(-10, "Physical count correction", null);
        ApiException ex = assertThrows(ApiException.class, () -> inventoryService.adjustBottle(204L, request));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("INSUFFICIENT_VOLUME", ex.getCode());
        assertEquals(4, bottle.getRemainingQuantityMl());
        verify(movementRepository, never()).save(any());
    }

    @Test
    void manualAdjustmentRequiresNonBlankReason() {
        setInventoryStaffUser(1L);

        RecordMovementRequest blankReason = new RecordMovementRequest(-2, "   ", null);
        ApiException ex1 = assertThrows(ApiException.class, () -> inventoryService.adjustBottle(205L, blankReason));
        assertEquals(HttpStatus.BAD_REQUEST, ex1.getStatus());
        assertEquals("REASON_REQUIRED", ex1.getCode());

        RecordMovementRequest nullReason = new RecordMovementRequest(5, null, null);
        ApiException ex2 = assertThrows(ApiException.class, () -> inventoryService.adjustBottle(205L, nullReason));
        assertEquals(HttpStatus.BAD_REQUEST, ex2.getStatus());
        assertEquals("REASON_REQUIRED", ex2.getCode());

        InventoryBottle bottle = buildBottle(205L, 1L, null, "BTL-005", 100, 20, "AVAILABLE");
        when(bottleRepository.findById(205L)).thenReturn(Optional.of(bottle));
        when(bottleRepository.save(any(InventoryBottle.class))).thenAnswer(inv -> inv.getArgument(0));
        when(movementRepository.save(any(InventoryMovement.class))).thenAnswer(inv -> inv.getArgument(0));

        BottleResponse response = inventoryService.adjustBottle(
                205L, new RecordMovementRequest(-5, "Spillage during calibration", null));
        assertEquals(15, response.remainingQuantityMl());
        verify(movementRepository).save(any(InventoryMovement.class));
        verify(auditWriter).write(any(AuditEntry.class));
    }

    @Test
    void removingBottleClearsItsLowStockAlert() {
        setInventoryStaffUser(1L);
        InventoryBottle bottle = buildBottle(206L, 1L, 10L, "BTL-006", 100, 5, "NEARLY_EMPTY");
        MachineSlot slot = buildSlot(10L, 1L, 5L, 10);
        when(machineSlotRepository.findById(10L)).thenReturn(Optional.of(slot));
        when(bottleRepository.findBySlotId(10L)).thenReturn(Optional.of(bottle));
        when(bottleRepository.save(any(InventoryBottle.class))).thenAnswer(inv -> inv.getArgument(0));

        inventoryService.removeBottle(10L, null);

        assertNull(bottle.getSlotId());
        assertEquals("AVAILABLE", bottle.getStatus());
        verify(alertService).clearLowStockCondition(10L);
        verify(alertService).clearInventoryMismatchCondition(10L);
    }

    @Test
    void replacingWithLowStockBottleRaisesAlertForReplacement() {
        setInventoryStaffUser(1L);
        MachineSlot slot = buildSlot(10L, 1L, 5L, 10);
        InventoryBottle previous = buildBottle(207L, 1L, 10L, "BTL-007", 100, 2, "NEARLY_EMPTY");
        InventoryBottle replacement = buildBottle(208L, 1L, null, "BTL-008", 100, 5, "AVAILABLE");
        when(machineSlotRepository.findById(10L)).thenReturn(Optional.of(slot));
        when(bottleRepository.findById(208L)).thenReturn(Optional.of(replacement));
        when(bottleRepository.findBySlotId(10L)).thenReturn(Optional.of(previous));
        when(bottleRepository.save(any(InventoryBottle.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bottleRepository.saveAndFlush(any(InventoryBottle.class))).thenAnswer(inv -> inv.getArgument(0));

        inventoryService.replaceBottle(10L, new RefillRequest(208L, null, "Replace low bottle"));

        assertEquals(10L, replacement.getSlotId());
        verify(alertService).raiseLowStockAlert(1L, 5L, 10L, 208L, 5, 10);
    }

    private static void setInventoryStaffUser(Long brandId) {
        TenantContext.set(new AuthenticatedUser(
                99L,
                brandId,
                "staff@brand.local",
                "Inventory Staff",
                0,
                Set.of(Roles.INVENTORY_STAFF)
        ));
    }

    private static DispenseCommand buildCommand(
            Long commandId, Long slotId, Long brandId, Long machineId, int doseMl, String purpose) {
        DispenseCommand cmd = new DispenseCommand();
        cmd.setCommandId(commandId);
        cmd.setSlotId(slotId);
        cmd.setBrandId(brandId);
        cmd.setMachineId(machineId);
        cmd.setDoseMl(doseMl);
        cmd.setPurpose(purpose);
        cmd.setCommandReference("CMD-" + commandId);
        cmd.setInventoryApplied(false);
        return cmd;
    }

    private static InventoryBottle buildBottle(
            Long bottleId, Long brandId, Long slotId, String code, int initialMl, int remainingMl, String status) {
        InventoryBottle bottle = new InventoryBottle();
        bottle.setBottleId(bottleId);
        bottle.setBrandId(brandId);
        bottle.setSlotId(slotId);
        bottle.setBottleCode(code);
        bottle.setInitialQuantityMl(initialMl);
        bottle.setRemainingQuantityMl(remainingMl);
        bottle.setStatus(status);
        return bottle;
    }

    private static MachineSlot buildSlot(Long slotId, Long brandId, Long machineId, int thresholdMl) {
        MachineSlot slot = new MachineSlot();
        slot.setSlotId(slotId);
        slot.setBrandId(brandId);
        slot.setMachineId(machineId);
        slot.setSlotNumber(1);
        slot.setLowStockThreshold(BigDecimal.valueOf(thresholdMl));
        slot.setStatus("AVAILABLE");
        return slot;
    }
}
