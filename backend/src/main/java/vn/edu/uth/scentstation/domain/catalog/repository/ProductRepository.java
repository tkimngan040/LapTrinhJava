package vn.edu.uth.scentstation.domain.catalog.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;

import java.util.List;

public interface ProductRepository extends JpaRepository<Product, Long> {

    List<Product> findByBrandId(Long brandId);

    List<Product> findByBrandIdOrderByProductIdAsc(Long brandId);

    List<Product> findAllByOrderByProductIdAsc();
}
