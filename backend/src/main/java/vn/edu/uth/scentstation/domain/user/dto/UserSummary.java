package vn.edu.uth.scentstation.domain.user.dto;

import vn.edu.uth.scentstation.domain.user.entity.User;

import java.time.Instant;
import java.util.List;

public record UserSummary(
        Long id,
        String fullName,
        String email,
        Long brandId,
        String status,
        Integer tokenVersion,
        List<String> roles,
        Instant createdAt
) {

    public static UserSummary from(User user, List<String> roles) {
        return new UserSummary(
                user.getUserId(),
                user.getFullName(),
                user.getEmail(),
                user.getBrandId(),
                user.getStatus(),
                user.getTokenVersion(),
                roles == null ? List.of() : List.copyOf(roles),
                user.getCreatedAt()
        );
    }
}
