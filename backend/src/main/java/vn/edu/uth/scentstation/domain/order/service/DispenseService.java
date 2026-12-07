package vn.edu.uth.scentstation.domain.order.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.contract.DiagnosticDispatcher;
import vn.edu.uth.scentstation.common.contract.InventoryConsumption;
import vn.edu.uth.scentstation.config.AppProperties;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;
import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;
import vn.edu.uth.scentstation.domain.order.repository.CustomerOrderRepository;
import vn.edu.uth.scentstation.domain.order.repository.DispenseCommandRepository;
import vn.edu.uth.scentstation.iot.CommandSigner;
import vn.edu.uth.scentstation.iot.DeviceCommandPublisher;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class DispenseService implements DiagnosticDispatcher {

    private static final Logger log = LoggerFactory.getLogger(DispenseService.class);

    public static final String STATUS_ISSUED = "ISSUED";
    public static final String STATUS_ACKNOWLEDGED = "ACKNOWLEDGED";
    public static final String STATUS_REJECTED = "REJECTED";
    public static final String STATUS_SUCCEEDED = "SUCCEEDED";
    public static final String STATUS_FAILED = "FAILED";
    public static final String STATUS_TIMED_OUT = "TIMED_OUT";

    public static final String PURPOSE_CUSTOMER = "CUSTOMER";
    public static final String PURPOSE_DIAGNOSTIC = "DIAGNOSTIC";

    private static final List<String> ACTIVE_STATUSES = List.of(STATUS_ISSUED, STATUS_ACKNOWLEDGED);
    private static final Set<String> TERMINAL_STATUSES = Set.of(
            STATUS_REJECTED, STATUS_SUCCEEDED, STATUS_FAILED, STATUS_TIMED_OUT
    );

    private final DispenseCommandRepository dispenseCommandRepository;
    private final CustomerOrderRepository orderRepository;
    private final MachineRepository machineRepository;
    private final MachineSlotRepository slotRepository;
    private final OrderService orderService;
    private final AppProperties appProperties;
    private final Clock clock;
    private final DeviceCommandPublisher directPublisher;
    private final ObjectProvider<DeviceCommandPublisher> publisherProvider;
    private final InventoryConsumption directInventoryConsumption;
    private final ObjectProvider<InventoryConsumption> inventoryConsumptionProvider;

    @Autowired
    public DispenseService(
            DispenseCommandRepository dispenseCommandRepository,
            CustomerOrderRepository orderRepository,
            MachineRepository machineRepository,
            MachineSlotRepository slotRepository,
            OrderService orderService,
            AppProperties appProperties,
            Clock clock,
            ObjectProvider<DeviceCommandPublisher> publisherProvider,
            ObjectProvider<InventoryConsumption> inventoryConsumptionProvider
    ) {
        this.dispenseCommandRepository = dispenseCommandRepository;
        this.orderRepository = orderRepository;
        this.machineRepository = machineRepository;
        this.slotRepository = slotRepository;
        this.orderService = orderService;
        this.appProperties = appProperties;
        this.clock = clock;
        this.directPublisher = null;
        this.publisherProvider = publisherProvider;
        this.directInventoryConsumption = null;
        this.inventoryConsumptionProvider = inventoryConsumptionProvider;
    }

    /** Package-private constructor for unit testing without Spring ObjectProvider wiring. */
    DispenseService(
            DispenseCommandRepository dispenseCommandRepository,
            CustomerOrderRepository orderRepository,
            MachineRepository machineRepository,
            MachineSlotRepository slotRepository,
            OrderService orderService,
            AppProperties appProperties,
            Clock clock,
            DeviceCommandPublisher directPublisher,
            InventoryConsumption directInventoryConsumption
    ) {
        this.dispenseCommandRepository = dispenseCommandRepository;
        this.orderRepository = orderRepository;
        this.machineRepository = machineRepository;
        this.slotRepository = slotRepository;
        this.orderService = orderService;
        this.appProperties = appProperties;
        this.clock = clock;
        this.directPublisher = directPublisher;
        this.publisherProvider = null;
        this.directInventoryConsumption = directInventoryConsumption;
        this.inventoryConsumptionProvider = null;
    }

    @Transactional
    public DispenseCommand issueForPaidOrder(CustomerOrder order) {
        if (order == null || order.getOrderId() == null) {
            throw ApiException.badRequest("Order is required");
        }
        if (!OrderService.STATUS_PAID.equals(order.getStatus())) {
            throw ApiException.conflict("ORDER_NOT_PAID",
                    "Cannot issue dispense command for order in status " + order.getStatus());
        }

        // Prevent duplicate in-flight commands for the same order (BR6 idempotency)
        List<DispenseCommand> active = dispenseCommandRepository
                .findByOrderIdAndStatusIn(order.getOrderId(), ACTIVE_STATUSES);
        if (!active.isEmpty()) {
            log.info("Order {} already has an in-flight dispense command {}; returning existing",
                    order.getOrderId(), active.get(0).getCommandReference());
            return active.get(0);
        }

        boolean alreadySucceeded = dispenseCommandRepository.findByOrderId(order.getOrderId()).stream()
                .anyMatch(cmd -> STATUS_SUCCEEDED.equals(cmd.getStatus()));
        if (alreadySucceeded) {
            throw ApiException.conflict("ALREADY_DISPENSED",
                    "Order " + order.getOrderId() + " already has a succeeded dispense command");
        }

        Machine machine = machineRepository.findById(order.getMachineId())
                .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                        "Machine not found: " + order.getMachineId()));
        MachineSlot slot = slotRepository.findById(order.getSlotId())
                .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND",
                        "Machine slot not found: " + order.getSlotId()));

        Instant now = Instant.now(clock);
        Instant expiresAt = now.plusSeconds(appProperties.dispensing().commandTtlSeconds());

        DispenseCommand command = new DispenseCommand();
        command.setBrandId(order.getBrandId());
        command.setOrderId(order.getOrderId());
        command.setMachineId(machine.getMachineId());
        command.setSlotId(slot.getSlotId());
        command.setCommandReference(generateReference("CMD"));
        command.setIdempotencyKey("ORD-" + order.getOrderId() + "-" + shortToken());
        command.setDoseMl(appProperties.dispensing().doseMl());
        command.setSprayDurationMs(slot.getSprayDurationMs() != null ? slot.getSprayDurationMs() : 800);
        command.setPurpose(PURPOSE_CUSTOMER);
        command.setStatus(STATUS_ISSUED);
        command.setExpiresAt(expiresAt);
        command.setIssuedAt(now);
        command.setCreatedAt(now);
        command.setInventoryApplied(false);

        Map<String, Object> signedPayload = buildSignedPayload(command, machine.getDeviceId(), slot.getSlotNumber());
        command.setSignature(String.valueOf(signedPayload.get(CommandSigner.SIGNATURE_FIELD)));

        DispenseCommand saved = dispenseCommandRepository.save(command);
        orderService.transition(order, OrderService.STATUS_DISPENSING, null);
        publishToDevice(machine.getDeviceId(), signedPayload);
        return saved;
    }

    @Override
    @Transactional
    public Long issueDiagnosticSpray(Long slotId, Long operatorId) {
        if (slotId == null) {
            throw ApiException.badRequest("slotId is required");
        }
        if (operatorId == null) {
            throw ApiException.badRequest("operatorId is required");
        }

        MachineSlot slot = slotRepository.findById(slotId)
                .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND",
                        "Machine slot not found: " + slotId));
        Machine machine = machineRepository.findById(slot.getMachineId())
                .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                        "Machine not found: " + slot.getMachineId()));

        Instant now = Instant.now(clock);
        Instant expiresAt = now.plusSeconds(appProperties.dispensing().commandTtlSeconds());

        DispenseCommand command = new DispenseCommand();
        command.setBrandId(slot.getBrandId());
        command.setOrderId(null);
        command.setMachineId(machine.getMachineId());
        command.setSlotId(slot.getSlotId());
        command.setCommandReference(generateReference("DIAG"));
        command.setIdempotencyKey("DIAG-" + slotId + "-" + shortToken());
        command.setDoseMl(appProperties.dispensing().doseMl());
        command.setSprayDurationMs(slot.getSprayDurationMs() != null ? slot.getSprayDurationMs() : 800);
        command.setPurpose(PURPOSE_DIAGNOSTIC);
        command.setRequestedBy(operatorId);
        command.setStatus(STATUS_ISSUED);
        command.setExpiresAt(expiresAt);
        command.setIssuedAt(now);
        command.setCreatedAt(now);
        command.setInventoryApplied(false);

        Map<String, Object> signedPayload = buildSignedPayload(command, machine.getDeviceId(), slot.getSlotNumber());
        command.setSignature(String.valueOf(signedPayload.get(CommandSigner.SIGNATURE_FIELD)));

        DispenseCommand saved = dispenseCommandRepository.save(command);
        publishToDevice(machine.getDeviceId(), signedPayload);
        return saved.getCommandId();
    }

    @Transactional
    public void handleAck(String deviceId, JsonNode payload) {
        if (payload == null || payload.isNull()) {
            log.warn("Ignoring empty ACK payload from device {}", deviceId);
            return;
        }
        Optional<DispenseCommand> optionalCommand = findCommandFromPayload(payload);
        if (optionalCommand.isEmpty()) {
            log.warn("Received ACK from device {} for unknown command payload: {}", deviceId, payload);
            return;
        }

        DispenseCommand command = optionalCommand.get();
        if (!isFromCommandDevice(command, deviceId, payload)) {
            log.warn("Ignoring ACK for command {} from unexpected device {}",
                    command.getCommandReference(), deviceId);
            return;
        }
        if (TERMINAL_STATUSES.contains(command.getStatus())) {
            log.debug("Ignoring ACK for already-terminal command {} (status={})",
                    command.getCommandReference(), command.getStatus());
            return;
        }

        boolean accepted = payload.path("accepted").asBoolean(false);
        String reason = textOrNull(payload, "reason");
        Instant now = Instant.now(clock);

        if (accepted) {
            command.setStatus(STATUS_ACKNOWLEDGED);
            command.setAcknowledgedAt(now);
            dispenseCommandRepository.save(command);
        } else {
            command.setStatus(STATUS_REJECTED);
            command.setCompletedAt(now);
            command.setFailureReason(reason != null ? reason : "Rejected by device");
            dispenseCommandRepository.save(command);

            if (command.getOrderId() != null) {
                orderRepository.findById(command.getOrderId()).ifPresent(order -> {
                    if (OrderService.STATUS_DISPENSING.equals(order.getStatus())) {
                        orderService.transition(order, OrderService.STATUS_FAILED, command.getFailureReason());
                    }
                });
            }
        }
    }

    @Transactional
    public void handleResult(String deviceId, JsonNode payload) {
        if (payload == null || payload.isNull()) {
            log.warn("Ignoring empty RESULT payload from device {}", deviceId);
            return;
        }
        Optional<DispenseCommand> optionalCommand = findCommandFromPayload(payload);
        if (optionalCommand.isEmpty()) {
            log.warn("Received RESULT from device {} for unknown command payload: {}", deviceId, payload);
            return;
        }

        DispenseCommand command = optionalCommand.get();
        if (!isFromCommandDevice(command, deviceId, payload)) {
            log.warn("Ignoring RESULT for command {} from unexpected device {}",
                    command.getCommandReference(), deviceId);
            return;
        }
        // NFR3.4 idempotency: if the command is already in a terminal state, ignore duplicate results
        if (TERMINAL_STATUSES.contains(command.getStatus())) {
            log.info("Ignoring duplicate RESULT for terminal command {} (status={})",
                    command.getCommandReference(), command.getStatus());
            return;
        }

        boolean success = payload.path("success").asBoolean(false);
        String resultCode = textOrNull(payload, "resultCode");
        String reason = textOrNull(payload, "reason");
        Instant now = Instant.now(clock);

        command.setCompletedAt(now);
        command.setResultCode(resultCode);

        if (success) {
            command.setStatus(STATUS_SUCCEEDED);
            dispenseCommandRepository.save(command);

            InventoryConsumption inventoryConsumption = resolveInventoryConsumption();
            boolean inventoryFailed = false;
            String inventoryError = null;

            if (inventoryConsumption == null) {
                inventoryFailed = true;
                inventoryError = "Inventory consumption handler is unavailable";
                log.error("{} for command {}", inventoryError, command.getCommandReference());
            } else if (!Boolean.TRUE.equals(command.getInventoryApplied())) {
                try {
                    inventoryConsumption.recordConfirmedSpray(command.getCommandId());
                    command.setInventoryApplied(true);
                    dispenseCommandRepository.save(command);
                } catch (RuntimeException ex) {
                    inventoryFailed = true;
                    inventoryError = "Inventory deduction failed: " + ex.getMessage();
                    log.error("Inventory deduction failed for command {}: {}",
                            command.getCommandReference(), ex.getMessage(), ex);
                    command.setFailureReason(inventoryError);
                    dispenseCommandRepository.save(command);
                }
            }

            if (command.getOrderId() != null) {
                final boolean moveToUncertain = inventoryFailed;
                final String errorReason = inventoryError;
                orderRepository.findById(command.getOrderId()).ifPresent(order -> {
                    if (OrderService.STATUS_DISPENSING.equals(order.getStatus())) {
                        if (moveToUncertain) {
                            orderService.transition(order, OrderService.STATUS_UNCERTAIN, errorReason);
                        } else {
                            orderService.transition(order, OrderService.STATUS_DISPENSED, null);
                        }
                    }
                });
            }
        } else {
            command.setStatus(STATUS_FAILED);
            String failure = reason != null ? reason : (resultCode != null ? resultCode : "Device reported failure");
            command.setFailureReason(failure);
            dispenseCommandRepository.save(command);

            if (command.getOrderId() != null) {
                orderRepository.findById(command.getOrderId()).ifPresent(order -> {
                    if (OrderService.STATUS_DISPENSING.equals(order.getStatus())) {
                        orderService.transition(order, OrderService.STATUS_FAILED, failure);
                    }
                });
            }
        }
    }

    /**
     * Transitions stale in-flight commands to TIMED_OUT and their orders to UNCERTAIN.
     * NEVER retries or issues a second spray command (BR14 / NFR4.5).
     */
    @Transactional
    @Scheduled(fixedDelay = 15000)
    public int timeOutStaleCommands() {
        Instant now = Instant.now(clock);
        Instant cutoff = now.minusSeconds(appProperties.dispensing().resultTimeoutSeconds());
        List<DispenseCommand> stale = dispenseCommandRepository
                .findByStatusInAndIssuedAtBefore(ACTIVE_STATUSES, cutoff);

        int count = 0;
        for (DispenseCommand command : stale) {
            command.setStatus(STATUS_TIMED_OUT);
            command.setCompletedAt(now);
            command.setFailureReason("Dispense result timed out");
            dispenseCommandRepository.save(command);

            if (command.getOrderId() != null) {
                orderRepository.findById(command.getOrderId()).ifPresent(order -> {
                    if (OrderService.STATUS_DISPENSING.equals(order.getStatus())) {
                        orderService.transition(order, OrderService.STATUS_UNCERTAIN,
                                "Dispense result timed out; manual review required");
                    }
                });
            }
            count++;
        }
        return count;
    }

    private Map<String, Object> buildSignedPayload(DispenseCommand command, String deviceId, Integer slotNumber) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("commandReference", command.getCommandReference());
        payload.put("idempotencyKey", command.getIdempotencyKey());
        payload.put("deviceId", deviceId);
        payload.put("slotNumber", slotNumber);
        payload.put("doseMl", command.getDoseMl());
        payload.put("sprayDurationMs", command.getSprayDurationMs());
        payload.put("purpose", command.getPurpose());
        payload.put("expiresAt", command.getExpiresAt().toString());

        CommandSigner signer = new CommandSigner(appProperties.mqtt().commandSecret());
        String signature = signer.sign(payload);
        payload.put(CommandSigner.SIGNATURE_FIELD, signature);
        return payload;
    }

    private void publishToDevice(String deviceId, Map<String, Object> signedPayload) {
        DeviceCommandPublisher publisher = resolvePublisher();
        if (publisher == null) {
            log.warn("No DeviceCommandPublisher bean configured; command {} was persisted but not published over MQTT",
                    signedPayload.get("commandReference"));
            return;
        }
        publisher.publishCommand(deviceId, signedPayload);
    }

    private DeviceCommandPublisher resolvePublisher() {
        if (directPublisher != null) {
            return directPublisher;
        }
        return publisherProvider != null ? publisherProvider.getIfAvailable() : null;
    }

    private InventoryConsumption resolveInventoryConsumption() {
        if (directInventoryConsumption != null) {
            return directInventoryConsumption;
        }
        return inventoryConsumptionProvider != null ? inventoryConsumptionProvider.getIfAvailable() : null;
    }

    private Optional<DispenseCommand> findCommandFromPayload(JsonNode payload) {
        String idempotencyKey = textOrNull(payload, "idempotencyKey");
        if (idempotencyKey != null) {
            Optional<DispenseCommand> byKey = dispenseCommandRepository.findByIdempotencyKey(idempotencyKey);
            if (byKey.isPresent()) {
                return byKey;
            }
        }
        String commandReference = textOrNull(payload, "commandReference");
        if (commandReference != null) {
            return dispenseCommandRepository.findByCommandReference(commandReference);
        }
        return Optional.empty();
    }

    private boolean isFromCommandDevice(DispenseCommand command, String topicDeviceId, JsonNode payload) {
        String payloadDeviceId = textOrNull(payload, "deviceId");
        if (topicDeviceId == null || topicDeviceId.isBlank()
                || payloadDeviceId == null
                || !topicDeviceId.trim().equals(payloadDeviceId.trim())) {
            return false;
        }

        return machineRepository.findById(command.getMachineId())
                .map(machine -> machine.getDeviceId() != null
                        && topicDeviceId.trim().equals(machine.getDeviceId().trim()))
                .orElse(false);
    }

    private String textOrNull(JsonNode node, String field) {
        JsonNode child = node.get(field);
        if (child == null || child.isNull()) {
            return null;
        }
        String text = child.asText();
        return (text == null || text.isBlank()) ? null : text;
    }

    private String generateReference(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase(Locale.ROOT);
    }

    private String shortToken() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
    }
}
