package com.enterprise.manager.modules.requirement.repository;

import com.enterprise.manager.modules.requirement.entity.RequirementActivity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface RequirementActivityRepository extends JpaRepository<RequirementActivity, Long> {

    List<RequirementActivity> findByRequirementIdOrderByIdDesc(Long requirementId);

    List<RequirementActivity> findByRequirementIdInOrderByCreatedAtAscIdAsc(Collection<Long> requirementIds);
}
