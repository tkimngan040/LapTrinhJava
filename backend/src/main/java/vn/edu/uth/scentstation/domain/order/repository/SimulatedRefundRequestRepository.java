package vn.edu.uth.scentstation.domain.order.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.order.entity.SimulatedRefundRequest;
import vn.edu.uth.scentstation.domain.order.entity.SimulatedRefundRequestId;

import java.util.Optional;

public interface SimulatedRefundRequestRepository
        extends JpaRepository<SimulatedRefundRequest, SimulatedRefundRequestId> {

    Optional<SimulatedRefundRequest> findByProviderReference(String providerReference);
}
