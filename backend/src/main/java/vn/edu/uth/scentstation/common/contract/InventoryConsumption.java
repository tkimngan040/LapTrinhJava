package vn.edu.uth.scentstation.common.contract;

/**
 * Inventory callback contract (SCENT-117). Implemented by Group 4
 * ({@code InventoryService}), called by Group 3 ({@code DispenseService})
 * inside the same transaction right after a dispense command is confirmed
 * SUCCEEDED by the device.
 *
 * <p>The implementation reloads the command by id, deducts {@code doseMl}
 * from the bottle installed in the command's slot, writes one
 * {@code inventory_movements} row, and must be idempotent: calling it twice
 * for the same command deducts only once. It throws
 * {@link vn.edu.uth.scentstation.common.ApiException} (conflict) if stock would
 * go negative, so the caller's transaction rolls back.
 */
public interface InventoryConsumption {

    void recordConfirmedSpray(Long dispenseCommandId);
}
