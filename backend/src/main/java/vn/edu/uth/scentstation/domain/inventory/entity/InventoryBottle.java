package vn.edu.uth.scentstation.domain.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "inventory_bottles")
public class InventoryBottle {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "bottle_id")
    private Long bottleId;

    @Column(name = "brand_id")
    private Long brandId;

    @Column(name = "batch_id")
    private Long batchId;

    @Column(name = "slot_id")
    private Long slotId;

    @Column(name = "bottle_code", nullable = false, length = 80, unique = true)
    private String bottleCode;

    @Column(name = "initial_quantity_ml", nullable = false)
    private Integer initialQuantityMl;

    @Column(name = "remaining_quantity_ml", nullable = false)
    private Integer remainingQuantityMl;

    @Column(name = "status", nullable = false, length = 20)
    private String status = "AVAILABLE";

    @Column(name = "installed_at")
    private Instant installedAt;

    @Column(name = "removed_at")
    private Instant removedAt;

    @Column(name = "product_id")
    private Long productId;

    public InventoryBottle() {
    }

    public Long getBottleId() {
        return bottleId;
    }

    public void setBottleId(Long bottleId) {
        this.bottleId = bottleId;
    }

    public Long getBrandId() {
        return brandId;
    }

    public void setBrandId(Long brandId) {
        this.brandId = brandId;
    }

    public Long getBatchId() {
        return batchId;
    }

    public void setBatchId(Long batchId) {
        this.batchId = batchId;
    }

    public Long getSlotId() {
        return slotId;
    }

    public void setSlotId(Long slotId) {
        this.slotId = slotId;
    }

    public String getBottleCode() {
        return bottleCode;
    }

    public void setBottleCode(String bottleCode) {
        this.bottleCode = bottleCode;
    }

    public Integer getInitialQuantityMl() {
        return initialQuantityMl;
    }

    public void setInitialQuantityMl(Integer initialQuantityMl) {
        this.initialQuantityMl = initialQuantityMl;
    }

    public Integer getRemainingQuantityMl() {
        return remainingQuantityMl;
    }

    public void setRemainingQuantityMl(Integer remainingQuantityMl) {
        this.remainingQuantityMl = remainingQuantityMl;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Instant getInstalledAt() {
        return installedAt;
    }

    public void setInstalledAt(Instant installedAt) {
        this.installedAt = installedAt;
    }

    public Instant getRemovedAt() {
        return removedAt;
    }

    public void setRemovedAt(Instant removedAt) {
        this.removedAt = removedAt;
    }

    public Long getProductId() {
        return productId;
    }

    public void setProductId(Long productId) {
        this.productId = productId;
    }
}
