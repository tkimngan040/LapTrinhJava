package vn.edu.uth.scentstation.domain.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "inventory_movements")
public class InventoryMovement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "movement_id")
    private Long movementId;

    @Column(name = "brand_id")
    private Long brandId;

    @Column(name = "bottle_id", nullable = false)
    private Long bottleId;

    @Column(name = "performed_by")
    private Long performedBy;

    @Column(name = "command_id")
    private Long commandId;

    @Column(name = "movement_type", nullable = false, length = 20)
    private String movementType;

    @Column(name = "quantity_ml", nullable = false)
    private Integer quantityMl;

    @Column(name = "quantity_before_ml")
    private Integer quantityBeforeMl;

    @Column(name = "quantity_after_ml")
    private Integer quantityAfterMl;

    @Column(name = "reason", length = 300)
    private String reason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "machine_id")
    private Long machineId;

    @Column(name = "slot_id")
    private Long slotId;

    @Column(name = "previous_bottle_id")
    private Long previousBottleId;

    @Column(name = "new_bottle_id")
    private Long newBottleId;

    public InventoryMovement() {
    }

    public Long getMovementId() {
        return movementId;
    }

    public void setMovementId(Long movementId) {
        this.movementId = movementId;
    }

    public Long getBrandId() {
        return brandId;
    }

    public void setBrandId(Long brandId) {
        this.brandId = brandId;
    }

    public Long getBottleId() {
        return bottleId;
    }

    public void setBottleId(Long bottleId) {
        this.bottleId = bottleId;
    }

    public Long getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(Long performedBy) {
        this.performedBy = performedBy;
    }

    public Long getCommandId() {
        return commandId;
    }

    public void setCommandId(Long commandId) {
        this.commandId = commandId;
    }

    public String getMovementType() {
        return movementType;
    }

    public void setMovementType(String movementType) {
        this.movementType = movementType;
    }

    public Integer getQuantityMl() {
        return quantityMl;
    }

    public void setQuantityMl(Integer quantityMl) {
        this.quantityMl = quantityMl;
    }

    public Integer getQuantityBeforeMl() {
        return quantityBeforeMl;
    }

    public void setQuantityBeforeMl(Integer quantityBeforeMl) {
        this.quantityBeforeMl = quantityBeforeMl;
    }

    public Integer getQuantityAfterMl() {
        return quantityAfterMl;
    }

    public void setQuantityAfterMl(Integer quantityAfterMl) {
        this.quantityAfterMl = quantityAfterMl;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Long getMachineId() {
        return machineId;
    }

    public void setMachineId(Long machineId) {
        this.machineId = machineId;
    }

    public Long getSlotId() {
        return slotId;
    }

    public void setSlotId(Long slotId) {
        this.slotId = slotId;
    }

    public Long getPreviousBottleId() {
        return previousBottleId;
    }

    public void setPreviousBottleId(Long previousBottleId) {
        this.previousBottleId = previousBottleId;
    }

    public Long getNewBottleId() {
        return newBottleId;
    }

    public void setNewBottleId(Long newBottleId) {
        this.newBottleId = newBottleId;
    }
}
