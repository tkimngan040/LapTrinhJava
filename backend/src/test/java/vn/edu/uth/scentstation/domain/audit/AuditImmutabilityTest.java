package vn.edu.uth.scentstation.domain.audit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.repository.CrudRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.domain.audit.controller.AuditController;
import vn.edu.uth.scentstation.domain.audit.dto.AuditLogFilterRequest;
import vn.edu.uth.scentstation.domain.audit.repository.AuditLogRepository;
import vn.edu.uth.scentstation.domain.audit.service.AuditQueryService;
import vn.edu.uth.scentstation.domain.order.repository.OrderReviewRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;
import vn.edu.uth.scentstation.security.TenantContext;

import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

class AuditImmutabilityTest {

    private static final List<String> FORBIDDEN_MUTATION_KEYWORDS = List.of(
            "update", "delete", "remove", "truncate", "purge", "clear", "drop", "modify", "edit"
    );

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void auditLogRepositoryExposesNoUpdateOrDeleteOperations() {
        List<String> publicMethods = Arrays.stream(AuditLogRepository.class.getDeclaredMethods())
                .map(m -> m.getName().toLowerCase(Locale.ROOT))
                .toList();

        assertThat(publicMethods).contains("append", "findrecent", "search");
        for (String methodName : publicMethods) {
            for (String forbidden : FORBIDDEN_MUTATION_KEYWORDS) {
                assertThat(methodName)
                        .as("AuditLogRepository method '%s' must not mutate or delete audit logs", methodName)
                        .doesNotContain(forbidden);
            }
        }
    }

    @Test
    void auditQueryServiceExposesOnlyReadOperations() {
        List<String> declaredMethods = Arrays.stream(AuditQueryService.class.getDeclaredMethods())
                .map(m -> m.getName().toLowerCase(Locale.ROOT))
                .toList();

        assertThat(declaredMethods).containsExactly("search");
        for (String methodName : declaredMethods) {
            for (String forbidden : FORBIDDEN_MUTATION_KEYWORDS) {
                assertThat(methodName).doesNotContain(forbidden);
            }
        }
    }

    @Test
    void auditControllerExposesNoWriteOrDeleteEndpointsAndRequiresPlatformSuperAdmin() {
        PreAuthorize classPreAuthorize = AuditController.class.getAnnotation(PreAuthorize.class);
        assertThat(classPreAuthorize).isNotNull();
        assertThat(classPreAuthorize.value()).contains("PLATFORM_SUPER_ADMIN");

        for (Method method : AuditController.class.getDeclaredMethods()) {
            assertThat(method.getAnnotation(PostMapping.class)).isNull();
            assertThat(method.getAnnotation(PutMapping.class)).isNull();
            assertThat(method.getAnnotation(PatchMapping.class)).isNull();
            assertThat(method.getAnnotation(DeleteMapping.class)).isNull();
        }
    }

    @Test
    void orderReviewRepositoryExposesNoDeleteOperations() {
        assertThat(CrudRepository.class.isAssignableFrom(OrderReviewRepository.class)).isFalse();

        List<String> allMethods = Arrays.stream(OrderReviewRepository.class.getMethods())
                .map(m -> m.getName().toLowerCase(Locale.ROOT))
                .toList();

        assertThat(allMethods).contains("save", "findbyid", "findbyorderid");
        for (String methodName : allMethods) {
            for (String forbidden : FORBIDDEN_MUTATION_KEYWORDS) {
                assertThat(methodName)
                        .as("OrderReviewRepository method '%s' must not delete or mutate reviews", methodName)
                        .doesNotContain(forbidden);
            }
        }
    }

    @Test
    void auditQueryServiceRejectsNonPlatformAdmin() {
        AuditLogRepository repository = mock(AuditLogRepository.class);
        AuditQueryService service = new AuditQueryService(repository);

        TenantContext.set(new AuthenticatedUser(
                2L, 1L, "ops@brand.local", "Ops Manager", 0, Set.of(Roles.OPERATIONS_MANAGER)
        ));

        assertThatThrownBy(() -> service.search(
                new AuditLogFilterRequest(null, null, null, null, null, null, null, null, 50)
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }
}
