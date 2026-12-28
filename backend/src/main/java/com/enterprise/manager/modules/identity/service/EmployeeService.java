package com.enterprise.manager.modules.identity.service;

import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.identity.dto.AuthMeResponse;
import com.enterprise.manager.modules.identity.dto.CreateEmployeeRequest;
import com.enterprise.manager.modules.identity.dto.DevUserOption;
import com.enterprise.manager.modules.identity.dto.EmployeeResponse;
import com.enterprise.manager.modules.identity.dto.UpdateEmployeeRequest;
import com.enterprise.manager.modules.identity.entity.Department;
import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.modules.identity.repository.DepartmentRepository;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.security.CurrentUser;
import com.enterprise.manager.security.PlatformRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

/** 员工目录服务：查询、建档、编辑、停用/启用、平台角色维护。 */
@Service
public class EmployeeService {

    private final EmployeeRepository employeeRepository;
    private final DepartmentRepository departmentRepository;
    private final AuditRecorder auditRecorder;

    public EmployeeService(EmployeeRepository employeeRepository, DepartmentRepository departmentRepository,
                           AuditRecorder auditRecorder) {
        this.employeeRepository = employeeRepository;
        this.departmentRepository = departmentRepository;
        this.auditRecorder = auditRecorder;
    }

    @Transactional(readOnly = true)
    public PageResult<EmployeeResponse> list(String keyword, Long departmentId, EmployeeStatus status,
                                             int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), 100);
        int safePage = Math.max(page, 0);
        // PostgreSQL 在 concat 中会将无类型的 null 参数推断为 bytea。
        String kw = keyword == null ? "" : keyword.strip();
        Page<Employee> result = employeeRepository.search(kw, departmentId, status, PageRequest.of(safePage, safeSize));
        Map<Long, String> deptNames = departmentNames();
        return PageResult.from(result, e -> toResponse(e, deptNames.get(e.getDepartmentId())));
    }

    @Transactional(readOnly = true)
    public EmployeeResponse get(Long id) {
        Employee employee = requireEmployee(id);
        return toResponse(employee, departmentName(employee.getDepartmentId()));
    }

    @Transactional
    public EmployeeResponse create(CreateEmployeeRequest request, CurrentUser actor) {
        requireOrgAdmin(actor);
        String employeeNo = request.employeeNo().trim().toUpperCase();
        if (employeeRepository.existsByEmployeeNo(employeeNo)) {
            throw new ConflictException("员工号已存在：" + employeeNo);
        }
        Department department = requireActiveDepartment(request.departmentId());
        Employee employee = new Employee(employeeNo, request.name().trim(), trimToNull(request.email()),
                trimToNull(request.title()), department.getId());
        employee = employeeRepository.save(employee);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("EMPLOYEE_CREATED")
                .resource("EMPLOYEE", employee.getId())
                .summary("新建员工 " + employee.getEmployeeNo() + " " + employee.getName())
                .after(snapshot(employee))
                .build());
        return toResponse(employee, department.getName());
    }

    @Transactional
    public EmployeeResponse update(Long id, UpdateEmployeeRequest request, CurrentUser actor) {
        requireOrgAdmin(actor);
        Employee employee = requireEmployee(id);
        Department department = requireActiveDepartment(request.departmentId());
        String before = snapshot(employee);
        String title = trimToNull(request.title());
        String summary = "更新员工资料 " + employee.getEmployeeNo();
        if (!department.getId().equals(employee.getDepartmentId())) {
            summary += " · 调入" + department.getName();
        }
        if (!Objects.equals(employee.getTitle(), title)) {
            summary += " · 岗位由" + Objects.toString(employee.getTitle(), "未指定") + "变更为" + Objects.toString(title, "未指定");
        }
        employee.setName(request.name().trim());
        employee.setEmail(trimToNull(request.email()));
        employee.setTitle(title);
        employee.setDepartmentId(department.getId());
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("EMPLOYEE_UPDATED")
                .resource("EMPLOYEE", employee.getId())
                .summary(summary)
                .before(before)
                .after(snapshot(employee))
                .build());
        return toResponse(employee, department.getName());
    }

    @Transactional
    public EmployeeResponse disable(Long id, String reason, CurrentUser actor) {
        requireOrgAdmin(actor);
        if (actor.employeeId().equals(id)) {
            throw new BadRequestException("不能停用当前登录账号");
        }
        Employee employee = requireEmployee(id);
        if (employee.getStatus() == EmployeeStatus.DISABLED) {
            throw new ConflictException("员工已处于停用状态");
        }
        if (employee.getPlatformRoles().contains(PlatformRole.PLATFORM_ADMIN)
                && employeeRepository.countByPlatformRoleAndStatus(PlatformRole.PLATFORM_ADMIN, EmployeeStatus.ACTIVE) <= 1) {
            throw new ConflictException("平台须至少保留一名在职平台管理员，无法停用该员工");
        }
        if (employee.getPlatformRoles().contains(PlatformRole.ORG_ADMIN)
                && employeeRepository.countByPlatformRoleAndStatus(PlatformRole.ORG_ADMIN, EmployeeStatus.ACTIVE) <= 1) {
            throw new ConflictException("组织须至少保留一名在职组织管理员，无法停用该员工");
        }
        String before = snapshot(employee);
        employee.setStatus(EmployeeStatus.DISABLED);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("EMPLOYEE_DISABLED")
                .resource("EMPLOYEE", employee.getId())
                .summary("停用员工 " + employee.getEmployeeNo() + " " + employee.getName())
                .before(before)
                .after(snapshot(employee))
                .reason(trimToNull(reason))
                .build());
        return toResponse(employee, departmentName(employee.getDepartmentId()));
    }

    @Transactional
    public EmployeeResponse enable(Long id, CurrentUser actor) {
        requireOrgAdmin(actor);
        Employee employee = requireEmployee(id);
        if (employee.getStatus() == EmployeeStatus.ACTIVE) {
            throw new ConflictException("员工已处于在职状态");
        }
        String before = snapshot(employee);
        employee.setStatus(EmployeeStatus.ACTIVE);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("EMPLOYEE_ENABLED")
                .resource("EMPLOYEE", employee.getId())
                .summary("启用员工 " + employee.getEmployeeNo() + " " + employee.getName())
                .before(before)
                .after(snapshot(employee))
                .build());
        return toResponse(employee, departmentName(employee.getDepartmentId()));
    }

    @Transactional
    public EmployeeResponse updatePlatformRoles(Long id, Set<PlatformRole> roles, CurrentUser actor) {
        if (!actor.isPlatformAdmin()) {
            throw new ForbiddenException("仅平台管理员可变更平台角色");
        }
        Employee employee = requireEmployee(id);
        Set<PlatformRole> target = roles == null ? EnumSet.noneOf(PlatformRole.class)
                : EnumSet.copyOf(roles.isEmpty() ? EnumSet.noneOf(PlatformRole.class) : roles);
        if (employee.getStatus() == EmployeeStatus.ACTIVE) {
            guardLastRole(employee, target, PlatformRole.PLATFORM_ADMIN, "平台须至少保留一名在职平台管理员");
            guardLastRole(employee, target, PlatformRole.ORG_ADMIN, "组织须至少保留一名在职组织管理员");
        }
        String before = snapshot(employee);
        employee.setPlatformRoles(target);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PLATFORM_ROLES_UPDATED")
                .resource("EMPLOYEE", employee.getId())
                .summary("调整员工平台角色 " + employee.getEmployeeNo())
                .before(before)
                .after(snapshot(employee))
                .build());
        return toResponse(employee, departmentName(employee.getDepartmentId()));
    }

    @Transactional(readOnly = true)
    public List<DevUserOption> listDevUsers() {
        Map<Long, String> deptNames = departmentNames();
        return employeeRepository.findByStatusOrderByEmployeeNoAsc(EmployeeStatus.ACTIVE).stream()
                .map(e -> new DevUserOption(e.getId(), e.getEmployeeNo(), e.getName(), e.getTitle(),
                        deptNames.get(e.getDepartmentId()), Set.copyOf(e.getPlatformRoles())))
                .toList();
    }

    @Transactional(readOnly = true)
    public AuthMeResponse me(CurrentUser actor, String authMode) {
        Employee employee = requireEmployee(actor.employeeId());
        return new AuthMeResponse(employee.getId(), employee.getEmployeeNo(), employee.getName(),
                employee.getTitle(), departmentName(employee.getDepartmentId()),
                Set.copyOf(employee.getPlatformRoles()), authMode);
    }

    private void guardLastRole(Employee employee, Set<PlatformRole> target, PlatformRole role, String message) {
        if (employee.getPlatformRoles().contains(role) && !target.contains(role)
                && employeeRepository.countByPlatformRoleAndStatus(role, EmployeeStatus.ACTIVE) <= 1) {
            throw new ConflictException(message);
        }
    }

    private Employee requireEmployee(Long id) {
        return employeeRepository.findById(id).orElseThrow(() -> new NotFoundException("员工不存在"));
    }

    private Department requireActiveDepartment(Long departmentId) {
        Department department = departmentRepository.findById(departmentId)
                .orElseThrow(() -> new NotFoundException("所属部门不存在"));
        if (!department.isActive()) {
            throw new BadRequestException("所属部门已停用");
        }
        return department;
    }

    private Map<Long, String> departmentNames() {
        Map<Long, String> map = new HashMap<>();
        for (Department d : departmentRepository.findAll()) {
            map.put(d.getId(), d.getName());
        }
        return map;
    }

    private String departmentName(Long departmentId) {
        if (departmentId == null) {
            return null;
        }
        return departmentRepository.findById(departmentId).map(Department::getName).orElse(null);
    }

    private static EmployeeResponse toResponse(Employee e, String departmentName) {
        return new EmployeeResponse(e.getId(), e.getEmployeeNo(), e.getName(), e.getEmail(), e.getTitle(),
                e.getDepartmentId(), departmentName, e.getStatus(), Set.copyOf(e.getPlatformRoles()), e.getCreatedAt());
    }

    private static String snapshot(Employee e) {
        TreeSet<String> roles = e.getPlatformRoles().stream().map(Enum::name)
                .collect(Collectors.toCollection(TreeSet::new));
        return "employeeNo=" + e.getEmployeeNo() + ", name=" + e.getName() + ", departmentId=" + e.getDepartmentId()
                + ", status=" + e.getStatus() + ", platformRoles=" + roles;
    }

    private static void requireOrgAdmin(CurrentUser actor) {
        if (!actor.isOrgAdmin()) {
            throw new ForbiddenException("仅组织管理员可维护员工目录");
        }
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
