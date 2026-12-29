package com.enterprise.manager.modules.attachment.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.common.exception.PlatformException;
import com.enterprise.manager.modules.attachment.api.AttachmentApi;
import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.attachment.entity.Attachment;
import com.enterprise.manager.modules.attachment.enums.AttachmentScope;
import com.enterprise.manager.modules.attachment.repository.AttachmentRepository;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.NoSuchFileException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 附件服务：负责上传校验、暂存、绑定到项目/需求/验收记录、权限校验与下载读取。
 */
@Service
public class AttachmentService implements AttachmentApi {

    public static final long MAX_FILE_SIZE_BYTES = 20L * 1024 * 1024;
    public static final int MAX_ATTACHMENTS_PER_BIND = 10;

    /** TODO(distributed-storage): 切换为分布式对象存储适配器后更新为对应 provider 标识。 */
    private static final String STORAGE_PROVIDER = "LOCAL";

    private static final Map<String, String> ALLOWED_TYPES = Map.ofEntries(
            Map.entry("png", "image/png"),
            Map.entry("jpg", "image/jpeg"),
            Map.entry("jpeg", "image/jpeg"),
            Map.entry("gif", "image/gif"),
            Map.entry("webp", "image/webp"),
            Map.entry("bmp", "image/bmp"),
            Map.entry("pdf", "application/pdf"),
            Map.entry("doc", "application/msword"),
            Map.entry("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            Map.entry("xls", "application/vnd.ms-excel"),
            Map.entry("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry("ppt", "application/vnd.ms-powerpoint"),
            Map.entry("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
            Map.entry("txt", "text/plain"),
            Map.entry("md", "text/markdown"),
            Map.entry("csv", "text/csv"),
            Map.entry("rtf", "application/rtf")
    );

    private final AttachmentRepository attachmentRepository;
    private final FileStorage fileStorage;
    private final ProjectAccessApi projectAccessApi;

    public AttachmentService(AttachmentRepository attachmentRepository,
                             FileStorage fileStorage,
                             ProjectAccessApi projectAccessApi) {
        this.attachmentRepository = attachmentRepository;
        this.fileStorage = fileStorage;
        this.projectAccessApi = projectAccessApi;
    }

    @Transactional
    public AttachmentResponse upload(MultipartFile file, AttachmentScope scope, CurrentUser actor) {
        if (scope == null) {
            throw new BadRequestException("请指定附件用途");
        }
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("上传文件不能为空");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new BadRequestException("单个附件不能超过 20MB");
        }
        String originalName = sanitizeName(file.getOriginalFilename());
        String extension = extensionOf(originalName);
        String contentType = ALLOWED_TYPES.get(extension);
        if (contentType == null) {
            throw new BadRequestException("仅支持图片（PNG/JPG/GIF/WEBP/BMP）和文档（PDF/Word/Excel/PPT/TXT/MD/CSV/RTF）");
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException ex) {
            throw storageError("读取上传文件失败，请重试", ex);
        }
        String objectKey;
        try {
            objectKey = fileStorage.store(content, extension, contentType);
        } catch (IOException ex) {
            throw storageError("文件存储失败，请稍后重试", ex);
        }
        Attachment attachment = attachmentRepository.save(new Attachment(scope, actor.employeeId(), originalName,
                STORAGE_PROVIDER, objectKey, contentType, content.length));
        return toResponse(attachment);
    }

    @Override
    @Transactional
    public void bindToProject(List<Long> attachmentIds, Long projectId, Long actorEmployeeId) {
        bind(attachmentIds, AttachmentScope.PROJECT, null, null, projectId, null, null, actorEmployeeId);
    }

    @Override
    @Transactional
    public void bindToRequirement(List<Long> attachmentIds, Long requirementId, Long projectId, Long actorEmployeeId) {
        bind(attachmentIds, AttachmentScope.REQUIREMENT, requirementId, null, projectId, null, null, actorEmployeeId);
    }

    @Override
    @Transactional
    public void bindToAcceptance(List<Long> attachmentIds, Long requirementId, Long acceptanceRecordId,
                                 Long projectId, Long actorEmployeeId) {
        bind(attachmentIds, AttachmentScope.ACCEPTANCE, requirementId, acceptanceRecordId, projectId, null, null,
                actorEmployeeId);
    }

    @Override
    @Transactional
    public void bindToTaskHall(List<Long> attachmentIds, Long taskHallTaskId, Long actorEmployeeId) {
        bind(attachmentIds, AttachmentScope.TASK_HALL, null, null, null, taskHallTaskId, null, actorEmployeeId);
    }

    @Override
    @Transactional
    public void bindToTaskHallComment(List<Long> attachmentIds, Long taskHallCommentId, Long actorEmployeeId) {
        bind(attachmentIds, AttachmentScope.TASK_HALL_COMMENT, null, null, null, null, taskHallCommentId,
                actorEmployeeId);
    }

    @Override
    @Transactional
    public void bindToRequirementDelivery(List<Long> attachmentIds, Long requirementId, Long projectId,
                                          Long actorEmployeeId) {
        bind(attachmentIds, AttachmentScope.REQUIREMENT_DELIVERY, requirementId, null, projectId, null, null,
                actorEmployeeId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AttachmentResponse> listForRequirementDelivery(Long requirementId) {
        return attachmentRepository.findByRequirementIdAndScopeOrderByCreatedAtAscIdAsc(requirementId,
                        AttachmentScope.REQUIREMENT_DELIVERY)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<AttachmentResponse>> listForTaskHallComments(Collection<Long> taskHallCommentIds) {
        if (taskHallCommentIds == null || taskHallCommentIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<AttachmentResponse>> grouped = new HashMap<>();
        for (Attachment attachment : attachmentRepository
                .findByTaskHallCommentIdInOrderByCreatedAtAscIdAsc(taskHallCommentIds)) {
            grouped.computeIfAbsent(attachment.getTaskHallCommentId(), key -> new ArrayList<>())
                    .add(toResponse(attachment));
        }
        return grouped;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AttachmentResponse> listForProject(Long projectId) {
        return attachmentRepository.findByProjectIdAndScopeOrderByCreatedAtAscIdAsc(projectId, AttachmentScope.PROJECT)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AttachmentResponse> listForRequirement(Long requirementId) {
        return attachmentRepository.findByRequirementIdAndScopeOrderByCreatedAtAscIdAsc(requirementId,
                        AttachmentScope.REQUIREMENT)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<AttachmentResponse>> listForAcceptanceRecords(Collection<Long> acceptanceRecordIds) {
        if (acceptanceRecordIds == null || acceptanceRecordIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<AttachmentResponse>> grouped = new HashMap<>();
        for (Attachment attachment : attachmentRepository
                .findByAcceptanceRecordIdInOrderByCreatedAtAscIdAsc(acceptanceRecordIds)) {
            grouped.computeIfAbsent(attachment.getAcceptanceRecordId(), key -> new ArrayList<>())
                    .add(toResponse(attachment));
        }
        return grouped;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AttachmentResponse> listForTaskHall(Long taskHallTaskId) {
        return attachmentRepository.findByTaskHallTaskIdAndScopeOrderByCreatedAtAscIdAsc(taskHallTaskId,
                        AttachmentScope.TASK_HALL)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public AttachmentContent loadContent(Long attachmentId, CurrentUser actor) {
        Attachment attachment = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new NotFoundException("附件不存在"));
        boolean readable;
        if (attachment.getTaskHallTaskId() != null || attachment.getTaskHallCommentId() != null) {
            // 任务大厅的交付附件与评论附件对全体登录员工可见，均可预览与下载
            readable = true;
        } else if (attachment.getProjectId() == null) {
            readable = actor.employeeId().equals(attachment.getUploaderId());
        } else {
            readable = projectAccessApi.canReadProject(attachment.getProjectId(), actor.employeeId(),
                    actor.platformRoles());
        }
        if (!readable) {
            throw new ForbiddenException("无权访问该附件");
        }
        try {
            byte[] content = fileStorage.load(attachment.getObjectKey());
            return new AttachmentContent(attachment, content);
        } catch (NoSuchFileException ex) {
            throw new NotFoundException("附件文件不存在或已被清理");
        } catch (IOException ex) {
            throw storageError("读取附件失败，请稍后重试", ex);
        }
    }

    public record AttachmentContent(Attachment attachment, byte[] content) {
    }

    private void bind(List<Long> attachmentIds, AttachmentScope scope, Long requirementId, Long acceptanceRecordId,
                      Long projectId, Long taskHallTaskId, Long taskHallCommentId, Long actorEmployeeId) {
        if (attachmentIds == null || attachmentIds.isEmpty()) {
            return;
        }
        List<Long> uniqueIds = new ArrayList<>(new LinkedHashSet<>(attachmentIds));
        if (uniqueIds.size() > MAX_ATTACHMENTS_PER_BIND) {
            throw new BadRequestException("单次最多上传 " + MAX_ATTACHMENTS_PER_BIND + " 个附件");
        }
        List<Attachment> attachments = attachmentRepository.findAllById(uniqueIds);
        Map<Long, Attachment> byId = new LinkedHashMap<>();
        for (Attachment attachment : attachments) {
            byId.put(attachment.getId(), attachment);
        }
        if (byId.size() != uniqueIds.size()) {
            throw new BadRequestException("存在无效的附件，请重新上传");
        }
        List<Attachment> toSave = new ArrayList<>(uniqueIds.size());
        for (Long id : uniqueIds) {
            Attachment attachment = byId.get(id);
            if (attachment.getScope() != scope) {
                throw new BadRequestException("附件用途不匹配，请重新上传");
            }
            if (attachment.getRequirementId() != null || attachment.getAcceptanceRecordId() != null
                    || attachment.getProjectId() != null || attachment.getTaskHallTaskId() != null
                    || attachment.getTaskHallCommentId() != null) {
                throw new ConflictException("附件已被使用，请重新上传");
            }
            if (!attachment.getUploaderId().equals(actorEmployeeId)) {
                throw new ForbiddenException("只能关联本人上传的附件");
            }
            if (scope == AttachmentScope.PROJECT) {
                attachment.bindToProject(projectId);
            } else if (scope == AttachmentScope.REQUIREMENT) {
                attachment.bindToRequirement(requirementId, projectId);
            } else if (scope == AttachmentScope.ACCEPTANCE) {
                attachment.bindToAcceptance(requirementId, acceptanceRecordId, projectId);
            } else if (scope == AttachmentScope.REQUIREMENT_DELIVERY) {
                attachment.bindToRequirement(requirementId, projectId);
            } else if (scope == AttachmentScope.TASK_HALL_COMMENT) {
                attachment.bindToTaskHallComment(taskHallCommentId);
            } else {
                attachment.bindToTaskHall(taskHallTaskId);
            }
            toSave.add(attachment);
        }
        attachmentRepository.saveAll(toSave);
    }

    private AttachmentResponse toResponse(Attachment attachment) {
        String kind = attachment.getContentType().startsWith("image/") ? "IMAGE" : "DOCUMENT";
        return new AttachmentResponse(attachment.getId(), attachment.getOriginalName(), attachment.getContentType(),
                attachment.getSizeBytes(), kind, attachment.getScope(), attachment.getRequirementId(),
                attachment.getAcceptanceRecordId(), attachment.getUploaderId(), attachment.getCreatedAt());
    }

    private static String sanitizeName(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            throw new BadRequestException("附件文件名不能为空");
        }
        String normalized = rawName.replace('\\', '/');
        int slash = normalized.lastIndexOf('/');
        String name = slash >= 0 ? normalized.substring(slash + 1) : normalized;
        name = name.replaceAll("\\p{Cntrl}", "").trim();
        if (name.isBlank()) {
            throw new BadRequestException("附件文件名不能为空");
        }
        if (name.length() > 200) {
            String extension = extensionOf(name);
            int keep = 200 - (extension.isBlank() ? 0 : extension.length() + 1);
            name = name.substring(0, Math.max(keep, 1)) + (extension.isBlank() ? "" : "." + extension);
        }
        return name;
    }

    private static String extensionOf(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) {
            return "";
        }
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private static PlatformException storageError(String message, IOException cause) {
        return new PlatformException(HttpStatus.INTERNAL_SERVER_ERROR, "STORAGE_ERROR", message + "：" + cause.getMessage());
    }
}