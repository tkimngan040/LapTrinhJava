package vn.edu.uth.scentstation.domain.user.dto;

public record LoginResponse(
<<<<<<< HEAD
        String token,
        UserSummary user
=======
        String accessToken,
        String tokenType,
        long expiresIn,
        UserResponse user
>>>>>>> rewrite-main
) {
}
