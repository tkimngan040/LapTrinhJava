package vn.edu.uth.scentstation.domain.catalog.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;

@Entity
@Table(name = "machine_slots")
public class MachineSlot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "slot_id")
    private Long slotId;

    @Column(name = "brand_id", nullable = false)
    private Long brandId;

    @Column(name = "machine_id", nullable = false)
    private Long machineId;

    @Column(name = "product_id")
    private Long productId;

    @Column(name = "slot_number", nullable = false)
    private Integer slotNumber;

    @Column(name = "price", precision = 12, scale = 2)
    private BigDecimal price;

    @Column(name = "low_stock_threshold", nullable = false, precision = 10, scale = 2)
    private BigDecimal lowStockThreshold = BigDecimal.TEN;

    @Column(name = "spray_duration_ms", nullable = false)
    private Integer sprayDurationMs = 800;

    @Column(name = "status", nullable = false, length = 20)
    private String status = "EMPTY";

    public MachineSlot() {
    }

    public Long getSlotId() {
        return slotId;
    }

    public void setSlotId(Long slotId) {
        this.slotId = slotId;
    }

    public Long getBrandId() {
        return brandId;
    }

    public void setBrandId(Long brandId) {
        this.brandId = brandId;
    }

    public Long getMachineId() {
        return machineId;
    }

    public void setMachineId(Long machineId) {
        this.machineId = machineId;
    }

    public Long getProductId() {
        return productId;
    }

    public void setProductId(Long productId) {
        this.productId = productId;
    }

    public Integer getSlotNumber() {
        return slotNumber;
    }

    public void setSlotNumber(Integer slotNumber) {
        this.slotNumber = slotNumber;
    }

    public BigDecimal getPrice() {
        return price;
    }

    public void setPrice(BigDecimal price) {
        this.price = price;
    }

    public BigDecimal getLowStockThreshold() {
        return lowStockThreshold;
    }

    public void setLowStockThreshold(BigDecimal lowStockThreshold) {
        this.lowStockThreshold = lowStockThreshold;
    }

    public Integer getSprayDurationMs() {
        return sprayDurationMs;
    }

    public void setSprayDurationMs(Integer sprayDurationMs) {
        this.sprayDurationMs = sprayDurationMs;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }
}
