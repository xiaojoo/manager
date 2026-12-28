package com.enterprise.manager.modules.attachment.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.attachment.enums.AttachmentScope;
import com.enterprise.manager.modules.attachment.service.AttachmentService;
import com.enterprise.manager.security.CurrentUserProvider;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;

/** 附件接口：上传暂存（图片/文档）与按权限下载。 */
@RestController
@RequestMapping("/api/attachments")
public class AttachmentController {

    private final AttachmentService attachmentService;
    private final CurrentUserProvider currentUserProvider;

    public AttachmentController(AttachmentService attachmentService, CurrentUserProvider currentUserProvider) {
        this.attachmentService = attachmentService;
        this.currentUserProvider = currentUserProvider;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<AttachmentResponse> upload(@RequestParam("file") MultipartFile file,
                                                  @RequestParam("scope") AttachmentScope scope) {
        return ApiResponse.ok("附件已上传", attachmentService.upload(file, scope, currentUserProvider.require()));
    }

    @GetMapping("/{id}/content")
    public ResponseEntity<byte[]> content(@PathVariable("id") Long id) {
        AttachmentService.AttachmentContent loaded = attachmentService.loadContent(id, currentUserProvider.require());
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(loaded.attachment().getContentType());
        } catch (IllegalArgumentException ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        ContentDisposition disposition = ContentDisposition.inline()
                .filename(loaded.attachment().getOriginalName(), StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .contentType(mediaType)
                .contentLength(loaded.content().length)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=3600")
                .body(loaded.content());
    }
}