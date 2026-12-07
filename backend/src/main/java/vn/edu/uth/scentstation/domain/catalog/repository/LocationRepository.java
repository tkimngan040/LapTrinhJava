package vn.edu.uth.scentstation.domain.catalog.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Location;

import java.util.List;

public interface LocationRepository extends JpaRepository<Location, Long> {

    List<Location> findByBrandId(Long brandId);

    List<Location> findByBrandIdOrderByLocationIdAsc(Long brandId);

    List<Location> findAllByOrderByLocationIdAsc();
}
