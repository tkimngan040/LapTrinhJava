package vn.edu.uth.scentstation.domain.catalog.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.config.AppProperties;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateMachineRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.MachineDetailResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.MachineResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.SlotResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.UpdateMachineRequest;
import vn.edu.uth.scentstation.domain.catalog.entity.Location;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.LocationRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class MachineService {

    public static final Set<String> VALID_OPERATING_STATUSES = Set.of("ACTIVE", "MAINTENANCE", "DISABLED", "ERROR");
    public static final Set<String> VALID_CONNECTIVITY_STATUSES = Set.of("ONLINE", "UNSTABLE", "OFFLINE");
    private static final int DEFAULT_SLOT_COUNT = 4;

    private final MachineRepository machineRepository;
    private final MachineSlotRepository machineSlotRepository;
    private final LocationRepository locationRepository;
    private final ProductRepository productRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;
    private final AppProperties appProperties;

    public MachineService(
            MachineRepository machineRepository,
            MachineSlotRepository machineSlotRepository,
            LocationRepository locationRepository,
            ProductRepository productRepository,
            AuditWriter auditWriter,
            Clock clock,
            AppProperties appProperties
    ) {
        this.machineRepository = machineRepository;
        this.machineSlotRepository = machineSlotRepository;
        this.locationRepository = locationRepository;
        this.productRepository = productRepository;
        this.auditWriter = auditWriter;
        this.clock = clock;
        this.appProperties = appProperties;
    }

    @Transactional(readOnly = true)
    public List<MachineResponse> listMachines(Long brandIdFilter) {
        AuthenticatedUser actor = TenantContext.requireUser();
        List<Machine> machines;
        if (actor.isPlatformAdmin()) {
            machines = brandIdFilter != null
                    ? machineRepository.findByBrandIdOrderByMachineIdAsc(brandIdFilter)
                    : machineRepository.findAllByOrderByMachineIdAsc();
        } else {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (brandIdFilter != null && !brandIdFilter.equals(tenantBrandId)) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access machines of another brand");
            }
            machines = machineRepository.findByBrandIdOrderByMachineIdAsc(tenantBrandId);
        }
        return machines.stream().map(MachineResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public MachineDetailResponse getMachineDetail(Long machineId) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Machine machine = findAndAuthorize(actor, machineId);
        Location location = machine.getLocationId() != null
                ? locationRepository.findById(machine.getLocationId()).orElse(null)
                : null;
        List<MachineSlot> slots = machineSlotRepository.findByMachineIdOrderBySlotNumberAsc(machineId);
        Set<Long> productIds = slots.stream()
                .map(MachineSlot::getProductId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, Product> productsById = productIds.isEmpty()
                ? Map.of()
                : productRepository.findAllById(productIds).stream()
                .collect(Collectors.toMap(Product::getProductId, Function.identity()));

        List<SlotResponse> slotResponses = slots.stream()
                .map(slot -> SlotResponse.from(slot, slot.getProductId() != null ? productsById.get(slot.getProductId()) : null))
                .toList();

        return MachineDetailResponse.from(machine, location, slotResponses);
    }

    @Transactional
    public MachineResponse createMachine(CreateMachineRequest request) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Long targetBrandId = resolveTargetBrandId(actor, request.brandId());

        String serialNumber = requireNonBlank(request.serialNumber(), "INVALID_SERIAL_NUMBER", "Serial number is required");
        String deviceId = requireNonBlank(request.deviceId(), "INVALID_DEVICE_ID", "Device ID is required");

        if (machineRepository.existsBySerialNumber(serialNumber)) {
            throw ApiException.conflict("DUPLICATE_SERIAL_NUMBER", "Machine with serial number already exists: " + serialNumber);
        }
        if (machineRepository.existsByDeviceId(deviceId)) {
            throw ApiException.conflict("DUPLICATE_DEVICE_ID", "Machine with device ID already exists: " + deviceId);
        }

        if (request.locationId() != null) {
            validateLocationBelongsToBrand(request.locationId(), targetBrandId);
        }

        String operatingStatus = request.operatingStatus() != null && !request.operatingStatus().isBlank()
                ? normalizeOperatingStatus(request.operatingStatus())
                : "ACTIVE";

        Machine machine = new Machine();
        machine.setBrandId(targetBrandId);
        machine.setLocationId(request.locationId());
        machine.setSerialNumber(serialNumber);
        machine.setDeviceId(deviceId);
        machine.setFirmwareVersion(trimToNull(request.firmwareVersion()));
        machine.setConnectivityStatus("OFFLINE");
        machine.setOperatingStatus(operatingStatus);
        machine.setCreatedAt(Instant.now(clock));
        machine.setConfigVersion(trimToNull(request.configVersion()));

        Machine saved = machineRepository.save(machine);

        int slotCount = request.slotCount() != null ? request.slotCount() : DEFAULT_SLOT_COUNT;
        if (slotCount < 1 || slotCount > 32) {
            throw ApiException.badRequest("INVALID_SLOT_COUNT", "Slot count must be between 1 and 32");
        }
        List<MachineSlot> initialSlots = new ArrayList<>(slotCount);
        for (int i = 1; i <= slotCount; i++) {
            MachineSlot slot = new MachineSlot();
            slot.setBrandId(targetBrandId);
            slot.setMachineId(saved.getMachineId());
            slot.setSlotNumber(i);
            slot.setLowStockThreshold(BigDecimal.TEN);
            slot.setSprayDurationMs(800);
            slot.setStatus("EMPTY");
            initialSlots.add(slot);
        }
        machineSlotRepository.saveAll(initialSlots);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "MACHINE_CREATED",
                "MACHINE",
                saved.getMachineId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                snapshot(saved),
                null
        ));

        return MachineResponse.from(saved);
    }

    @Transactional
    public MachineResponse updateMachine(Long machineId, UpdateMachineRequest request) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Machine machine = findAndAuthorize(actor, machineId);
        Map<String, Object> before = snapshot(machine);

        if (request.locationId() != null) {
            validateLocationBelongsToBrand(request.locationId(), machine.getBrandId());
            machine.setLocationId(request.locationId());
        }
        if (request.firmwareVersion() != null) {
            machine.setFirmwareVersion(trimToNull(request.firmwareVersion()));
        }
        if (request.operatingStatus() != null && !request.operatingStatus().isBlank()) {
            machine.setOperatingStatus(normalizeOperatingStatus(request.operatingStatus()));
        }
        if (request.configVersion() != null) {
            machine.setConfigVersion(trimToNull(request.configVersion()));
        }

        Machine saved = machineRepository.save(machine);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "MACHINE_UPDATED",
                "MACHINE",
                saved.getMachineId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                null
        ));

        return MachineResponse.from(saved);
    }

    @Transactional
    public MachineResponse updateMachineStatus(Long machineId, String rawOperatingStatus) {
        AuthenticatedUser actor = TenantContext.requireUser();
        Machine machine = findAndAuthorize(actor, machineId);
        String newStatus = normalizeOperatingStatus(rawOperatingStatus);

        Map<String, Object> before = Map.of("operatingStatus", machine.getOperatingStatus());
        machine.setOperatingStatus(newStatus);
        Machine saved = machineRepository.save(machine);

        auditWriter.write(new AuditEntry(
                actor.userId(),
                actor.email(),
                saved.getBrandId(),
                "MACHINE_STATUS_UPDATED",
                "MACHINE",
                saved.getMachineId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                Map.of("operatingStatus", saved.getOperatingStatus()),
                null
        ));

        return MachineResponse.from(saved);
    }

    /**
     * Records a device heartbeat coming from MQTT (unauthenticated device plane,
     * no HTTP TenantContext). Returns true when a known machine was updated.
     */
    @Transactional
    public boolean recordHeartbeat(String deviceId) {
        if (deviceId == null || deviceId.isBlank()) {
            return false;
        }
        return machineRepository.findByDeviceId(deviceId.trim())
                .map(machine -> {
                    machine.setConnectivityStatus("ONLINE");
                    machine.setLastSeenAt(Instant.now(clock));
                    machineRepository.save(machine);
                    return true;
                })
                .orElse(false);
    }

    /**
     * Marks machines whose last heartbeat is older than the configured timeout as OFFLINE.
     */
    @Transactional
    public int markStaleMachinesOffline() {
        int timeoutSeconds = appProperties.mqtt().heartbeatTimeoutSeconds();
        Instant cutoff = Instant.now(clock).minusSeconds(timeoutSeconds);
        List<Machine> staleMachines = machineRepository.findByConnectivityStatusInAndLastSeenAtBefore(
                List.of("ONLINE", "UNSTABLE"),
                cutoff
        );
        if (staleMachines.isEmpty()) {
            return 0;
        }
        for (Machine machine : staleMachines) {
            machine.setConnectivityStatus("OFFLINE");
        }
        machineRepository.saveAll(staleMachines);
        return staleMachines.size();
    }

    private Machine findAndAuthorize(AuthenticatedUser actor, Long machineId) {
        Machine machine = machineRepository.findById(machineId)
                .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND", "Machine not found: " + machineId));
        if (!actor.isPlatformAdmin()) {
            Long tenantBrandId = requireTenantBrandId(actor);
            if (!tenantBrandId.equals(machine.getBrandId())) {
                throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access machine of another brand");
            }
        }
        return machine;
    }

    private void validateLocationBelongsToBrand(Long locationId, Long brandId) {
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> ApiException.notFound("LOCATION_NOT_FOUND", "Location not found: " + locationId));
        if (!brandId.equals(location.getBrandId())) {
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Location does not belong to the machine's brand");
        }
    }

    private Long resolveTargetBrandId(AuthenticatedUser actor, Long requestedBrandId) {
        if (actor.isPlatformAdmin()) {
            if (requestedBrandId == null) {
                throw ApiException.badRequest("BRAND_ID_REQUIRED", "brandId is required for platform administrators");
            }
            return requestedBrandId;
        }
        Long tenantBrandId = requireTenantBrandId(actor);
        if (requestedBrandId != null && !requestedBrandId.equals(tenantBrandId)) {
            throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot create machine for another brand");
        }
        return tenantBrandId;
    }

    private Long requireTenantBrandId(AuthenticatedUser actor) {
        if (actor.brandId() == null) {
            throw ApiException.forbidden("TENANT_REQUIRED", "User is not associated with a brand");
        }
        return actor.brandId();
    }

    private String normalizeOperatingStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            throw ApiException.badRequest("INVALID_MACHINE_STATUS", "Operating status is required");
        }
        String normalized = rawStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_OPERATING_STATUSES.contains(normalized)) {
            throw ApiException.badRequest(
                    "INVALID_MACHINE_STATUS",
                    "Operating status must be one of: ACTIVE, MAINTENANCE, DISABLED, ERROR"
            );
        }
        return normalized;
    }

    private String requireNonBlank(String value, String code, String message) {
        if (value == null || value.isBlank()) {
            throw ApiException.badRequest(code, message);
        }
        return value.trim();
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Map<String, Object> snapshot(Machine machine) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("machineId", machine.getMachineId());
        map.put("brandId", machine.getBrandId());
        map.put("locationId", machine.getLocationId());
        map.put("serialNumber", machine.getSerialNumber());
        map.put("deviceId", machine.getDeviceId());
        map.put("firmwareVersion", machine.getFirmwareVersion());
        map.put("connectivityStatus", machine.getConnectivityStatus());
        map.put("operatingStatus", machine.getOperatingStatus());
        map.put("configVersion", machine.getConfigVersion());
        return map;
    }
}
