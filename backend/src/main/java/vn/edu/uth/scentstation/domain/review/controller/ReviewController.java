package vn.edu.uth.scentstation.domain.review.controller;

import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.review.dto.ResolveReviewRequest;
import vn.edu.uth.scentstation.domain.review.dto.ReviewQueueResponse;
import vn.edu.uth.scentstation.domain.review.service.ReviewService;

import java.util.List;

@RestController
public class ReviewController {

    private final ReviewService reviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    @GetMapping({"/api/review/orders", "/api/reviews"})
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','VIEWER')")
    public List<ReviewQueueResponse> getReviewQueue() {
        return reviewService.getReviewQueue();
    }

    @PostMapping({"/api/orders/{id}/review", "/api/reviews/{id}/resolve"})
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")
    public ReviewQueueResponse resolveUncertain(
            @PathVariable("id") Long orderId,
            @Valid @RequestBody ResolveReviewRequest request
    ) {
        return reviewService.resolveUncertain(orderId, request);
    }
}
