package com.enterprise.manager.modules.requirement.repository;

import com.enterprise.manager.modules.requirement.entity.RequirementComment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RequirementCommentRepository extends JpaRepository<RequirementComment, Long> {

    List<RequirementComment> findByRequirementIdOrderByIdAsc(Long requirementId);
}
