package vn.edu.uth.scentstation.domain.inventory.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.domain.inventory.dto.StockLevelResponse;
import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBottle;
import vn.edu.uth.scentstation.domain.inventory.repository.InventoryBottleRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class StockLevelService {

    private static final int DEFAULT_THRESHOLD_ML = 10;

    private final MachineRepository machineRepository;
    private final MachineSlotRepository machineSlotRepository;
    private final InventoryBottleRepository bottleRepository;
    private final ProductRepository productRepository;

    public StockLevelService(
            MachineRepository machineRepository,
            MachineSlotRepository machineSlotRepository,
            InventoryBottleRepository bottleRepository,
            ProductRepository productRepository
    ) {
        this.machineRepository = machineRepository;
        this.machineSlotRepository = machineSlotRepository;
        this.bottleRepository = bottleRepository;
        this.productRepository = productRepository;
    }

    @Transactional(readOnly = true)
    public List<StockLevelResponse> listStockLevels(Long machineId, boolean lowStockOnly) {
        AuthenticatedUser user = TenantContext.requireUser();
        List<Machine> machines = user.isPlatformAdmin()
                ? machineRepository.findAll()
                : machineRepository.findByBrandId(user.brandId());

        if (machineId != null) {
            machines = machines.stream()
                    .filter(m -> Objects.equals(m.getMachineId(), machineId))
                    .toList();
        }
        if (machines.isEmpty()) {
            return List.of();
        }

        List<MachineSlot> allSlots = new ArrayList<>();
        Map<Long, Machine> machineById = new HashMap<>();
        for (Machine m : machines) {
            machineById.put(m.getMachineId(), m);
            allSlots.addAll(machineSlotRepository.findByMachineIdOrderBySlotNumberAsc(m.getMachineId()));
        }
        if (allSlots.isEmpty()) {
            return List.of();
        }

        List<Long> slotIds = allSlots.stream().map(MachineSlot::getSlotId).toList();
        Map<Long, InventoryBottle> bottleBySlotId = new HashMap<>();
        for (InventoryBottle bottle : bottleRepository.findBySlotIdIn(slotIds)) {
            if (bottle.getSlotId() != null) {
                bottleBySlotId.put(bottle.getSlotId(), bottle);
            }
        }

        Map<Long, String> productNames = new HashMap<>();
        List<Product> products = user.isPlatformAdmin()
                ? productRepository.findAll()
                : productRepository.findByBrandId(user.brandId());
        for (Product product : products) {
            productNames.put(product.getProductId(), product.getName());
        }

        List<StockLevelResponse> results = new ArrayList<>(allSlots.size());
        for (MachineSlot slot : allSlots) {
            Machine machine = machineById.get(slot.getMachineId());
            InventoryBottle bottle = bottleBySlotId.get(slot.getSlotId());

            int threshold = slot.getLowStockThreshold() != null
                    ? slot.getLowStockThreshold().intValue()
                    : DEFAULT_THRESHOLD_ML;
            Integer initialMl = bottle != null ? bottle.getInitialQuantityMl() : 0;
            Integer remainingMl = bottle != null ? bottle.getRemainingQuantityMl() : 0;
            double fillPct = (initialMl != null && initialMl > 0 && remainingMl != null)
                    ? Math.round((remainingMl * 1000.0) / initialMl) / 10.0
                    : 0.0;
            boolean lowStock = bottle == null || remainingMl <= threshold;

            if (lowStockOnly && !lowStock) {
                continue;
            }

            Long productId = bottle != null && bottle.getProductId() != null
                    ? bottle.getProductId()
                    : slot.getProductId();

            results.add(new StockLevelResponse(
                    machine.getMachineId(),
                    machine.getSerialNumber(),
                    machine.getDeviceId(),
                    slot.getSlotId(),
                    slot.getSlotNumber(),
                    slot.getStatus(),
                    productId,
                    productId != null ? productNames.get(productId) : null,
                    bottle != null ? bottle.getBottleId() : null,
                    bottle != null ? bottle.getBottleCode() : null,
                    bottle != null ? bottle.getStatus() : null,
                    initialMl,
                    remainingMl,
                    threshold,
                    fillPct,
                    lowStock
            ));
        }

        return results;
    }
}
