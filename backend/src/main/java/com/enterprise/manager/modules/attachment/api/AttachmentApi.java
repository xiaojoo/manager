package com.enterprise.manager.modules.attachment.api;

import java.util.Collection;
import java.util.List;
import java.util.Map;

/** 附件模块门面：项目、需求与验收服务通过它绑定、查询附件，不直接访问附件内部实现。 */
public interface AttachmentApi {

    /** 将新建/编辑项目时暂存的附件绑定到项目上（必须在同一事务中调用）。 */
    void bindToProject(List<Long> attachmentIds, Long projectId, Long actorEmployeeId);

    /** 将新建需求时暂存的附件绑定到需求上（必须在同一事务中调用）。 */
    void bindToRequirement(List<Long> attachmentIds, Long requirementId, Long projectId, Long actorEmployeeId);

    /** 将验收时暂存的附件绑定到本轮验收记录上（必须在同一事务中调用）。 */
    void bindToAcceptance(List<Long> attachmentIds, Long requirementId, Long acceptanceRecordId,
                          Long projectId, Long actorEmployeeId);

    /** 查询项目资料附件。 */
    List<AttachmentResponse> listForProject(Long projectId);

    /** 查询需求新建附件（不含验收附件）。 */
    List<AttachmentResponse> listForRequirement(Long requirementId);

    /** 按验收记录批量查询验收附件，结果按验收记录 ID 分组。 */
    Map<Long, List<AttachmentResponse>> listForAcceptanceRecords(Collection<Long> acceptanceRecordIds);
}