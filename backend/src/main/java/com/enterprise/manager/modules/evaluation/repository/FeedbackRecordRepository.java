package com.enterprise.manager.modules.evaluation.repository;

import com.enterprise.manager.modules.evaluation.entity.FeedbackRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FeedbackRecordRepository extends JpaRepository<FeedbackRecord, Long> {

    Optional<FeedbackRecord> findByRequirementId(Long requirementId);
}
