package vn.edu.uth.scentstation.domain.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.uth.scentstation.domain.user.entity.UserRole;
import vn.edu.uth.scentstation.domain.user.entity.UserRoleId;

import java.util.Collection;
import java.util.List;

public interface UserRoleRepository extends JpaRepository<UserRole, UserRoleId> {

    List<UserRole> findByIdUserId(Long userId);

    List<UserRole> findByIdUserIdIn(Collection<Long> userIds);

    List<UserRole> findByIdRoleId(Long roleId);

    void deleteByIdUserId(Long userId);
}
