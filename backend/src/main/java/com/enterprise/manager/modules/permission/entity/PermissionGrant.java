package com.enterprise.manager.modules.permission.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.permission.enums.PermissionSubjectType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** 权限授予：某岗位（含 DEFAULT 兜底）或某平台角色已开通的权限点。 */
@Entity
@Table(name = "permission_grants")
public class PermissionGrant extends BaseEntity {

    @Enumerated(EnumType.STRING)
    @Column(name = "subject_type", nullable = false, length = 24)
    private PermissionSubjectType subjectType;

    @Column(name = "subject_key", nullable = false, length = 100)
    private String subjectKey;

    @Column(name = "permission_code", nullable = false, length = 64)
    private String permissionCode;

    protected PermissionGrant() {
    }

    public PermissionGrant(PermissionSubjectType subjectType, String subjectKey, String permissionCode) {
        this.subjectType = subjectType;
        this.subjectKey = subjectKey;
        this.permissionCode = permissionCode;
    }

    public PermissionSubjectType getSubjectType() {
        return subjectType;
    }

    public String getSubjectKey() {
        return subjectKey;
    }

    public String getPermissionCode() {
        return permissionCode;
    }
}
