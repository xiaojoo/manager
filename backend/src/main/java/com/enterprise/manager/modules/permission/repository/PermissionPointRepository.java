package com.enterprise.manager.modules.permission.repository;

import com.enterprise.manager.modules.permission.entity.PermissionPoint;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PermissionPointRepository extends JpaRepository<PermissionPoint, Long> {

    List<PermissionPoint> findAllByOrderBySortOrderAscIdAsc();

    Optional<PermissionPoint> findByCode(String code);
}
