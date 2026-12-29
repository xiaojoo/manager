package com.enterprise.manager.modules.project.repository;

import com.enterprise.manager.modules.project.entity.ProjectGroupMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProjectGroupMemberRepository extends JpaRepository<ProjectGroupMember, Long> {

    List<ProjectGroupMember> findByGroupIdOrderByIdAsc(Long groupId);

    Optional<ProjectGroupMember> findByGroupIdAndEmployeeId(Long groupId, Long employeeId);

    List<ProjectGroupMember> findByEmployeeId(Long employeeId);
}
