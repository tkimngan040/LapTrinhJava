package vn.edu.uth.scentstation.domain.inventory;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.domain.alert.AlertService;
import vn.edu.uth.scentstation.domain.catalog.Machine;
import vn.edu.uth.scentstation.domain.catalog.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.Product;
import vn.edu.uth.scentstation.domain.catalog.SlotStatus;
import vn.edu.uth.scentstation.domain.dispensing.CommandPurpose;
import vn.edu.uth.scentstation.domain.dispensing.CommandStatus;
import vn.edu.uth.scentstation.domain.dispensing.DispenseCommand;
import vn.edu.uth.scentstation.domain.dispensing.DispenseCommandRepository;
import vn.edu.uth.scentstation.domain.order.Order;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * UT-08 and UT-09: unit tests for confirmed-spray inventory effects.
 *
 * <p>Quantities are whole millilitres, and the dose comes from the command rather than from the
 * slot: the command carries the dose that was in force when the spray was authorised, so a later
 * recalibration never rewrites what an earlier spray is recorded as having used.
 */
@ExtendWith(MockitoExtension.class)
class InventoryServiceTest {

    private static final long COMMAND_ID = 44L;
    private static final long SLOT_ID = 12L;
    private static final long PRODUCT_ID = 5L;

    @Mock
    private InventoryBottleRepository bottleRepository;
    @Mock
    private InventoryMovementRepository movementRepository;
    @Mock
    private DispenseCommandRepository commandRepository;
    @Mock
    private InventoryReferenceRepository references;
    @Mock
    private AlertService alerts;

    private final Clock clock = Clock.fixed(Instant.parse("2026-01-02T03:04:05Z"), ZoneOffset.UTC);

    private InventoryService service() {
        return new InventoryService(
                bottleRepository, movementRepository, commandRepository, references, alerts, clock);
    }

    @Test
    @DisplayName("UT-08 — deduct exactly one dose and persist its DISPENSE movement")
    void confirmedSprayDeductsDoseAndRecordsMovement() {
        MachineSlot slot = slot();
        InventoryBottle bottle = bottle(5, slot);
        DispenseCommand command = command(slot, 1);
        stubLookups(command, bottle);

        service().deductForCommand(command);

        assertThat(bottle.getRemainingQuantityMl()).isEqualTo(4);
        ArgumentCaptor<InventoryMovement> movement =
                ArgumentCaptor.forClass(InventoryMovement.class);
        verify(movementRepository).saveAndFlush(movement.capture());
        assertThat(movement.getValue().getCommandId()).isEqualTo(COMMAND_ID);
        assertThat(movement.getValue().getMovementType()).isEqualTo(MovementType.DISPENSE);
        assertThat(movement.getValue().getQuantityMl()).isEqualTo(-1);
        assertThat(movement.getValue().getQuantityBeforeMl()).isEqualTo(5);
        assertThat(movement.getValue().getQuantityAfterMl()).isEqualTo(4);
        assertThat(command.isInventoryApplied()).isTrue();
    }

    @Test
    @DisplayName("UT-09 — reject an insufficient dose without changing stock or recording movement")
    void insufficientVolumeLeavesBottleAndMovementHistoryUnchanged() {
        MachineSlot slot = slot();
        InventoryBottle bottle = bottle(0, slot);
        DispenseCommand command = command(slot, 1);
        stubLookups(command, bottle);

        assertThatThrownBy(() -> service().deductForCommand(command))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        exception ->
                                assertThat(exception.getCode()).isEqualTo("INSUFFICIENT_VOLUME"));

        assertThat(bottle.getRemainingQuantityMl()).isEqualTo(0);
        verify(movementRepository, never()).saveAndFlush(any(InventoryMovement.class));
        assertThat(command.isInventoryApplied()).isFalse();
    }

    /** The service reloads the command and locks the slot and the bottle before deducting. */
    private void stubLookups(DispenseCommand command, InventoryBottle bottle) {
        when(commandRepository.lockById(COMMAND_ID)).thenReturn(Optional.of(command));
        when(movementRepository.existsByCommandIdAndMovementTypeIn(anyLong(), any()))
                .thenReturn(false);
        when(references.lockSlot(SLOT_ID, null)).thenReturn(command.getSlot());
        when(bottleRepository.lockBySlotId(SLOT_ID)).thenReturn(Optional.of(bottle));
    }

    private static MachineSlot slot() {
        Machine machine = new Machine();
        machine.setId(7L);
        MachineSlot slot = new MachineSlot();
        slot.setId(SLOT_ID);
        slot.setSlotNumber(2);
        slot.setMachine(machine);
        slot.setLowStockThreshold(new BigDecimal("1"));
        slot.setStatus(SlotStatus.AVAILABLE);
        return slot;
    }

    private static InventoryBottle bottle(int remainingMl, MachineSlot slot) {
        InventoryBottle bottle = new InventoryBottle();
        bottle.setBottleCode("bottle-1");
        bottle.setProduct(product());
        bottle.setSlot(slot);
        bottle.setInitialQuantityMl(5);
        bottle.setRemainingQuantityMl(remainingMl);
        bottle.setStatus(BottleStatus.INSTALLED);
        return bottle;
    }

    private static DispenseCommand command(MachineSlot slot, int doseMl) {
        Order order = new Order();
        order.setId(31L);
        order.setProduct(product());
        DispenseCommand command = new DispenseCommand();
        command.setId(COMMAND_ID);
        command.setPurpose(CommandPurpose.CUSTOMER);
        command.setStatus(CommandStatus.SUCCEEDED);
        command.setDoseMl(doseMl);
        command.setOrder(order);
        command.setMachine(slot.getMachine());
        command.setSlot(slot);
        return command;
    }

    private static Product product() {
        Product product = new Product();
        product.setId(PRODUCT_ID);
        return product;
    }
}
