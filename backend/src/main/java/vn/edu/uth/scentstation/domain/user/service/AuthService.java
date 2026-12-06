package vn.edu.uth.scentstation.domain.user.service;

<<<<<<< HEAD
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
=======
>>>>>>> rewrite-main
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
<<<<<<< HEAD
import vn.edu.uth.scentstation.domain.brand.service.BrandService;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.dto.UserSummary;
=======
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
>>>>>>> rewrite-main
import vn.edu.uth.scentstation.domain.user.entity.Role;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.entity.UserRole;
import vn.edu.uth.scentstation.domain.user.repository.RoleRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRoleRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.JwtTokenService;

<<<<<<< HEAD
import java.util.Comparator;
=======
import java.util.LinkedHashMap;
>>>>>>> rewrite-main
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
<<<<<<< HEAD
import java.util.Objects;
=======
>>>>>>> rewrite-main
import java.util.Set;

@Service
public class AuthService {

<<<<<<< HEAD
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
=======
    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_LOCKED = "LOCKED";
    private static final String BRAND_SUSPENDED = "SUSPENDED";
>>>>>>> rewrite-main

    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RoleRepository roleRepository;
    private final BrandRepository brandRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
<<<<<<< HEAD
    private final ObjectProvider<AuditWriter> auditWriterProvider;
=======
    private final AuditWriter auditWriter;
>>>>>>> rewrite-main

    public AuthService(
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            RoleRepository roleRepository,
            BrandRepository brandRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
<<<<<<< HEAD
            ObjectProvider<AuditWriter> auditWriterProvider
=======
            AuditWriter auditWriter
>>>>>>> rewrite-main
    ) {
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.brandRepository = brandRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
<<<<<<< HEAD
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
=======
        this.auditWriter = auditWriter;
    }

    @Transactional
    public LoginResponse login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid email or password"));

        if (STATUS_LOCKED.equals(user.getStatus())) {
            throw ApiException.forbidden("ACCOUNT_LOCKED", "User account is locked");
        }
        if (!STATUS_ACTIVE.equals(user.getStatus())) {
            throw ApiException.forbidden("ACCOUNT_DISABLED", "User account is not active");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
        }

        if (user.getBrandId() != null) {
            Brand brand = brandRepository.findById(user.getBrandId())
                    .orElseThrow(() -> ApiException.forbidden("BRAND_NOT_FOUND", "Associated brand does not exist"));
            if (BRAND_SUSPENDED.equals(brand.getStatus())) {
                throw ApiException.forbidden("BRAND_SUSPENDED", "Associated brand is suspended");
            }
        }

        List<String> roles = loadRoleNames(user.getUserId());
        int tokenVersion = user.getTokenVersion() != null ? user.getTokenVersion() : 0;

        AuthenticatedUser authUser = new AuthenticatedUser(
>>>>>>> rewrite-main
                user.getUserId(),
                user.getBrandId(),
                user.getEmail(),
                user.getFullName(),
                tokenVersion,
<<<<<<< HEAD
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
=======
                new LinkedHashSet<>(roles)
        );
        String token = jwtTokenService.generateToken(authUser);

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("email", user.getEmail());
        after.put("tokenVersion", tokenVersion);
        after.put("roles", roles);

        auditWriter.write(new AuditEntry(
                user.getUserId(),
                user.getEmail(),
                user.getBrandId(),
                "LOGIN",
                "USER",
                user.getUserId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                after,
                "User authenticated successfully"
        ));

        return new LoginResponse(
                token,
                "Bearer",
                jwtTokenService.getExpirationSeconds(),
                UserResponse.from(user, roles)
        );
>>>>>>> rewrite-main
    }

    @Transactional
    public void logout(AuthenticatedUser actor) {
        User user = userRepository.findById(actor.userId())
<<<<<<< HEAD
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
=======
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found"));

        int previousVersion = user.getTokenVersion() != null ? user.getTokenVersion() : 0;
        int nextVersion = previousVersion + 1;
        user.setTokenVersion(nextVersion);
        userRepository.save(user);

        auditWriter.write(new AuditEntry(
                user.getUserId(),
                user.getEmail(),
                user.getBrandId(),
                "LOGOUT",
                "USER",
                user.getUserId(),
                null,
                "API",
                AuditEntry.SEVERITY_INFO,
                Map.of("tokenVersion", previousVersion),
                Map.of("tokenVersion", nextVersion),
                "User logged out and invalidated previous tokens"
        ));
    }

    @Transactional(readOnly = true)
    public UserResponse me(AuthenticatedUser actor) {
        User user = userRepository.findById(actor.userId())
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found"));
        List<String> roles = loadRoleNames(user.getUserId());
        return UserResponse.from(user, roles);
    }

    private List<String> loadRoleNames(Long userId) {
        List<UserRole> userRoles = userRoleRepository.findByIdUserId(userId);
        if (userRoles.isEmpty()) {
            return List.of();
        }
        Set<Long> roleIds = new LinkedHashSet<>();
        for (UserRole userRole : userRoles) {
            roleIds.add(userRole.getId().getRoleId());
        }
        return roleRepository.findAllById(roleIds).stream()
                .map(Role::getRoleName)
                .sorted()
                .toList();
    }
>>>>>>> rewrite-main
}
