# Confirmed dispense inventory contract

`DispenseService` calls `InventoryService.recordConfirmedSpray(Long dispenseCommandId)`
after a successful, device-confirmed dispense result. The inventory service
reloads the persisted command and uses its stored slot, dose, brand, purpose and
requesting user; clients cannot declare a spray confirmed through a REST API.

For a confirmed command, the service deducts the command dose from the bottle
installed in its slot, updates bottle and slot status, records before/after
quantities in one inventory movement, and marks `inventoryApplied`. Customer
commands produce `DISPENSE` movements; maintenance diagnostic commands produce
`DIAGNOSTIC` movements. When remaining volume is at or below the slot threshold,
the low-stock alert is raised or refreshed.

The method is idempotent by command ID: an existing movement or
`inventoryApplied` flag prevents a second deduction. It rejects non-positive
doses and insufficient stock rather than allowing a negative balance. The
caller handles transaction rollback/reconciliation when inventory application
fails after a device reports success.
