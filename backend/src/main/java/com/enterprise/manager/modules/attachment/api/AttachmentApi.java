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

    /** 将任务大厅交付说明的附件绑定到悬赏任务上（全员可下载）。 */
    void bindToTaskHall(List<Long> attachmentIds, Long taskHallTaskId, Long actorEmployeeId);

    /** 将任务大厅评论附件绑定到评论上（全员可下载）。 */
    void bindToTaskHallComment(List<Long> attachmentIds, Long taskHallCommentId, Long actorEmployeeId);

    /** 将开发者提交的交付材料（代码包/截图/文档）绑定到需求上。 */
    void bindToRequirementDelivery(List<Long> attachmentIds, Long requirementId, Long projectId, Long actorEmployeeId);

    /** 查询需求开发者交付材料附件。 */
    List<AttachmentResponse> listForRequirementDelivery(Long requirementId);

    /** 按评论批量查询评论附件，结果按评论 ID 分组。 */
    Map<Long, List<AttachmentResponse>> listForTaskHallComments(Collection<Long> taskHallCommentIds);

    /** 查询项目资料附件。 */
    List<AttachmentResponse> listForProject(Long projectId);

    /** 查询需求新建附件（不含验收附件）。 */
    List<AttachmentResponse> listForRequirement(Long requirementId);

    /** 按验收记录批量查询验收附件，结果按验收记录 ID 分组。 */
    Map<Long, List<AttachmentResponse>> listForAcceptanceRecords(Collection<Long> acceptanceRecordIds);

    /** 查询任务大厅悬赏交付附件。 */
    List<AttachmentResponse> listForTaskHall(Long taskHallTaskId);
}