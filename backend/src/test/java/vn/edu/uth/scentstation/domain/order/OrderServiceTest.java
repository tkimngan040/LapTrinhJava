package vn.edu.uth.scentstation.domain.order;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.contract.InventoryConsumption;
import vn.edu.uth.scentstation.config.AppProperties;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;
import vn.edu.uth.scentstation.domain.catalog.repository.CampaignRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.ProductRepository;
import vn.edu.uth.scentstation.domain.catalog.service.CampaignService;
import vn.edu.uth.scentstation.domain.order.dto.CreateOrderRequest;
import vn.edu.uth.scentstation.domain.order.dto.OrderResponse;
import vn.edu.uth.scentstation.domain.order.dto.PaymentCallbackRequest;
import vn.edu.uth.scentstation.domain.order.dto.PaymentResponse;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;
import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;
import vn.edu.uth.scentstation.domain.order.entity.OrderStatusEvent;
import vn.edu.uth.scentstation.domain.order.entity.Payment;
import vn.edu.uth.scentstation.domain.order.repository.CustomerOrderRepository;
import vn.edu.uth.scentstation.domain.order.repository.DispenseCommandRepository;
import vn.edu.uth.scentstation.domain.order.repository.OrderStatusEventRepository;
import vn.edu.uth.scentstation.domain.order.repository.PaymentRepository;
import vn.edu.uth.scentstation.domain.order.service.DispenseService;
import vn.edu.uth.scentstation.domain.order.service.OrderService;
import vn.edu.uth.scentstation.domain.order.service.PaymentService;
import vn.edu.uth.scentstation.iot.CommandSigner;
import vn.edu.uth.scentstation.iot.DeviceCommandPublisher;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    private static final String WEBHOOK_SECRET = "test-payment-webhook-secret";
    private static final String MQTT_SECRET = "test-mqtt-command-secret";

    @Mock
    private CustomerOrderRepository orderRepository;
    @Mock
    private OrderStatusEventRepository eventRepository;
    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private DispenseCommandRepository dispenseCommandRepository;
    @Mock
    private MachineRepository machineRepository;
    @Mock
    private MachineSlotRepository slotRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private CampaignRepository campaignRepository;
    @Mock
    private DeviceCommandPublisher commandPublisher;
    @Mock
    private InventoryConsumption inventoryConsumption;
    @Mock
    private ObjectProvider<DeviceCommandPublisher> publisherProvider;
    @Mock
    private ObjectProvider<InventoryConsumption> inventoryProvider;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private MutableClock clock;
    private OrderService orderService;
    private DispenseService dispenseService;
    private PaymentService paymentService;

    private Machine machine;
    private MachineSlot slot;
    private Product product;

    private final List<CustomerOrder> savedOrders = new ArrayList<>();
    private final List<Payment> savedPayments = new ArrayList<>();
    private final List<DispenseCommand> savedCommands = new ArrayList<>();
    private final List<OrderStatusEvent> savedEvents = new ArrayList<>();
    private final AtomicLong idSeq = new AtomicLong(100);

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-12-06T10:00:00Z"));
        AppProperties appProperties = new AppProperties(
                new AppProperties.Cors(List.of("http://localhost:3000")),
                new AppProperties.Security("jwt-secret-123456789012345678901234567890", 3600),
                new AppProperties.Order(180),
                new AppProperties.Payment(WEBHOOK_SECRET),
                new AppProperties.Dispensing(1, 30, 60),
                new AppProperties.Mqtt("tcp://localhost:1883", "test-client", MQTT_SECRET, 45)
        );

        lenient().when(publisherProvider.getIfAvailable()).thenReturn(commandPublisher);
        lenient().when(inventoryProvider.getIfAvailable()).thenReturn(inventoryConsumption);

        // A real CampaignService over a mocked repository: with no campaign
        // rows the resolver returns the base price, which is what every
        // assertion below was written against. CampaignServiceTest covers the
        // case where a campaign does apply.
        CampaignService campaignService = new CampaignService(
                campaignRepository,
                entry -> {
                },
                clock
        );

        orderService = new OrderService(
                orderRepository,
                eventRepository,
                paymentRepository,
                dispenseCommandRepository,
                machineRepository,
                slotRepository,
                productRepository,
                campaignService,
                appProperties,
                clock
        );
        dispenseService = new DispenseService(
                dispenseCommandRepository,
                orderRepository,
                machineRepository,
                slotRepository,
                orderService,
                appProperties,
                clock,
                publisherProvider,
                inventoryProvider
        );
        paymentService = new PaymentService(
                paymentRepository,
                orderRepository,
                orderService,
                dispenseService,
                appProperties,
                clock
        );

        machine = new Machine();
        machine.setMachineId(1L);
        machine.setBrandId(10L);
        machine.setDeviceId("KIOSK-001");
        machine.setSerialNumber("SN-001");
        machine.setConnectivityStatus("ONLINE");
        machine.setOperatingStatus("ACTIVE");

        product = new Product();
        product.setProductId(50L);
        product.setBrandId(10L);
        product.setName("Santal Noir");
        product.setPricePerSpray(new BigDecimal("25000.00"));
        product.setStatus("ACTIVE");

        slot = new MachineSlot();
        slot.setSlotId(5L);
        slot.setBrandId(10L);
        slot.setMachineId(1L);
        slot.setProductId(50L);
        slot.setSlotNumber(1);
        slot.setPrice(new BigDecimal("25000.00"));
        slot.setSprayDurationMs(900);
        slot.setStatus("AVAILABLE");

        lenient().when(machineRepository.findByDeviceId("KIOSK-001")).thenReturn(Optional.of(machine));
        lenient().when(machineRepository.findById(1L)).thenReturn(Optional.of(machine));
        lenient().when(slotRepository.findById(5L)).thenReturn(Optional.of(slot));
        lenient().when(productRepository.findById(50L)).thenReturn(Optional.of(product));

        // In-memory repository stubs
        lenient().when(orderRepository.save(any(CustomerOrder.class))).thenAnswer(inv -> {
            CustomerOrder o = inv.getArgument(0);
            if (o.getOrderId() == null) {
                o.setOrderId(idSeq.incrementAndGet());
                savedOrders.add(o);
            }
            return o;
        });
        lenient().when(orderRepository.findById(any())).thenAnswer(inv -> {
            Long id = inv.getArgument(0);
            return savedOrders.stream().filter(o -> id.equals(o.getOrderId())).findFirst();
        });
        lenient().when(orderRepository.findByPaymentRef(anyString())).thenAnswer(inv -> {
            String ref = inv.getArgument(0);
            return savedOrders.stream().filter(o -> ref.equals(o.getPaymentRef())).findFirst();
        });

        lenient().when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> {
            Payment p = inv.getArgument(0);
            if (p.getPaymentId() == null) {
                p.setPaymentId(idSeq.incrementAndGet());
                savedPayments.add(p);
            }
            return p;
        });
        lenient().when(paymentRepository.findByProviderReference(anyString())).thenAnswer(inv -> {
            String ref = inv.getArgument(0);
            return savedPayments.stream().filter(p -> ref.equals(p.getProviderReference())).findFirst();
        });

        lenient().when(dispenseCommandRepository.save(any(DispenseCommand.class))).thenAnswer(inv -> {
            DispenseCommand c = inv.getArgument(0);
            if (c.getCommandId() == null) {
                c.setCommandId(idSeq.incrementAndGet());
                savedCommands.add(c);
            }
            return c;
        });
        lenient().when(dispenseCommandRepository.findByOrderId(any())).thenAnswer(inv -> {
            Long orderId = inv.getArgument(0);
            return savedCommands.stream().filter(c -> orderId.equals(c.getOrderId())).toList();
        });
        lenient().when(dispenseCommandRepository.findByOrderIdAndStatusIn(any(), any())).thenAnswer(inv -> {
            Long orderId = inv.getArgument(0);
            Collection<String> statuses = inv.getArgument(1);
            return savedCommands.stream()
                    .filter(c -> orderId.equals(c.getOrderId()) && statuses.contains(c.getStatus()))
                    .toList();
        });
        lenient().when(dispenseCommandRepository.findByIdempotencyKey(anyString())).thenAnswer(inv -> {
            String key = inv.getArgument(0);
            return savedCommands.stream().filter(c -> key.equals(c.getIdempotencyKey())).findFirst();
        });
        lenient().when(dispenseCommandRepository.findByStatusInAndIssuedAtBefore(any(), any())).thenAnswer(inv -> {
            Collection<String> statuses = inv.getArgument(0);
            Instant cutoff = inv.getArgument(1);
            return savedCommands.stream()
                    .filter(c -> statuses.contains(c.getStatus())
                            && c.getIssuedAt() != null
                            && c.getIssuedAt().isBefore(cutoff))
                    .toList();
        });
    }

    @Test
    void happyPath_pendingToPaidToDispensingToDispensed() {
        // 1. Create order -> PENDING
        OrderResponse created = orderService.createOrder(new CreateOrderRequest("KIOSK-001", 5L));
        assertThat(created.status()).isEqualTo(OrderService.STATUS_PENDING);
        assertThat(created.paymentRef()).startsWith("SCENT-");
        assertThat(created.priceSnapshot()).isEqualByComparingTo("25000.00");

        // 2. Signed payment webhook -> PAID -> DISPENSING
        PaymentCallbackRequest callback = signedCallback("PROV-001", created.paymentRef(),
                new BigDecimal("25000.00"), "VND", "SUCCEEDED");
        PaymentResponse payment = paymentService.handleWebhook(callback);
        assertThat(payment.status()).isEqualTo("SUCCEEDED");
        assertThat(savedOrders.get(0).getStatus()).isEqualTo(OrderService.STATUS_DISPENSING);

        // Verify signed MQTT command published once
        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(commandPublisher, times(1)).publishCommand(eq("KIOSK-001"), payloadCaptor.capture());
        assertThat(new CommandSigner(MQTT_SECRET).verify(payloadCaptor.getValue())).isTrue();

        DispenseCommand cmd = savedCommands.get(0);

        // 3. Device ACK -> ACKNOWLEDGED
        ObjectNode ack = objectMapper.createObjectNode()
                .put("deviceId", "KIOSK-001")
                .put("idempotencyKey", cmd.getIdempotencyKey())
                .put("accepted", true);
        dispenseService.handleAck("KIOSK-001", ack);
        assertThat(cmd.getStatus()).isEqualTo(DispenseService.STATUS_ACKNOWLEDGED);

        // 4. Device RESULT -> SUCCEEDED -> DISPENSED + inventory deducted once
        ObjectNode result = objectMapper.createObjectNode()
                .put("deviceId", "KIOSK-001")
                .put("idempotencyKey", cmd.getIdempotencyKey())
                .put("success", true)
                .put("resultCode", "OK");
        dispenseService.handleResult("KIOSK-001", result);

        assertThat(cmd.getStatus()).isEqualTo(DispenseService.STATUS_SUCCEEDED);
        assertThat(cmd.getInventoryApplied()).isTrue();
        assertThat(savedOrders.get(0).getStatus()).isEqualTo(OrderService.STATUS_DISPENSED);
        verify(inventoryConsumption, times(1)).recordConfirmedSpray(cmd.getCommandId());
    }

    @Test
    void idempotency_duplicateWebhookAndDuplicateResultOnlyActOnce() {
        OrderResponse created = orderService.createOrder(new CreateOrderRequest("KIOSK-001", 5L));
        PaymentCallbackRequest callback = signedCallback("PROV-DUP-001", created.paymentRef(),
                new BigDecimal("25000.00"), "VND", "SUCCEEDED");

        // Send the exact same webhook twice
        PaymentResponse first = paymentService.handleWebhook(callback);
        PaymentResponse second = paymentService.handleWebhook(callback);

        assertThat(second.paymentId()).isEqualTo(first.paymentId());
        assertThat(savedPayments).hasSize(1);
        assertThat(savedCommands).hasSize(1);
        verify(commandPublisher, times(1)).publishCommand(eq("KIOSK-001"), any());

        // Send the exact same RESULT twice
        DispenseCommand cmd = savedCommands.get(0);
        ObjectNode result = objectMapper.createObjectNode()
                .put("deviceId", "KIOSK-001")
                .put("idempotencyKey", cmd.getIdempotencyKey())
                .put("success", true)
                .put("resultCode", "OK");

        dispenseService.handleResult("KIOSK-001", result);
        dispenseService.handleResult("KIOSK-001", result);

        verify(inventoryConsumption, times(1)).recordConfirmedSpray(cmd.getCommandId());
        assertThat(savedOrders.get(0).getStatus()).isEqualTo(OrderService.STATUS_DISPENSED);
    }

    @Test
    void ignoresAckAndResultFromUnexpectedDevice() {
        OrderResponse created = orderService.createOrder(new CreateOrderRequest("KIOSK-001", 5L));
        paymentService.handleWebhook(signedCallback("PROV-WRONG-DEVICE", created.paymentRef(),
                new BigDecimal("25000.00"), "VND", "SUCCEEDED"));
        DispenseCommand cmd = savedCommands.get(0);

        ObjectNode ack = objectMapper.createObjectNode()
                .put("deviceId", "KIOSK-001")
                .put("idempotencyKey", cmd.getIdempotencyKey())
                .put("accepted", true);
        dispenseService.handleAck("OTHER-KIOSK", ack);
        assertThat(cmd.getStatus()).isEqualTo(DispenseService.STATUS_ISSUED);

        ObjectNode result = objectMapper.createObjectNode()
                .put("deviceId", "OTHER-KIOSK")
                .put("idempotencyKey", cmd.getIdempotencyKey())
                .put("success", true)
                .put("resultCode", "OK");
        dispenseService.handleResult("KIOSK-001", result);

        assertThat(cmd.getStatus()).isEqualTo(DispenseService.STATUS_ISSUED);
        assertThat(savedOrders.get(0).getStatus()).isEqualTo(OrderService.STATUS_DISPENSING);
        verify(inventoryConsumption, times(0)).recordConfirmedSpray(cmd.getCommandId());
    }

    @Test
    void successfulDispenseWithoutInventoryIntegrationRequiresReview() {
        OrderResponse created = orderService.createOrder(new CreateOrderRequest("KIOSK-001", 5L));
        paymentService.handleWebhook(signedCallback("PROV-NO-INVENTORY", created.paymentRef(),
                new BigDecimal("25000.00"), "VND", "SUCCEEDED"));
        DispenseCommand cmd = savedCommands.get(0);
        when(inventoryProvider.getIfAvailable()).thenReturn(null);

        ObjectNode result = objectMapper.createObjectNode()
                .put("deviceId", "KIOSK-001")
                .put("idempotencyKey", cmd.getIdempotencyKey())
                .put("success", true)
                .put("resultCode", "OK");
        dispenseService.handleResult("KIOSK-001", result);

        assertThat(cmd.getStatus()).isEqualTo(DispenseService.STATUS_SUCCEEDED);
        assertThat(cmd.getInventoryApplied()).isFalse();
        assertThat(savedOrders.get(0).getStatus()).isEqualTo(OrderService.STATUS_UNCERTAIN);
    }

    @Test
    void timeout_transitionsToUncertainWithoutRetry_andRejectsIllegalTransitions() {
        OrderResponse created = orderService.createOrder(new CreateOrderRequest("KIOSK-001", 5L));
        PaymentCallbackRequest callback = signedCallback("PROV-TIMEOUT-1", created.paymentRef(),
                new BigDecimal("25000.00"), "VND", "SUCCEEDED");
        paymentService.handleWebhook(callback);

        assertThat(savedOrders.get(0).getStatus()).isEqualTo(OrderService.STATUS_DISPENSING);
        verify(commandPublisher, times(1)).publishCommand(eq("KIOSK-001"), any());

        // Advance clock past resultTimeoutSeconds (60s)
        clock.advanceSeconds(65);

        int timedOut = dispenseService.timeOutStaleCommands();
        assertThat(timedOut).isEqualTo(1);
        assertThat(savedCommands.get(0).getStatus()).isEqualTo(DispenseService.STATUS_TIMED_OUT);
        assertThat(savedOrders.get(0).getStatus()).isEqualTo(OrderService.STATUS_UNCERTAIN);

        // Must NEVER issue a second command after timeout
        verify(commandPublisher, times(1)).publishCommand(eq("KIOSK-001"), any());

        // Automated transitions out of UNCERTAIN MUST be rejected
        CustomerOrder uncertainOrder = savedOrders.get(0);
        assertThatThrownBy(() -> orderService.transition(uncertainOrder, OrderService.STATUS_DISPENSED, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(apiEx.getCode()).isEqualTo("UNCERTAIN_REQUIRES_REVIEW");
                });

        // Other illegal transitions must also be rejected (e.g. PENDING -> DISPENSED)
        CustomerOrder pendingOrder = new CustomerOrder();
        pendingOrder.setOrderId(999L);
        pendingOrder.setStatus(OrderService.STATUS_PENDING);
        assertThatThrownBy(() -> orderService.transition(pendingOrder, OrderService.STATUS_DISPENSED, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(apiEx.getCode()).isEqualTo("INVALID_ORDER_TRANSITION");
                });
    }

    private PaymentCallbackRequest signedCallback(
            String providerRef,
            String paymentRef,
            BigDecimal amount,
            String currency,
            String status
    ) {
        String signature = paymentService.signWebhookPayload(
                providerRef, paymentRef, "VIETQR", amount, currency, status);
        return new PaymentCallbackRequest(
                providerRef, paymentRef, "VIETQR", amount, currency, status, signature);
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        private MutableClock(Instant initial) {
            this.current = initial;
        }

        void advanceSeconds(long seconds) {
            this.current = this.current.plusSeconds(seconds);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
