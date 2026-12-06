package vn.edu.uth.scentstation.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtBuilder;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;
import vn.edu.uth.scentstation.config.AppProperties;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
public class JwtTokenService {

    private static final String CLAIM_EMAIL = "email";
    private static final String CLAIM_FULL_NAME = "fullName";
    private static final String CLAIM_BRAND_ID = "brandId";
    private static final String CLAIM_TOKEN_VERSION = "tokenVersion";
    private static final String CLAIM_ROLES = "roles";

    private final SecretKey signingKey;
    private final long expirationSeconds;
    private final Clock clock;

    public JwtTokenService(AppProperties properties, Clock clock) {
        String secret = properties.security().jwtSecret();
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalArgumentException("JWT secret must be at least 32 UTF-8 bytes long");
        }
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationSeconds = properties.security().jwtExpirationSeconds();
        this.clock = clock;
    }

    public String generateToken(AuthenticatedUser user) {
        Instant now = Instant.now(clock);
        Instant expiresAt = now.plusSeconds(expirationSeconds);

        JwtBuilder builder = Jwts.builder()
                .subject(String.valueOf(user.userId()))
                .claim(CLAIM_EMAIL, user.email())
                .claim(CLAIM_FULL_NAME, user.fullName())
                .claim(CLAIM_TOKEN_VERSION, user.tokenVersion())
                .claim(CLAIM_ROLES, List.copyOf(user.roles()))
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiresAt))
                .signWith(signingKey, Jwts.SIG.HS256);

        if (user.brandId() != null) {
            builder.claim(CLAIM_BRAND_ID, user.brandId());
        }
        return builder.compact();
    }

    public Optional<AuthenticatedUser> parseToken(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .clock(() -> Date.from(Instant.now(clock)))
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            Long userId = Long.valueOf(claims.getSubject());
            Long brandId = claims.get(CLAIM_BRAND_ID, Number.class) != null
                    ? claims.get(CLAIM_BRAND_ID, Number.class).longValue()
                    : null;
            String email = claims.get(CLAIM_EMAIL, String.class);
            String fullName = claims.get(CLAIM_FULL_NAME, String.class);
            Number tokenVersionNum = claims.get(CLAIM_TOKEN_VERSION, Number.class);
            int tokenVersion = tokenVersionNum != null ? tokenVersionNum.intValue() : 0;

            Set<String> roles = new LinkedHashSet<>();
            Object rawRoles = claims.get(CLAIM_ROLES);
            if (rawRoles instanceof Collection<?> collection) {
                for (Object item : collection) {
                    if (item != null) {
                        roles.add(item.toString());
                    }
                }
            }

            return Optional.of(new AuthenticatedUser(userId, brandId, email, fullName, tokenVersion, roles));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public long getExpirationSeconds() {
        return expirationSeconds;
    }
}
