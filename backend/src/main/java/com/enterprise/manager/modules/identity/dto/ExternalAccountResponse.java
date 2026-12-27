package com.enterprise.manager.modules.identity.dto;

import com.enterprise.manager.modules.identity.entity.ExternalAccount;
import com.enterprise.manager.modules.identity.enums.ExternalProvider;

import java.time.Instant;

public record ExternalAccountResponse(
        Long id,
        Long employeeId,
        ExternalProvider provider,
        String tenantId,
        String externalUserId,
        String displayName,
        Instant boundAt) {

    public static ExternalAccountResponse from(ExternalAccount account) {
        return new ExternalAccountResponse(account.getId(), account.getEmployeeId(), account.getProvider(),
                account.getTenantId(), account.getExternalUserId(), account.getDisplayName(), account.getCreatedAt());
    }
}
