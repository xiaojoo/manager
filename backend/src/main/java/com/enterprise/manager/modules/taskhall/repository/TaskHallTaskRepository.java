package com.enterprise.manager.modules.taskhall.repository;

import com.enterprise.manager.modules.taskhall.entity.TaskHallTask;
import com.enterprise.manager.modules.taskhall.enums.TaskStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface TaskHallTaskRepository extends JpaRepository<TaskHallTask, Long> {

    List<TaskHallTask> findAllByOrderByIdAsc();

    long countByStatus(TaskStatus status);

    long countByClaimerIdAndStatus(Long claimerId, TaskStatus status);

    long countByClaimerId(Long claimerId);

    @Query("select coalesce(sum(t.rewardPoints), 0) from TaskHallTask t where t.status = :status")
    long sumRewardPointsByStatus(@Param("status") TaskStatus status);

    /** 原子接榜：仅当任务仍可接榜时写入领取人，并发下只有一人成功。 */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update TaskHallTask t
               set t.status = :claimed,
                   t.claimerId = :employeeId,
                   t.claimerName = :claimerName,
                   t.claimedAt = :now,
                   t.updatedAt = :now,
                   t.version = t.version + 1
             where t.id = :id
               and t.status = :open
            """)
    int claimAtomic(@Param("id") Long id,
                    @Param("employeeId") Long employeeId,
                    @Param("claimerName") String claimerName,
                    @Param("open") TaskStatus open,
                    @Param("claimed") TaskStatus claimed,
                    @Param("now") Instant now);
}