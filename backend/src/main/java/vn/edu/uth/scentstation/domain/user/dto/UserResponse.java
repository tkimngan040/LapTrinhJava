package vn.edu.uth.scentstation.domain.user.dto;

import vn.edu.uth.scentstation.domain.user.entity.User;

import java.time.Instant;
import java.util.List;

public record UserResponse(
        Long userId,
        Long brandId,
        String email,
        String fullName,
        String status,
        Integer tokenVersion,
        Instant createdAt,
        List<String> roles
) {

    public static UserResponse from(User user, List<String> roles) {
        return new UserResponse(
                user.getUserId(),
                user.getBrandId(),
                user.getEmail(),
                user.getFullName(),
                user.getStatus(),
                user.getTokenVersion(),
                user.getCreatedAt(),
                roles == null ? List.of() : List.copyOf(roles)
        );
    }
}
