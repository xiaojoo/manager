package com.enterprise.manager.modules.project.repository;

import com.enterprise.manager.modules.project.entity.ProjectMember;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ProjectMemberRepository extends JpaRepository<ProjectMember, Long> {

    Optional<ProjectMember> findByProjectIdAndEmployeeId(Long projectId, Long employeeId);

    boolean existsByProjectIdAndEmployeeIdAndActiveTrue(Long projectId, Long employeeId);

    List<ProjectMember> findByProjectIdOrderByActiveDescIdAsc(Long projectId);

    List<ProjectMember> findByEmployeeIdAndActiveTrueOrderByProjectIdAsc(Long employeeId);

    long countByProjectIdAndRoleAndActiveTrue(Long projectId, ProjectRole role);

    @Query("select m.projectId, count(m) from ProjectMember m where m.active = true group by m.projectId")
    List<Object[]> countActiveByProject();

    @Query("""
            select m.projectId from ProjectMember m
            where m.employeeId = :employeeId and m.active = true and m.role in :roles
            """)
    List<Long> findProjectIdsByMemberAndRoles(@Param("employeeId") Long employeeId,
                                              @Param("roles") Collection<ProjectRole> roles);
}
