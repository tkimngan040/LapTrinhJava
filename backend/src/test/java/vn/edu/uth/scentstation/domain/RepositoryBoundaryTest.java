package vn.edu.uth.scentstation.domain;

import org.junit.jupiter.api.Test;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.CrudRepository;
import vn.edu.uth.scentstation.domain.audit.repository.AuditLogRepository;
import vn.edu.uth.scentstation.domain.order.repository.OrderReviewRepository;
import vn.edu.uth.scentstation.domain.order.repository.OrderStatusEventRepository;

import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RepositoryBoundaryTest {

    @Test
    void orderReviewRepositoryDoesNotExposeDeleteOrJpaRepository() {
        assertThat(JpaRepository.class.isAssignableFrom(OrderReviewRepository.class)).isFalse();
        assertThat(CrudRepository.class.isAssignableFrom(OrderReviewRepository.class)).isFalse();

        List<String> methodNames = Arrays.stream(OrderReviewRepository.class.getMethods())
                .map(Method::getName)
                .toList();
        assertThat(methodNames).noneMatch(name -> name.startsWith("delete"));
    }

    @Test
    void orderStatusEventRepositoryIsStrictlyReadOnly() {
        assertThat(JpaRepository.class.isAssignableFrom(OrderStatusEventRepository.class)).isFalse();
        assertThat(CrudRepository.class.isAssignableFrom(OrderStatusEventRepository.class)).isFalse();

        List<String> methodNames = Arrays.stream(OrderStatusEventRepository.class.getMethods())
                .map(Method::getName)
                .toList();
        assertThat(methodNames).noneMatch(name -> name.startsWith("save") || name.startsWith("delete"));
    }

    @Test
    void auditLogRepositoryIsAppendAndSearchOnly() {
        assertThat(JpaRepository.class.isAssignableFrom(AuditLogRepository.class)).isFalse();

        List<String> methodNames = Arrays.stream(AuditLogRepository.class.getDeclaredMethods())
                .map(Method::getName)
                .toList();
        assertThat(methodNames).noneMatch(name -> name.startsWith("update") || name.startsWith("delete"));
    }
}
