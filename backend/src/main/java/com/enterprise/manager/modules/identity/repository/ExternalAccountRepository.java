package com.enterprise.manager.modules.identity.repository;

import com.enterprise.manager.modules.identity.entity.ExternalAccount;
import com.enterprise.manager.modules.identity.enums.ExternalProvider;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ExternalAccountRepository extends JpaRepository<ExternalAccount, Long> {

    List<ExternalAccount> findByEmployeeIdOrderByIdAsc(Long employeeId);

    Optional<ExternalAccount> findByProviderAndTenantIdAndExternalUserId(ExternalProvider provider,
                                                                         String tenantId,
                                                                         String externalUserId);

    Optional<ExternalAccount> findFirstByEmployeeIdAndProviderOrderByIdAsc(Long employeeId, ExternalProvider provider);
}
