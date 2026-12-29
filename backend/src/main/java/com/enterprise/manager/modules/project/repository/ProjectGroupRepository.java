package com.enterprise.manager.modules.project.repository;

import com.enterprise.manager.modules.project.entity.ProjectGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProjectGroupRepository extends JpaRepository<ProjectGroup, Long> {

    List<ProjectGroup> findAllByOrderByIdAsc();
}
