package com.enterprise.manager.modules.permission.repository;

import com.enterprise.manager.modules.permission.entity.PermissionGrant;
import com.enterprise.manager.modules.permission.enums.PermissionSubjectType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PermissionGrantRepository extends JpaRepository<PermissionGrant, Long> {

    List<PermissionGrant> findBySubjectType(PermissionSubjectType subjectType);

    List<PermissionGrant> findBySubjectTypeAndSubjectKey(PermissionSubjectType subjectType, String subjectKey);
}
