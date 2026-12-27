package com.enterprise.manager.modules.audit.repository;

import com.enterprise.manager.modules.audit.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    @Query("""
            select a from AuditLog a
            where (:resourceType is null or a.resourceType = :resourceType)
              and (:resourceId is null or a.resourceId = :resourceId)
              and (:projectId is null or a.projectId = :projectId)
              and (:actorId is null or a.actorId = :actorId)
              and (:action is null or a.action = :action)
            order by a.occurredAt desc, a.id desc
            """)
    Page<AuditLog> search(@Param("resourceType") String resourceType,
                          @Param("resourceId") Long resourceId,
                          @Param("projectId") Long projectId,
                          @Param("actorId") Long actorId,
                          @Param("action") String action,
                          Pageable pageable);
}
