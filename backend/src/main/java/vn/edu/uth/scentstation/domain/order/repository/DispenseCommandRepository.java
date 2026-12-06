package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DispenseCommandRepository extends JpaRepository<DispenseCommand, Long> {

    Optional<DispenseCommand> findByCommandReference(String commandReference);

    Optional<DispenseCommand> findByIdempotencyKey(String idempotencyKey);

    List<DispenseCommand> findByOrderId(Long orderId);

    List<DispenseCommand> findByOrderIdAndStatusIn(Long orderId, Collection<String> statuses);

    List<DispenseCommand> findByStatusInAndIssuedAtBefore(Collection<String> statuses, Instant cutoff);
}
