package vn.edu.uth.scentstation.domain.user.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.domain.brand.service.BrandService;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.dto.UserSummary;
import vn.edu.uth.scentstation.domain.user.entity.Role;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.entity.UserRole;
import vn.edu.uth.scentstation.domain.user.repository.RoleRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRoleRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.JwtTokenService;

import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RoleRepository roleRepository;
    private final BrandRepository brandRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final ObjectProvider<AuditWriter> auditWriterProvider;

    public AuthService(
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            RoleRepository roleRepository,
            BrandRepository brandRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            ObjectProvider<AuditWriter> auditWriterProvider
    ) {
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.brandRepository = brandRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.auditWriterProvider = auditWriterProvider;
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        String rawIdentifier = request != null ? request.resolvedIdentifier() : null;
        if (rawIdentifier == null || rawIdentifier.isBlank() || request.password() == null || request.password().isBlank()) {
            throw ApiException.badRequest("INVALID_CREDENTIALS", "Email and password are required");
        }

        String normalizedEmail = rawIdentifier.trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmail(normalizedEmail).orElse(null);

        // Verify password before exposing account/brand status to prevent email enumeration.
        if (user == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            writeAudit(
                    user != null ? user.getUserId() : null,
                    normalizedEmail,
                    user != null ? user.getBrandId() : null,
                    "AUTH_LOGIN_FAILED",
                    user != null ? user.getUserId() : null,
                    AuditEntry.SEVERITY_WARNING,
                    Map.of("reason", "INVALID_CREDENTIALS")
            );
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
        }

        if (UserService.STATUS_LOCKED.equalsIgnoreCase(user.getStatus())) {
            writeAudit(
                    user.getUserId(),
                    user.getEmail(),
                    user.getBrandId(),
                    "AUTH_LOGIN_BLOCKED",
                    user.getUserId(),
                    AuditEntry.SEVERITY_WARNING,
                    Map.of("reason", "ACCOUNT_LOCKED")
            );
            throw ApiException.forbidden("ACCOUNT_LOCKED", "Account is locked");
        }

        if (!UserService.STATUS_ACTIVE.equalsIgnoreCase(user.getStatus())) {
            writeAudit(
                    user.getUserId(),
                    user.getEmail(),
                    user.getBrandId(),
                    "AUTH_LOGIN_BLOCKED",
                    user.getUserId(),
                    AuditEntry.SEVERITY_WARNING,
                    Map.of("reason", "ACCOUNT_DISABLED")
            );
            throw ApiException.forbidden("ACCOUNT_DISABLED", "Account is disabled");
        }

        if (user.getBrandId() != null) {
            Brand brand = brandRepository.findById(user.getBrandId()).orElse(null);
            if (brand != null && !BrandService.STATUS_ACTIVE.equalsIgnoreCase(brand.getStatus())) {
                writeAudit(
                        user.getUserId(),
                        user.getEmail(),
                        user.getBrandId(),
                        "AUTH_LOGIN_BLOCKED",
                        user.getUserId(),
                        AuditEntry.SEVERITY_WARNING,
                        Map.of("reason", "BRAND_SUSPENDED")
                );
                throw ApiException.forbidden("BRAND_SUSPENDED", "Brand tenant is suspended");
            }
        }

        List<String> roleNames = loadRoleNames(user.getUserId());
        Set<String> roleSet = new LinkedHashSet<>(roleNames);
        int tokenVersion = user.getTokenVersion() != null ? user.getTokenVersion() : 0;

        AuthenticatedUser principal = new AuthenticatedUser(
                user.getUserId(),
                user.getBrandId(),
                user.getEmail(),
                user.getFullName(),
                tokenVersion,
                roleSet
        );
        String token = jwtTokenService.generateToken(principal);

        log.info("User {} signed in", user.getUserId());
        writeAudit(
                user.getUserId(),
                user.getEmail(),
                user.getBrandId(),
                "AUTH_LOGIN_SUCCESS",
                user.getUserId(),
                AuditEntry.SEVERITY_INFO,
                Map.of("roles", roleNames)
        );
        return new LoginResponse(token, UserSummary.from(user, roleNames));
    }

    @Transactional
    public void logout(AuthenticatedUser actor) {
        User user = userRepository.findById(actor.userId())
                .orElseThrow(() -> ApiException.unauthorized("UNAUTHORIZED", "Authenticated user not found"));
        int nextVersion = (user.getTokenVersion() != null ? user.getTokenVersion() : 0) + 1;
        user.setTokenVersion(nextVersion);
        userRepository.save(user);

        log.info("All sessions revoked for user {} (token version now {})", user.getUserId(), nextVersion);
        writeAudit(
                user.getUserId(),
                user.getEmail(),
                user.getBrandId(),
                "AUTH_LOGOUT",
                user.getUserId(),
                AuditEntry.SEVERITY_INFO,
                Map.of("tokenVersion", nextVersion)
        );
    }

    @Transactional(readOnly = true)
    public UserSummary getCurrentUser(AuthenticatedUser actor) {
        User user = userRepository.findById(actor.userId())
                .orElseThrow(() -> ApiException.unauthorized("UNAUTHORIZED", "Authenticated user not found"));

        int dbTokenVersion = user.getTokenVersion() != null ? user.getTokenVersion() : 0;
        if (!UserService.STATUS_ACTIVE.equalsIgnoreCase(user.getStatus())
                || !Objects.equals(dbTokenVersion, actor.tokenVersion())) {
            throw ApiException.unauthorized("TOKEN_REVOKED", "Session has been revoked");
        }

        List<String> roleNames = loadRoleNames(user.getUserId());
        return UserSummary.from(user, roleNames);
    }

    List<String> loadRoleNames(Long userId) {
        List<Long> roleIds = userRoleRepository.findByIdUserId(userId).stream()
                .map(UserRole::getId)
                .filter(Objects::nonNull)
                .map(id -> id.getRoleId())
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (roleIds.isEmpty()) {
            return List.of();
        }
        return roleRepository.findAllById(roleIds).stream()
                .sorted(Comparator.comparing(Role::getRoleId, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(Role::getRoleName)
                .toList();
    }

    private void writeAudit(
            Long actorId,
            String actorIdentifier,
            Long brandId,
            String action,
            Long targetId,
            String severity,
            Map<String, Object> afterValues
    ) {
        AuditWriter writer = auditWriterProvider != null ? auditWriterProvider.getIfAvailable() : null;
        if (writer != null) {
            writer.write(new AuditEntry(
                    actorId,
                    actorIdentifier,
                    brandId,
                    action,
                    "USER",
                    targetId,
                    null,
                    "API",
                    severity,
                    null,
                    afterValues,
                    null
            ));
        }
    }
}
