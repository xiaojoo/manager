package com.enterprise.manager.modules.topology.repository;

import com.enterprise.manager.modules.requirement.entity.Requirement;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** 跨模块的工作流查询。先取可见且有参与关系的需求，再批量加载这些需求的明细。 */
public interface WorkflowRepository extends Repository<Requirement, Long> {

    Optional<Requirement> findById(Long id);

    @Query("""
            select r from Requirement r
            where r.projectId in :projects
              and (:requirementId is null or r.id = :requirementId)
              and (r.requesterId = :employee or r.businessOwnerId = :employee or r.assigneeId = :employee
                or exists (select 1 from RequirementActivity a where a.requirementId = r.id
                           and (a.actorId = :employee or a.assignedToId = :employee))
                or exists (select 1 from AcceptanceRecord t where t.requirementId = r.id and t.reviewerId = :employee)
                or exists (select 1 from CodeChange c where c.requirementId = r.id
                           and c.projectId = r.projectId and c.authorId = :employee)
                or exists (select 1 from TaskRelease d where d.requirementId = r.id and d.publisherId = :employee)
                or exists (select 1 from AuditLog l where l.resourceType = 'REQUIREMENT'
                           and l.resourceId = r.id and l.actorId = :employee and l.action in :actions))
            order by r.updatedAt desc, r.id desc
            """)
    List<Requirement> findTasks(@Param("projects") Collection<Long> projects,
                                @Param("employee") Long employeeId,
                                @Param("requirementId") Long requirementId,
                                @Param("actions") Collection<String> actions);

    /** 员工本人名下任务：发起、业务负责、当前/曾经执行、验收、代码作者；不含仅做过分诊、分派、评论等流程操作的需求。 */
    @Query("""
            select r from Requirement r
            where r.projectId in :projects
              and (:requirementId is null or r.id = :requirementId)
              and (r.requesterId = :employee or r.businessOwnerId = :employee or r.assigneeId = :employee
                or exists (select 1 from RequirementActivity a where a.requirementId = r.id and a.assignedToId = :employee)
                or exists (select 1 from AcceptanceRecord t where t.requirementId = r.id and t.reviewerId = :employee)
                or exists (select 1 from CodeChange c where c.requirementId = r.id
                           and c.projectId = r.projectId and c.authorId = :employee))
            order by r.updatedAt desc, r.id desc
            """)
    List<Requirement> findOwnedTasks(@Param("projects") Collection<Long> projects,
                                     @Param("employee") Long employeeId,
                                     @Param("requirementId") Long requirementId);

    // 仅投影工作流所需的摘要，不返回审计快照、账号标识和内部原因等字段。
    interface Event {
        Long getId();
        Long getResourceId();
        Long getActorId();
        String getActorName();
        String getAction();
        String getSummary();
        Instant getOccurredAt();
    }

    @Query("""
            select a.id as id, a.resourceId as resourceId, a.actorId as actorId, a.actorName as actorName,
                   a.action as action, a.summary as summary, a.occurredAt as occurredAt
            from AuditLog a
            where a.resourceType = :type and a.resourceId in :ids and a.action in :actions
            order by a.occurredAt, a.id
            """)
    List<Event> findEvents(@Param("type") String type, @Param("ids") Collection<Long> resourceIds,
                           @Param("actions") Collection<String> actions);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Requirement r where r.id = :id")
    Optional<Requirement> lockTask(@Param("id") Long id);
}
