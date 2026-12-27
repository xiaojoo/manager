package com.enterprise.manager.modules.requirement.api;

import java.util.Optional;
import java.util.Set;

/** 需求只读门面：供项目、评估、报表等模块读取需求事实。 */
public interface RequirementQueryApi {

    Optional<RequirementRef> findRequirement(Long requirementId);

    RequirementRef requireRequirement(Long requirementId);

    /** 成员是否仍负责未完成需求（待处理/进行中/待验收/挂起/返工），用于移除项目成员前的校验。 */
    boolean hasOpenRequirementsForAssignee(Long projectId, Long employeeId);

    /** 按项目集合聚合需求统计（项目集合由调用方完成可见性校验）。 */
    RequirementStats collectStats(Set<Long> projectIds, int days);

    long countByProject(Long projectId);
}
