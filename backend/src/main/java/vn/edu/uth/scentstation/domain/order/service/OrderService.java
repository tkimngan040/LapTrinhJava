package vn.edu.uth.scentstation.domain.order.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.config.AppProperties;
import vn.edu.uth.scentstation.domain.catalog.dto.EffectivePrice;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.domain.catalog.service.CampaignService;
import vn.edu.uth.scentstation.domain.order.dto.CreateOrderRequest;
import vn.edu.uth.scentstation.domain.order.dto.DispenseCommandResponse;
import vn.edu.uth.scentstation.domain.order.dto.KioskMenuResponse;
import vn.edu.uth.scentstation.domain.order.dto.OrderDetailResponse;
import vn.edu.uth.scentstation.domain.order.dto.OrderResponse;
import vn.edu.uth.scentstation.domain.order.dto.OrderStatusEventResponse;
import vn.edu.uth.scentstation.domain.order.dto.PaymentResponse;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;
import vn.edu.uth.scentstation.domain.order.entity.OrderStatusEvent;
import vn.edu.uth.scentstation.domain.order.repository.CustomerOrderRepository;
import vn.edu.uth.scentstation.domain.order.repository.DispenseCommandRepository;
import vn.edu.uth.scentstation.domain.order.repository.OrderStatusEventRepository;
import vn.edu.uth.scentstation.domain.order.repository.PaymentRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class OrderService {

    public static final String STATUS_PENDING = "PENDING";
    public static final String STATUS_PAID = "PAID";
    public static final String STATUS_DISPENSING = "DISPENSING";
    public static final String STATUS_DISPENSED = "DISPENSED";
    public static final String STATUS_FAILED = "FAILED";
    public static final String STATUS_UNCERTAIN = "UNCERTAIN";
    public static final String STATUS_CANCELLED = "CANCELLED";
    public static final String STATUS_EXPIRED = "EXPIRED";
    public static final String STATUS_REFUNDED = "REFUNDED";

    private static final String DEFAULT_CURRENCY = "VND";
    private static final Set<String> ORDERABLE_SLOT_STATUSES = Set.of("AVAILABLE", "LOW");

    /**
     * Strict 9-state order state machine.
     * UNCERTAIN has an empty automated transition set: it can ONLY be left via manual human review.
     */
    private static final Map<String, Set<String>> ALLOWED_AUTOMATED_TRANSITIONS = Map.of(
            STATUS_PENDING, Set.of(STATUS_PAID, STATUS_CANCELLED, STATUS_EXPIRED),
            STATUS_PAID, Set.of(STATUS_DISPENSING),
            STATUS_DISPENSING, Set.of(STATUS_DISPENSED, STATUS_FAILED, STATUS_UNCERTAIN),
            STATUS_FAILED, Set.of(STATUS_REFUNDED),
            STATUS_UNCERTAIN, Set.of(),
            STATUS_DISPENSED, Set.of(),
            STATUS_CANCELLED, Set.of(),
            STATUS_EXPIRED, Set.of(),
            STATUS_REFUNDED, Set.of()
    );

    private final CustomerOrderRepository orderRepository;
    private final OrderStatusEventRepository eventRepository;
    private final PaymentRepository paymentRepository;
    private final DispenseCommandRepository dispenseCommandRepository;
    private final MachineRepository machineRepository;
    private final MachineSlotRepository slotRepository;
    private final ProductRepository productRepository;
    private final CampaignService campaignService;
    private final AppProperties appProperties;
    private final Clock clock;

    public OrderService(
            CustomerOrderRepository orderRepository,
            OrderStatusEventRepository eventRepository,
            PaymentRepository paymentRepository,
            DispenseCommandRepository dispenseCommandRepository,
            MachineRepository machineRepository,
            MachineSlotRepository slotRepository,
            ProductRepository productRepository,
            CampaignService campaignService,
            AppProperties appProperties,
            Clock clock
    ) {
        this.orderRepository = orderRepository;
        this.eventRepository = eventRepository;
        this.paymentRepository = paymentRepository;
        this.dispenseCommandRepository = dispenseCommandRepository;
        this.machineRepository = machineRepository;
        this.slotRepository = slotRepository;
        this.productRepository = productRepository;
        this.campaignService = campaignService;
        this.appProperties = appProperties;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public KioskMenuResponse getKioskMenu(String deviceId) {
        if (deviceId == null || deviceId.isBlank()) {
            throw ApiException.badRequest("deviceId is required");
        }
        Machine machine = machineRepository.findByDeviceId(deviceId.trim())
                .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                        "Machine not found for deviceId: " + deviceId));

        boolean acceptingOrders = isMachineAcceptingOrders(machine);
        List<MachineSlot> slots = slotRepository.findByMachineIdOrderBySlotNumberAsc(machine.getMachineId());

        List<KioskMenuResponse.KioskSlotItem> items = slots.stream()
                .map(slot -> toKioskSlotItem(slot, acceptingOrders))
                .toList();

        return new KioskMenuResponse(
                machine.getMachineId(),
                machine.getDeviceId(),
                machine.getSerialNumber(),
                machine.getConnectivityStatus(),
                machine.getOperatingStatus(),
                acceptingOrders,
                items
        );
    }

    @Transactional
    public OrderResponse createOrder(CreateOrderRequest request) {
        Machine machine = machineRepository.findByDeviceId(request.deviceId().trim())
                .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                        "Machine not found for deviceId: " + request.deviceId()));

        if (!isMachineAcceptingOrders(machine)) {
            throw ApiException.conflict("MACHINE_UNAVAILABLE",
                    "Machine is not accepting orders (connectivity=" + machine.getConnectivityStatus()
                            + ", operating=" + machine.getOperatingStatus() + ")");
        }

        MachineSlot slot = slotRepository.findById(request.slotId())
                .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND",
                        "Machine slot not found: " + request.slotId()));

        if (!slot.getMachineId().equals(machine.getMachineId())) {
            throw ApiException.badRequest("SLOT_MACHINE_MISMATCH",
                    "Slot " + slot.getSlotId() + " does not belong to machine " + machine.getDeviceId());
        }

        if (!ORDERABLE_SLOT_STATUSES.contains(slot.getStatus()) || slot.getProductId() == null) {
            throw ApiException.conflict("SLOT_UNAVAILABLE",
                    "Slot " + slot.getSlotNumber() + " is not available for ordering (status=" + slot.getStatus() + ")");
        }

        Product product = productRepository.findById(slot.getProductId())
                .orElseThrow(() -> ApiException.notFound("PRODUCT_NOT_FOUND",
                        "Product not found: " + slot.getProductId()));

        if (!"ACTIVE".equals(product.getStatus())) {
            throw ApiException.conflict("PRODUCT_UNAVAILABLE",
                    "Product is not active: " + product.getName());
        }

        BigDecimal basePrice = slot.getPrice() != null ? slot.getPrice() : product.getPricePerSpray();
        if (basePrice == null || basePrice.compareTo(BigDecimal.ZERO) < 0) {
            throw ApiException.conflict("INVALID_PRICE", "Slot price is invalid");
        }

        // Requirement 2 allows a brand to run a promotion, a free trial, or a
        // temporary price. Pricing goes through CampaignService so there is a
        // single code path a campaign cannot be bypassed on, and the figure it
        // returns is frozen into the order below: the business rule is that the
        // price of an order is fixed when the order is created.
        EffectivePrice effectivePrice = campaignService.resolveEffectivePrice(
                machine.getBrandId(),
                slot.getSlotId(),
                machine.getMachineId(),
                product.getProductId(),
                basePrice
        );
        BigDecimal priceSnapshot = effectivePrice.price();
        if (priceSnapshot == null || priceSnapshot.compareTo(BigDecimal.ZERO) < 0) {
            throw ApiException.conflict("INVALID_PRICE", "Resolved campaign price is invalid");
        }

        Instant now = Instant.now(clock);
        Instant expiresAt = now.plusSeconds(appProperties.order().ttlSeconds());

        CustomerOrder order = new CustomerOrder();
        order.setBrandId(machine.getBrandId());
        order.setMachineId(machine.getMachineId());
        order.setSlotId(slot.getSlotId());
        order.setProductId(product.getProductId());
        order.setStatus(STATUS_PENDING);
        order.setPriceSnapshot(priceSnapshot);
        order.setCurrency(DEFAULT_CURRENCY);
        order.setPaymentRef(generatePaymentRef());
        order.setExpiresAt(expiresAt);
        order.setCreatedAt(now);

        CustomerOrder saved = orderRepository.save(order);
        recordStatusEvent(saved.getOrderId(), null, STATUS_PENDING, now);
        return OrderResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public OrderResponse getPublicOrder(Long orderId) {
        CustomerOrder order = orderRepository.findById(orderId)
                .orElseThrow(() -> ApiException.notFound("ORDER_NOT_FOUND", "Order not found: " + orderId));
        return OrderResponse.from(order);
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrder(Long orderId) {
        CustomerOrder order = loadTenantScopedOrder(orderId);
        return OrderResponse.from(order);
    }

    @Transactional(readOnly = true)
    public OrderDetailResponse getOrderDetail(Long orderId) {
        CustomerOrder order = loadTenantScopedOrder(orderId);
        List<PaymentResponse> payments = paymentRepository.findByOrderId(orderId).stream()
                .map(PaymentResponse::from)
                .toList();
        List<DispenseCommandResponse> commands = dispenseCommandRepository.findByOrderId(orderId).stream()
                .map(DispenseCommandResponse::from)
                .toList();
        List<OrderStatusEventResponse> events = eventRepository.findByOrderIdOrderByOccurredAtAsc(orderId).stream()
                .map(OrderStatusEventResponse::from)
                .toList();
        return new OrderDetailResponse(OrderResponse.from(order), payments, commands, events);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> listOrders() {
        return listOrders(null);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> listOrders(String statusFilter) {
        AuthenticatedUser user = TenantContext.requireUser();
        String normalizedStatus = (statusFilter != null && !statusFilter.isBlank())
                ? statusFilter.trim().toUpperCase(Locale.ROOT)
                : null;

        List<CustomerOrder> orders;
        if (user.isPlatformAdmin()) {
            orders = normalizedStatus != null
                    ? orderRepository.findByStatusOrderByCreatedAtDesc(normalizedStatus)
                    : orderRepository.findAllByOrderByCreatedAtDesc();
        } else {
            if (user.brandId() == null) {
                throw ApiException.forbidden("User has no brand scope");
            }
            orders = normalizedStatus != null
                    ? orderRepository.findByBrandIdAndStatusOrderByCreatedAtDesc(user.brandId(), normalizedStatus)
                    : orderRepository.findByBrandIdOrderByCreatedAtDesc(user.brandId());
        }

        return orders.stream()
                .map(OrderResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<OrderStatusEventResponse> getOrderEvents(Long orderId) {
        loadTenantScopedOrder(orderId);
        return eventRepository.findByOrderIdOrderByOccurredAtAsc(orderId).stream()
                .map(OrderStatusEventResponse::from)
                .toList();
    }

    @Transactional
    public OrderResponse cancelOrder(Long orderId) {
        CustomerOrder order = orderRepository.findById(orderId)
                .orElseThrow(() -> ApiException.notFound("ORDER_NOT_FOUND", "Order not found: " + orderId));
        CustomerOrder updated = transition(order, STATUS_CANCELLED, "Cancelled by customer");
        return OrderResponse.from(updated);
    }

    @Transactional
    @Scheduled(fixedDelay = 15000)
    public int expireOverdueOrders() {
        Instant now = Instant.now(clock);
        List<CustomerOrder> overdue = orderRepository.findByStatusAndExpiresAtBefore(STATUS_PENDING, now);
        int count = 0;
        for (CustomerOrder order : overdue) {
            transition(order, STATUS_EXPIRED, "Payment window expired");
            count++;
        }
        return count;
    }

    /**
     * Enforces the strict 9-state order state machine and appends an immutable status event.
     * Automated transitions out of UNCERTAIN are unconditionally rejected.
     */
    @Transactional
    public CustomerOrder transition(CustomerOrder order, String targetStatus, String failureReason) {
        String current = order.getStatus();
        if (STATUS_UNCERTAIN.equals(current)) {
            throw ApiException.conflict("UNCERTAIN_REQUIRES_REVIEW",
                    "Orders in UNCERTAIN state require manual human review and cannot be transitioned automatically");
        }
        Set<String> allowed = ALLOWED_AUTOMATED_TRANSITIONS.getOrDefault(current, Set.of());
        if (!allowed.contains(targetStatus)) {
            throw ApiException.conflict("INVALID_ORDER_TRANSITION",
                    "Illegal order state transition from " + current + " to " + targetStatus);
        }

        order.setStatus(targetStatus);
        if (failureReason != null && !failureReason.isBlank()) {
            order.setFailureReason(truncate(failureReason, 200));
        }

        CustomerOrder saved = orderRepository.save(order);
        recordStatusEvent(saved.getOrderId(), current, targetStatus, Instant.now(clock));
        return saved;
    }

    private CustomerOrder loadTenantScopedOrder(Long orderId) {
        CustomerOrder order = orderRepository.findById(orderId)
                .orElseThrow(() -> ApiException.notFound("ORDER_NOT_FOUND", "Order not found: " + orderId));

        TenantContext.get().ifPresent(user -> {
            if (!user.isPlatformAdmin() && !order.getBrandId().equals(user.brandId())) {
                throw ApiException.notFound("ORDER_NOT_FOUND", "Order not found: " + orderId);
            }
        });
        return order;
    }

    private KioskMenuResponse.KioskSlotItem toKioskSlotItem(MachineSlot slot, boolean machineAcceptingOrders) {
        Product product = slot.getProductId() != null
                ? productRepository.findById(slot.getProductId()).orElse(null)
                : null;

        boolean productActive = product != null && "ACTIVE".equals(product.getStatus());
        boolean available = machineAcceptingOrders
                && ORDERABLE_SLOT_STATUSES.contains(slot.getStatus())
                && productActive;
        BigDecimal effectivePrice = slot.getPrice() != null
                ? slot.getPrice()
                : (product != null ? product.getPricePerSpray() : null);

        return new KioskMenuResponse.KioskSlotItem(
                slot.getSlotId(),
                slot.getSlotNumber(),
                slot.getStatus(),
                available,
                product != null ? product.getProductId() : null,
                product != null ? product.getName() : null,
                product != null ? product.getDescription() : null,
                product != null ? product.getImageUrl() : null,
                product != null ? product.getFragranceNotes() : null,
                effectivePrice,
                DEFAULT_CURRENCY,
                slot.getSprayDurationMs()
        );
    }

    private boolean isMachineAcceptingOrders(Machine machine) {
        return "ONLINE".equals(machine.getConnectivityStatus())
                && "ACTIVE".equals(machine.getOperatingStatus());
    }

    private void recordStatusEvent(Long orderId, String previousStatus, String status, Instant occurredAt) {
        // Order status events are recorded automatically by the PostgreSQL V7 database trigger
        // on the orders table; OrderStatusEventRepository is intentionally read-only.
    }

    private String generatePaymentRef() {
        return "SCENT-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase(Locale.ROOT);
    }

    private String truncate(String value, int maxLength) {
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
