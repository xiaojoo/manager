package com.enterprise.manager.modules.identity.service;

import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.identity.dto.BindExternalAccountRequest;
import com.enterprise.manager.modules.identity.dto.ExternalAccountResponse;
import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.entity.ExternalAccount;
import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.modules.identity.repository.ExternalAccountRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** 多平台账号绑定：身份提供方 + 租户/企业 ID + 外部 userId 唯一映射到内部员工。 */
@Service
public class ExternalAccountService {

    private final ExternalAccountRepository externalAccountRepository;
    private final EmployeeRepository employeeRepository;
    private final AuditRecorder auditRecorder;

    public ExternalAccountService(ExternalAccountRepository externalAccountRepository,
                                  EmployeeRepository employeeRepository,
                                  AuditRecorder auditRecorder) {
        this.externalAccountRepository = externalAccountRepository;
        this.employeeRepository = employeeRepository;
        this.auditRecorder = auditRecorder;
    }

    @Transactional(readOnly = true)
    public List<ExternalAccountResponse> listByEmployee(Long employeeId) {
        requireEmployee(employeeId);
        return externalAccountRepository.findByEmployeeIdOrderByIdAsc(employeeId).stream()
                .map(ExternalAccountResponse::from)
                .toList();
    }

    @Transactional
    public ExternalAccountResponse bind(Long employeeId, BindExternalAccountRequest request, CurrentUser actor) {
        requireOrgAdmin(actor);
        Employee employee = requireEmployee(employeeId);
        if (employee.getStatus() != EmployeeStatus.ACTIVE) {
            throw new ConflictException("员工已停用，无法绑定外部账号");
        }
        String tenantId = request.tenantId().trim();
        String externalUserId = request.externalUserId().trim();
        ExternalAccount existing = externalAccountRepository
                .findByProviderAndTenantIdAndExternalUserId(request.provider(), tenantId, externalUserId)
                .orElse(null);
        if (existing != null) {
            if (existing.getEmployeeId().equals(employeeId)) {
                throw new ConflictException("该外部账号已绑定至当前员工");
            }
            throw new ConflictException("该外部账号已绑定至其他员工，禁止重复映射或仅凭邮箱自动合并");
        }
        ExternalAccount account = externalAccountRepository.save(new ExternalAccount(employeeId, request.provider(),
                tenantId, externalUserId, trimToNull(request.displayName())));
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("EXTERNAL_ACCOUNT_BOUND")
                .resource("EMPLOYEE", employeeId)
                .summary("为员工 " + employee.getEmployeeNo() + " 绑定 " + request.provider() + " 账号")
                .after(describe(account))
                .build());
        return ExternalAccountResponse.from(account);
    }

    @Transactional
    public void unbind(Long bindingId, CurrentUser actor) {
        requireOrgAdmin(actor);
        ExternalAccount account = externalAccountRepository.findById(bindingId)
                .orElseThrow(() -> new NotFoundException("外部账号绑定不存在"));
        Employee employee = requireEmployee(account.getEmployeeId());
        externalAccountRepository.delete(account);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("EXTERNAL_ACCOUNT_UNBOUND")
                .resource("EMPLOYEE", employee.getId())
                .summary("解绑员工 " + employee.getEmployeeNo() + " 的 " + account.getProvider() + " 账号")
                .before(describe(account))
                .build());
    }

    private Employee requireEmployee(Long employeeId) {
        return employeeRepository.findById(employeeId).orElseThrow(() -> new NotFoundException("员工不存在"));
    }

    private static void requireOrgAdmin(CurrentUser actor) {
        if (!actor.isOrgAdmin()) {
            throw new ForbiddenException("仅组织管理员可维护外部账号绑定");
        }
    }

    private static String describe(ExternalAccount a) {
        return "provider=" + a.getProvider() + ", tenantId=" + a.getTenantId()
                + ", externalUserId=" + a.getExternalUserId() + ", displayName=" + a.getDisplayName();
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
