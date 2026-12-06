package vn.edu.uth.scentstation.domain.catalog.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.edu.uth.scentstation.domain.catalog.entity.Campaign;

import java.time.Instant;
import java.util.List;

public interface CampaignRepository extends JpaRepository<Campaign, Long> {

    List<Campaign> findByBrandIdOrderByCampaignIdAsc(Long brandId);

    List<Campaign> findAllByOrderByCampaignIdAsc();

    /**
     * Every campaign that could price this order: one scoped to the slot, to
     * the machine, or to the product. Window and status are filtered here so
     * the caller only has to pick the narrowest scope.
     */
    @Query("""
            SELECT c FROM Campaign c
            WHERE c.brandId = :brandId
              AND c.status = 'ACTIVE'
              AND c.startsAt <= :now
              AND c.endsAt > :now
              AND (
                    c.slotId = :slotId
                 OR c.machineId = :machineId
                 OR c.productId = :productId
              )
            """)
    List<Campaign> findApplicable(
            @Param("brandId") Long brandId,
            @Param("slotId") Long slotId,
            @Param("machineId") Long machineId,
            @Param("productId") Long productId,
            @Param("now") Instant now
    );
}
