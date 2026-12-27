package com.enterprise.manager.modules.project.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * 项目成员关系。移除成员时不删除记录：active=false 且记录 leftAt，保留历史供审计与追溯。
 */
@Entity
@Table(name = "project_members")
public class ProjectMember extends BaseEntity {

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(name = "employee_id", nullable = false)
    private Long employeeId;

    @Enumerated(EnumType.STRING)
    @Column(name = "member_role", nullable = false, length = 32)
    private ProjectRole role;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "joined_at", nullable = false)
    private Instant joinedAt;

    @Column(name = "left_at")
    private Instant leftAt;

    protected ProjectMember() {
    }

    public ProjectMember(Long projectId, Long employeeId, ProjectRole role) {
        this.projectId = projectId;
        this.employeeId = employeeId;
        this.role = role;
        this.active = true;
        this.joinedAt = Instant.now();
    }

    public void changeRole(ProjectRole role) {
        this.role = role;
    }

    public void deactivate() {
        this.active = false;
        this.leftAt = Instant.now();
    }

    public void reactivate(ProjectRole role) {
        this.role = role;
        this.active = true;
        this.joinedAt = Instant.now();
        this.leftAt = null;
    }

    public Long getProjectId() {
        return projectId;
    }

    public Long getEmployeeId() {
        return employeeId;
    }

    public ProjectRole getRole() {
        return role;
    }

    public boolean isActive() {
        return active;
    }

    public Instant getJoinedAt() {
        return joinedAt;
    }

    public Instant getLeftAt() {
        return leftAt;
    }
}
