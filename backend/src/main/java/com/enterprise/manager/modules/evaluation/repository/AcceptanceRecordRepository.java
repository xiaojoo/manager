package com.enterprise.manager.modules.evaluation.repository;

import com.enterprise.manager.modules.evaluation.entity.AcceptanceRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface AcceptanceRecordRepository extends JpaRepository<AcceptanceRecord, Long> {

    List<AcceptanceRecord> findByRequirementIdOrderByReviewRoundDescIdDesc(Long requirementId);

    @Query("select coalesce(max(a.reviewRound), 0) from AcceptanceRecord a where a.requirementId = :requirementId")
    int maxReviewRound(@Param("requirementId") Long requirementId);

    List<AcceptanceRecord> findByRequirementIdInOrderByReviewRoundAscIdAsc(Collection<Long> requirementIds);
}
