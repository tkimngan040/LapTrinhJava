package vn.edu.uth.scentstation.domain.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.user.entity.Role;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RoleRepository extends JpaRepository<Role, Long> {

    Optional<Role> findByRoleName(String roleName);

    List<Role> findByRoleNameIn(Collection<String> roleNames);

    List<Role> findAllByOrderByRoleIdAsc();
}
