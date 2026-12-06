package vn.edu.uth.scentstation.domain.order.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.order.dto.CreateOrderRequest;
import vn.edu.uth.scentstation.domain.order.dto.KioskMenuResponse;
import vn.edu.uth.scentstation.domain.order.dto.OrderResponse;
import vn.edu.uth.scentstation.domain.order.service.OrderService;

@RestController
@RequestMapping("/api/kiosk")
public class KioskController {

    private final OrderService orderService;

    public KioskController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping("/machines/{deviceId}/menu")
    public KioskMenuResponse getMenu(@PathVariable String deviceId) {
        return orderService.getKioskMenu(deviceId);
    }

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse createOrder(@Valid @RequestBody CreateOrderRequest request) {
        return orderService.createOrder(request);
    }

    @GetMapping("/orders/{orderId}/status")
    public OrderResponse getOrderStatus(@PathVariable Long orderId) {
        return orderService.getPublicOrder(orderId);
    }

    @PostMapping("/orders/{orderId}/cancel")
    public OrderResponse cancelOrder(@PathVariable Long orderId) {
        return orderService.cancelOrder(orderId);
    }
}
