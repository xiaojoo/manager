package com.enterprise.manager.modules.requirement.repository;

import com.enterprise.manager.modules.requirement.api.RequirementStatRow;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

public interface RequirementRepository extends JpaRepository<Requirement, Long>, JpaSpecificationExecutor<Requirement> {

    /**
     * 原子领取：仅当需求仍处于待领取且无负责人时，才由一条 UPDATE 同时写入负责人并推进到进行中。
     * 并发领取时数据库行锁保证只有一条语句影响 1 行，其余为 0 行。
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Requirement r
               set r.status = :inProgress,
                   r.assigneeId = :employeeId,
                   r.startedAt = :now,
                   r.updatedAt = :now,
                   r.version = r.version + 1
             where r.id = :id
               and r.status = :open
               and r.assigneeId is null
            """)
    int claimAtomic(@Param("id") Long id,
                    @Param("employeeId") Long employeeId,
                    @Param("open") RequirementStatus open,
                    @Param("inProgress") RequirementStatus inProgress,
                    @Param("now") Instant now);

    @Query("""
            select new com.enterprise.manager.modules.requirement.api.RequirementStatRow(
                r.projectId, r.status, r.priority, r.requirementType, r.assigneeId, r.dueDate, r.createdAt, r.completedAt)
            from Requirement r
            where r.projectId in :projectIds
            """)
    List<RequirementStatRow> findStatRows(@Param("projectIds") Collection<Long> projectIds);

    List<Requirement> findByProjectIdOrderByIdDesc(Long projectId);

    List<Requirement> findByParentIdOrderByIdAsc(Long parentId);

    long countByProjectId(Long projectId);

    boolean existsByProjectIdAndAssigneeIdAndStatusIn(Long projectId, Long assigneeId,
                                                       Collection<RequirementStatus> statuses);

    @Query("""
            select r from Requirement r
            where r.assigneeId = :employeeId
              and r.status in :statuses
              and (:projectId is null or r.projectId = :projectId)
            order by r.id desc
            """)
    List<Requirement> findAssignedOpen(@Param("employeeId") Long employeeId,
                                       @Param("statuses") Collection<RequirementStatus> statuses,
                                       @Param("projectId") Long projectId);

    @Query("""
            select count(r) from Requirement r
            where r.projectId = :projectId
              and r.assigneeId = :employeeId
              and r.status in :statuses
            """)
    long countByProjectAndAssigneeAndStatusIn(@Param("projectId") Long projectId,
                                              @Param("employeeId") Long employeeId,
                                              @Param("statuses") Collection<RequirementStatus> statuses);

    Page<Requirement> findByProjectId(Long projectId, Pageable pageable);
}
