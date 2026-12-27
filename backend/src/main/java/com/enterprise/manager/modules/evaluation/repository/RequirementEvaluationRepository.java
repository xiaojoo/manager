package com.enterprise.manager.modules.evaluation.repository;

import com.enterprise.manager.modules.evaluation.entity.RequirementEvaluation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface RequirementEvaluationRepository extends JpaRepository<RequirementEvaluation, Long> {

    Optional<RequirementEvaluation> findByRequirementId(Long requirementId);
}
