package com.enterprise.manager.modules.identity.service;

import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.identity.api.JobTitleCount;
import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.modules.identity.enums.ExternalProvider;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.modules.identity.repository.ExternalAccountRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** {@link IdentityQueryApi} 的默认实现：只读查询员工目录与外部账号绑定。 */
@Service
@Transactional(readOnly = true)
public class IdentityQueryService implements IdentityQueryApi {

    private final EmployeeRepository employeeRepository;
    private final ExternalAccountRepository externalAccountRepository;

    public IdentityQueryService(EmployeeRepository employeeRepository,
                                ExternalAccountRepository externalAccountRepository) {
        this.employeeRepository = employeeRepository;
        this.externalAccountRepository = externalAccountRepository;
    }

    @Override
    public Optional<EmployeeRef> findById(Long employeeId) {
        if (employeeId == null) {
            return Optional.empty();
        }
        return employeeRepository.findById(employeeId).map(this::toRef);
    }

    @Override
    public Optional<EmployeeRef> findByEmployeeNo(String employeeNo) {
        if (employeeNo == null || employeeNo.isBlank()) {
            return Optional.empty();
        }
        return employeeRepository.findByEmployeeNo(employeeNo.trim()).map(this::toRef);
    }

    @Override
    public Map<Long, EmployeeRef> findAllById(Collection<Long> employeeIds) {
        if (employeeIds == null || employeeIds.isEmpty()) {
            return Map.of();
        }
        return employeeRepository.findAllById(employeeIds).stream()
                .map(this::toRef)
                .collect(Collectors.toMap(EmployeeRef::id, Function.identity()));
    }

    @Override
    public boolean isActive(Long employeeId) {
        return employeeRepository.findById(employeeId)
                .map(e -> e.getStatus() == EmployeeStatus.ACTIVE)
                .orElse(false);
    }

    @Override
    public Optional<String> findExternalUserId(Long employeeId, String provider) {
        if (employeeId == null || provider == null) {
            return Optional.empty();
        }
        try {
            ExternalProvider externalProvider = ExternalProvider.valueOf(provider.trim().toUpperCase());
            return externalAccountRepository
                    .findFirstByEmployeeIdAndProviderOrderByIdAsc(employeeId, externalProvider)
                    .map(a -> a.getExternalUserId());
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    @Override
    public List<JobTitleCount> countByJobTitle() {
        return employeeRepository.countByTitle().stream()
                .map(row -> new JobTitleCount((String) row[0], ((Number) row[1]).longValue()))
                .toList();
    }

    private EmployeeRef toRef(Employee employee) {
        return new EmployeeRef(
                employee.getId(),
                employee.getEmployeeNo(),
                employee.getName(),
                employee.getEmail(),
                employee.getTitle(),
                employee.getDepartmentId(),
                employee.getStatus() == EmployeeStatus.ACTIVE,
                Set.copyOf(employee.getPlatformRoles()));
    }
}
