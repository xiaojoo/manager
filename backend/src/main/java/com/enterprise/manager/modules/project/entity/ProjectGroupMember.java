package com.enterprise.manager.modules.project.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** 项目组成员关系。 */
@Entity
@Table(name = "project_group_members")
public class ProjectGroupMember extends BaseEntity {

    @Column(name = "group_id", nullable = false)
    private Long groupId;

    @Column(name = "employee_id", nullable = false)
    private Long employeeId;

    protected ProjectGroupMember() {
    }

    public ProjectGroupMember(Long groupId, Long employeeId) {
        this.groupId = groupId;
        this.employeeId = employeeId;
    }

    public Long getGroupId() {
        return groupId;
    }

    public Long getEmployeeId() {
        return employeeId;
    }
}
