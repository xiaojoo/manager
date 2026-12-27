package com.enterprise.manager.modules.identity.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.identity.dto.CreateDepartmentRequest;
import com.enterprise.manager.modules.identity.dto.DepartmentResponse;
import com.enterprise.manager.modules.identity.dto.UpdateDepartmentRequest;
import com.enterprise.manager.modules.identity.entity.Department;
import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.modules.identity.repository.DepartmentRepository;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** 组织目录服务：部门的新增、改名、调整上级与停用（仅组织管理员可写）。 */
@Service
public class OrgService {

    private final DepartmentRepository departmentRepository;
    private final EmployeeRepository employeeRepository;
    private final AuditRecorder auditRecorder;

    public OrgService(DepartmentRepository departmentRepository, EmployeeRepository employeeRepository,
                      AuditRecorder auditRecorder) {
        this.departmentRepository = departmentRepository;
        this.employeeRepository = employeeRepository;
        this.auditRecorder = auditRecorder;
    }

    @Transactional(readOnly = true)
    public List<DepartmentResponse> list() {
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : employeeRepository.countByDepartment()) {
            counts.put((Long) row[0], ((Number) row[1]).longValue());
        }
        return departmentRepository.findAllByOrderByCodeAsc().stream()
                .map(d -> toResponse(d, counts.getOrDefault(d.getId(), 0L)))
                .toList();
    }

    @Transactional
    public DepartmentResponse create(CreateDepartmentRequest request, CurrentUser actor) {
        requireOrgAdmin(actor);
        String code = request.code().trim().toUpperCase();
        if (departmentRepository.existsByCode(code)) {
            throw new ConflictException("部门编码已存在：" + code);
        }
        Long parentId = request.parentId();
        if (parentId != null) {
            departmentRepository.findById(parentId)
                    .orElseThrow(() -> new NotFoundException("上级部门不存在"));
        }
        Department department = departmentRepository.save(new Department(code, request.name().trim(), parentId));
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("DEPARTMENT_CREATED")
                .resource("DEPARTMENT", department.getId())
                .summary("新建部门 " + department.getCode() + " " + department.getName())
                .after(snapshot(department))
                .build());
        return toResponse(department, 0L);
    }

    @Transactional
    public DepartmentResponse update(Long id, UpdateDepartmentRequest request, CurrentUser actor) {
        requireOrgAdmin(actor);
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("部门不存在"));
        if (!department.isActive()) {
            throw new ConflictException("部门已停用，无法修改");
        }
        Long parentId = request.parentId();
        if (parentId != null) {
            if (parentId.equals(id)) {
                throw new BadRequestException("上级部门不能是当前部门自身");
            }
            ensureParentExists(parentId);
            ensureNoCycle(id, parentId);
        }
        String before = snapshot(department);
        department.setName(request.name().trim());
        department.setParentId(parentId);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("DEPARTMENT_UPDATED")
                .resource("DEPARTMENT", department.getId())
                .summary("修改部门 " + department.getCode())
                .before(before)
                .after(snapshot(department))
                .build());
        return toResponse(department, employeeRepository.countByDepartmentId(id));
    }

    @Transactional
    public DepartmentResponse deactivate(Long id, CurrentUser actor) {
        requireOrgAdmin(actor);
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("部门不存在"));
        if (!department.isActive()) {
            throw new ConflictException("部门已处于停用状态");
        }
        if (employeeRepository.countByDepartmentIdAndStatus(id, EmployeeStatus.ACTIVE) > 0) {
            throw new ConflictException("该部门下仍有在职员工，无法停用");
        }
        if (departmentRepository.countByParentIdAndActiveTrue(id) > 0) {
            throw new ConflictException("该部门下仍有启用的子部门，无法停用");
        }
        String before = snapshot(department);
        department.setActive(false);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("DEPARTMENT_DEACTIVATED")
                .resource("DEPARTMENT", department.getId())
                .summary("停用部门 " + department.getCode() + " " + department.getName())
                .before(before)
                .after(snapshot(department))
                .build());
        return toResponse(department, employeeRepository.countByDepartmentId(id));
    }

    private void ensureParentExists(Long parentId) {
        Department parent = departmentRepository.findById(parentId)
                .orElseThrow(() -> new NotFoundException("上级部门不存在"));
        if (!parent.isActive()) {
            throw new BadRequestException("上级部门已停用");
        }
    }

    private void ensureNoCycle(Long id, Long parentId) {
        Long cursor = parentId;
        int guard = 0;
        while (cursor != null && guard++ < 64) {
            if (cursor.equals(id)) {
                throw new BadRequestException("上级部门设置会形成循环层级");
            }
            cursor = departmentRepository.findById(cursor).map(Department::getParentId).orElse(null);
        }
    }

    private static void requireOrgAdmin(CurrentUser actor) {
        if (!actor.isOrgAdmin()) {
            throw new ForbiddenException("仅组织管理员可维护组织目录");
        }
    }

    private static DepartmentResponse toResponse(Department d, long employeeCount) {
        return new DepartmentResponse(d.getId(), d.getCode(), d.getName(), d.getParentId(),
                d.isActive(), employeeCount, d.getCreatedAt());
    }

    private static String snapshot(Department d) {
        return "code=" + d.getCode() + ", name=" + d.getName() + ", parentId=" + d.getParentId()
                + ", active=" + d.isActive();
    }
}
