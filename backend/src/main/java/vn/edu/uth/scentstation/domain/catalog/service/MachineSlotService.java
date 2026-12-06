package vn.edu.uth.scentstation.domain.catalog.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.catalog.dto.SlotResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.UpdateSlotRequest;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class MachineSlotService {

    public static final Set<String> VALID_SLOT_STATUSES = Set.of("AVAILABLE", "EMPTY", "LOW", "DISABLED");

    private final MachineSlotRepository machineSlotRepository;
    private final MachineRepository machineRepository;
    private final ProductRepository productRepository;
    private final AuditWriter auditWriter;

    public MachineSlotService(
            MachineSlotRepository machineSlotRepository,
            MachineRepository machineRepository,
            ProductRepository productRepository,
            AuditWriter auditWriter
    ) {
        this.machineSlotRepository = machineSlotRepository;
        this.machineRepository = machineRepository;
        this.productRepository = productRepository;
        this.auditWriter = auditWriter;
    }

    @Transactional(readOnly = true)
    public List<SlotResponse> listSlotsByMachine(Long machineId) {
        AuthenticatedUser actor = TenantContext.requireUser();
        findAndAuthorizeMachine(actor, machineId);
        List<MachineSlot> slots = machineSlotRepository.findByMachineIdOrderBySlotNumberAsc(machineId);
        return toResponses(slots);
    }

    @Transactional
    public SlotResponse updateSlot(Long machineId, Long slotId, UpdateSlotRequest request) {
        AuthenticatedUser actor = TenantContext.requireUser();
        findAndAuthorizeMachine(actor, machineId);
        MachineSlot slot = machineSlotRepository.findBySlotIdAndMachineId(slotId, machineId)
                .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND", "Slot not found: " + slotId));
        authorizeBrand(actor, slot.getBrandId());

        Map<String, Object> before = snapshot(slot);

        Product assignedProduct = null;
        if (request.productId() != null) {
            assignedProduct = findAndAuthorizeProductForBrand(request.productId(), slot.getBrandId());
            slot.setProductId(assignedProduct.getProductId());
        } else if (slot.getProductId() != null) {
            assignedProduct = productRepository.findById(slot.getProductId()).orElse(null);
        }

        if (request.price() != null) {
            validatePrice(request.price());
            slot.setPrice(request.price());
        }
        if (request.lowStockThreshold() != null) {
            if (request.lowStockThreshold().compareTo(BigDecimal.ZERO) < 0) {
                throw ApiException.badRequest("INVALID_THRESHOLD", "Low stock threshold must be >= 0");
            }
            slot.setLowStockThreshold(request.lowStockThreshold());
        }
        if (request.sprayDurationMs() != null) {
            if (request.sprayDurationMs() < 1) {
                throw ApiException.badRequest("INVALID_SPRAY_DURATION", "Spray duration must be >= 1 ms");
            }
            slot.setSprayDurationMs(request.sprayDurationMs());
        }
        if (request.status() != null && !request.status().isBlank()) {
            slot.setStatus(normalizeStatus(request.status()));
        }

        MachineSlot saved = machineSlotRepository.save(slot);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "SLOT_UPDATED",
                "MACHINE_SLOT",
                saved.getSlotId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                null
        ));

        return SlotResponse.from(saved, assignedProduct);
    }

    @Transactional
    public SlotResponse updateSlotStatus(Long machineId, Long slotId, String rawStatus) {
        AuthenticatedUser actor = TenantContext.requireUser();
        findAndAuthorizeMachine(actor, machineId);
        MachineSlot slot = machineSlotRepository.findBySlotIdAndMachineId(slotId, machineId)
                .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND", "Slot not found: " + slotId));
        authorizeBrand(actor, slot.getBrandId());

        String newStatus = normalizeStatus(rawStatus);
        Map<String, Object> before = Map.of("status", slot.getStatus());
        slot.setStatus(newStatus);
        MachineSlot saved = machineSlotRepository.save(slot);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "SLOT_STATUS_UPDATED",
                "MACHINE_SLOT",
                saved.getSlotId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                Map.of("status", saved.getStatus()),
                null
        ));

        Product product = saved.getProductId() != null
                ? productRepository.findById(saved.getProductId()).orElse(null)
                : null;
        return SlotResponse.from(saved, product);
    }

    @Transactional
    public SlotResponse updateSlotPrice(Long slotId, BigDecimal price) {
        AuthenticatedUser actor = TenantContext.requireUser();
        MachineSlot slot = findAndAuthorizeSlot(actor, slotId);
        if (price != null) {
            validatePrice(price);
        }

        Map<String, Object> before = new LinkedHashMap<>();
        before.put("price", slot.getPrice());
        slot.setPrice(price);
        MachineSlot saved = machineSlotRepository.save(slot);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("price", saved.getPrice());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "SLOT_PRICE_UPDATED",
                "MACHINE_SLOT",
                saved.getSlotId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                after,
                null
        ));

        Product product = saved.getProductId() != null
                ? productRepository.findById(saved.getProductId()).orElse(null)
                : null;
        return SlotResponse.from(saved, product);
    }

    @Transactional
    public SlotResponse updateSlotProduct(Long slotId, Long productId) {
        AuthenticatedUser actor = TenantContext.requireUser();
        MachineSlot slot = findAndAuthorizeSlot(actor, slotId);

        Product product = null;
        if (productId != null) {
            product = findAndAuthorizeProductForBrand(productId, slot.getBrandId());
        }

        Map<String, Object> before = new LinkedHashMap<>();
        before.put("productId", slot.getProductId());
        slot.setProductId(productId);
        MachineSlot saved = machineSlotRepository.save(slot);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("productId", saved.getProductId());

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "SLOT_PRODUCT_UPDATED",
                "MACHINE_SLOT",
                saved.getSlotId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                after,
                null
        ));

        return SlotResponse.from(saved, product);
    }

    private List<SlotResponse> toResponses(List<MachineSlot> slots) {
        Set<Long> productIds = slots.stream()
                .map(MachineSlot::getProductId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, Product> productsById = productIds.isEmpty()
                ? Map.of()
                : productRepository.findAllById(productIds).stream()
                .collect(Collectors.toMap(Product::getProductId, Function.identity()));
        return slots.stream()
                .map(slot -> SlotResponse.from(slot, slot.getProductId() != null ? productsById.get(slot.getProductId()) : null))
                .toList();
    }

    private Machine findAndAuthorizeMachine(AuthenticatedUser actor, Long machineId) {
        Machine machine = machineRepository.findById(machineId)
                .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND", "Machine not found: " + machineId));
        authorizeBrand(actor, machine.getBrandId());
        return machine;
    }

    private MachineSlot findAndAuthorizeSlot(AuthenticatedUser actor, Long slotId) {
        MachineSlot slot = machineSlotRepository.findById(slotId)
                .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND", "Slot not found: " + slotId));
        authorizeBrand(actor, slot.getBrandId());
        return slot;
    }

    private Product findAndAuthorizeProductForBrand(Long productId, Long brandId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> ApiException.notFound("PRODUCT_NOT_FOUND", "Product not found: " + productId));
        if (!brandId.equals(product.getBrandId())) {
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Product does not belong to the slot's brand");
        }
        return product;
    }

    private void authorizeBrand(AuthenticatedUser actor, Long brandId) {
        if (!actor.isPlatformAdmin()) {
            if (actor.brandId() == null || !actor.brandId().equals(brandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access slot of another brand");
            }
        }
    }

    private void validatePrice(BigDecimal price) {
        if (price.compareTo(BigDecimal.ZERO) < 0) {
            throw ApiException.badRequest("INVALID_PRICE", "Slot price must be >= 0");
        }
    }

    private String normalizeStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            throw ApiException.badRequest("INVALID_SLOT_STATUS", "Slot status is required");
        }
        String normalized = rawStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_SLOT_STATUSES.contains(normalized)) {
            throw ApiException.badRequest(
                    "INVALID_SLOT_STATUS",
                    "Slot status must be one of: AVAILABLE, EMPTY, LOW, DISABLED"
            );
        }
        return normalized;
    }

    private Map<String, Object> snapshot(MachineSlot slot) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("slotId", slot.getSlotId());
        map.put("machineId", slot.getMachineId());
        map.put("slotNumber", slot.getSlotNumber());
        map.put("productId", slot.getProductId());
        map.put("price", slot.getPrice());
        map.put("lowStockThreshold", slot.getLowStockThreshold());
        map.put("sprayDurationMs", slot.getSprayDurationMs());
        map.put("status", slot.getStatus());
        return map;
    }
}
