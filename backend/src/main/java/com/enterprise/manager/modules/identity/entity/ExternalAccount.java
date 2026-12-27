package com.enterprise.manager.modules.identity.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.identity.enums.ExternalProvider;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** 外部账号绑定：同一员工可绑定多个平台账号；同一外部账号只能映射到一个内部员工。 */
@Entity
@Table(name = "external_accounts")
public class ExternalAccount extends BaseEntity {

    @Column(name = "employee_id", nullable = false)
    private Long employeeId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private ExternalProvider provider;

    @Column(name = "tenant_id", nullable = false, length = 64)
    private String tenantId;

    @Column(name = "external_user_id", nullable = false, length = 128)
    private String externalUserId;

    @Column(name = "display_name", length = 120)
    private String displayName;

    protected ExternalAccount() {
    }

    public ExternalAccount(Long employeeId, ExternalProvider provider, String tenantId,
                           String externalUserId, String displayName) {
        this.employeeId = employeeId;
        this.provider = provider;
        this.tenantId = tenantId;
        this.externalUserId = externalUserId;
        this.displayName = displayName;
    }

    public Long getEmployeeId() {
        return employeeId;
    }

    public ExternalProvider getProvider() {
        return provider;
    }

    public String getTenantId() {
        return tenantId;
    }

    public String getExternalUserId() {
        return externalUserId;
    }

    public String getDisplayName() {
        return displayName;
    }
}
