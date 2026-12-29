package com.enterprise.manager.modules.attachment.repository;

import com.enterprise.manager.modules.attachment.entity.Attachment;
import com.enterprise.manager.modules.attachment.enums.AttachmentScope;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AttachmentRepository extends JpaRepository<Attachment, Long> {

    List<Attachment> findByProjectIdAndScopeOrderByCreatedAtAscIdAsc(Long projectId, AttachmentScope scope);

    List<Attachment> findByRequirementIdAndScopeOrderByCreatedAtAscIdAsc(Long requirementId, AttachmentScope scope);

    List<Attachment> findByAcceptanceRecordIdInOrderByCreatedAtAscIdAsc(Collection<Long> acceptanceRecordIds);

    List<Attachment> findByTaskHallTaskIdAndScopeOrderByCreatedAtAscIdAsc(Long taskHallTaskId, AttachmentScope scope);

    List<Attachment> findByTaskHallCommentIdInOrderByCreatedAtAscIdAsc(Collection<Long> taskHallCommentIds);
}