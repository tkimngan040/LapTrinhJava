package vn.edu.uth.scentstation.domain.order.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.order.dto.OrderDetailResponse;
import vn.edu.uth.scentstation.domain.order.dto.OrderResponse;
import vn.edu.uth.scentstation.domain.order.dto.OrderStatusEventResponse;
import vn.edu.uth.scentstation.domain.order.service.OrderService;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public List<OrderResponse> listOrders(@RequestParam(required = false) String status) {
        return orderService.listOrders(status);
    }

    @GetMapping("/{id}")
    public OrderDetailResponse getOrder(@PathVariable Long id) {
        return orderService.getOrderDetail(id);
    }

    @GetMapping("/{id}/events")
    public List<OrderStatusEventResponse> getOrderEvents(@PathVariable Long id) {
        return orderService.getOrderEvents(id);
    }
}
