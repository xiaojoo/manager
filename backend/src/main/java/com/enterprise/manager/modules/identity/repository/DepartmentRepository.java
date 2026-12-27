package com.enterprise.manager.modules.identity.repository;

import com.enterprise.manager.modules.identity.entity.Department;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DepartmentRepository extends JpaRepository<Department, Long> {

    Optional<Department> findByCode(String code);

    boolean existsByCode(String code);

    List<Department> findAllByOrderByCodeAsc();

    long countByParentIdAndActiveTrue(Long parentId);
}
