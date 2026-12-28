package com.enterprise.manager.modules.topology.repository;

import com.enterprise.manager.modules.topology.entity.TaskRelease;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface TaskReleaseRepository extends JpaRepository<TaskRelease, Long> {

    List<TaskRelease> findByRequirementIdInOrderByReleasedAtDescIdDesc(Collection<Long> requirementIds);

    boolean existsByRequirementIdAndEnvironmentAndReleaseTag(Long requirementId, String environment, String releaseTag);
}
