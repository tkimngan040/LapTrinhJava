package vn.edu.uth.scentstation.domain.user.dto;

import vn.edu.uth.scentstation.domain.user.entity.User;

import java.time.Instant;
import java.util.List;

public record UserResponse(
<<<<<<< HEAD
        Long id,
        String email,
        String fullName,
        Long brandId,
        String status,
        Integer tokenVersion,
        List<String> roles,
        Instant createdAt
=======
        Long userId,
        Long brandId,
        String email,
        String fullName,
        String status,
        Integer tokenVersion,
        Instant createdAt,
        List<String> roles
>>>>>>> rewrite-main
) {

    public static UserResponse from(User user, List<String> roles) {
        return new UserResponse(
                user.getUserId(),
<<<<<<< HEAD
                user.getEmail(),
                user.getFullName(),
                user.getBrandId(),
                user.getStatus(),
                user.getTokenVersion(),
                roles == null ? List.of() : List.copyOf(roles),
                user.getCreatedAt()
=======
                user.getBrandId(),
                user.getEmail(),
                user.getFullName(),
                user.getStatus(),
                user.getTokenVersion(),
                user.getCreatedAt(),
                roles == null ? List.of() : List.copyOf(roles)
>>>>>>> rewrite-main
        );
    }
}
