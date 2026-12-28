package com.enterprise.manager.modules.project.api;

import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.security.PlatformRole;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 项目访问门面：统一提供“资源范围 + 关系（成员身份/项目角色）”判定，
 * 其他模块不得直接读取 project 模块的仓储或实体。
 */
public interface ProjectAccessApi {

    ProjectRef requireProject(Long projectId);

    boolean isActiveMember(Long projectId, Long employeeId);

    Optional<ProjectRole> findActiveRole(Long projectId, Long employeeId);

    /** 非有效项目成员时抛出 ForbiddenException。 */
    void requireActiveMember(Long projectId, Long employeeId);

    boolean hasAnyRole(Long projectId, Long employeeId, ProjectRole... roles);

    /** 不满足任一指定项目角色时抛出 ForbiddenException。 */
    void requireAnyRole(Long projectId, Long employeeId, ProjectRole... roles);

    /** 可读判定：平台/组织管理员可查看全局；其他员工仅能读自己参与的项目。 */
    boolean canReadProject(Long projectId, Long employeeId, Collection<PlatformRole> platformRoles);

    /** 当前用户可见的项目 ID 集合。 */
    Set<Long> findVisibleProjectIds(Long employeeId, Collection<PlatformRole> platformRoles);

    List<ProjectRef> findAllProjects();

    Map<Long, ProjectRef> findProjectsByIds(Collection<Long> ids);

    /** 项目内所有有效成员的员工 ID；roles 为空表示不限角色。 */
    List<Long> findActiveMemberIds(Long projectId, ProjectRole... roles);
}
