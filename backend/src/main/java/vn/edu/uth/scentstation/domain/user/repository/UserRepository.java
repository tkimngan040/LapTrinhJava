package vn.edu.uth.scentstation.domain.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.user.entity.User;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    List<User> findByBrandId(Long brandId);

    List<User> findByBrandIdOrderByUserIdAsc(Long brandId);

    List<User> findAllByOrderByUserIdAsc();

    Optional<User> findByUserIdAndBrandId(Long userId, Long brandId);
}
