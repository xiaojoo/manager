package com.enterprise.manager.modules.identity.api;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;

/** 身份与员工目录对外门面：其他模块只能通过它读取员工信息，不能直接访问 identity 的仓储/实体。 */
public interface IdentityQueryApi {

    Optional<EmployeeRef> findById(Long employeeId);

    Optional<EmployeeRef> findByEmployeeNo(String employeeNo);

    Map<Long, EmployeeRef> findAllById(Collection<Long> employeeIds);

    boolean isActive(Long employeeId);

    /** 查询员工在指定外部提供方下的绑定账号（如 DISCOURSE 论坛用户名）。 */
    Optional<String> findExternalUserId(Long employeeId, String provider);

    /** 按岗位（员工 title）统计员工数量，用于岗位权限配置列表。 */
    java.util.List<JobTitleCount> countByJobTitle();
}
