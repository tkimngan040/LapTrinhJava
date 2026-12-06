package vn.edu.uth.scentstation.domain.user.dto;

import vn.edu.uth.scentstation.domain.user.entity.User;

import java.time.Instant;
import java.util.List;

public record UserResponse(
        Long id,
        String email,
        String fullName,
        Long brandId,
        String status,
        Integer tokenVersion,
        List<String> roles,
        Instant createdAt
) {

    public static UserResponse from(User user, List<String> roles) {
        return new UserResponse(
                user.getUserId(),
                user.getEmail(),
                user.getFullName(),
                user.getBrandId(),
                user.getStatus(),
                user.getTokenVersion(),
                roles == null ? List.of() : List.copyOf(roles),
                user.getCreatedAt()
        );
    }
}
