package vn.edu.uth.scentstation.domain.user.service;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.brand.entity.Brand;
import vn.edu.uth.scentstation.domain.brand.repository.BrandRepository;
import vn.edu.uth.scentstation.domain.user.dto.LoginRequest;
import vn.edu.uth.scentstation.domain.user.dto.LoginResponse;
import vn.edu.uth.scentstation.domain.user.dto.UserResponse;
import vn.edu.uth.scentstation.domain.user.entity.Role;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.entity.UserRole;
import vn.edu.uth.scentstation.domain.user.repository.RoleRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.domain.user.repository.UserRoleRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.JwtTokenService;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class AuthService {

    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_LOCKED = "LOCKED";
    private static final String BRAND_SUSPENDED = "SUSPENDED";

    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RoleRepository roleRepository;
    private final BrandRepository brandRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final AuditWriter auditWriter;

    public AuthService(
            UserRepository userRepository,
            UserRoleRepository userRoleRepository,
            RoleRepository roleRepository,
            BrandRepository brandRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            AuditWriter auditWriter
    ) {
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.roleRepository = roleRepository;
        this.brandRepository = brandRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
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
                user.getUserId(),
                user.getBrandId(),
                user.getEmail(),
                user.getFullName(),
                tokenVersion,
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
    }

    @Transactional
    public void logout(AuthenticatedUser actor) {
        User user = userRepository.findById(actor.userId())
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
}
