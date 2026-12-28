package com.enterprise.manager.modules.attachment.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/**
 * 本地文件存储适配器（开发/演示用）。
 *
 * <p>TODO(distributed-storage): 分布式文件存储接口待后续补充；届时实现 {@link FileStorage}，
 * 通过对象存储 SDK 上传并返回 objectKey，同时把 {@code attachments.storage_provider} 记为对应提供方。</p>
 */
@Component
public class LocalFileStorage implements FileStorage {

    private static final DateTimeFormatter DAY_FORMAT = DateTimeFormatter.BASIC_ISO_DATE;

    private final Path root;

    public LocalFileStorage(@Value("${app.storage.local-root:./data/uploads}") String localRoot) {
        this.root = Paths.get(localRoot).toAbsolutePath().normalize();
        try {
            Files.createDirectories(root);
        } catch (IOException ex) {
            throw new IllegalStateException("无法初始化本地附件存储目录：" + root, ex);
        }
    }

    @Override
    public String store(byte[] content, String extension, String contentType) throws IOException {
        String day = LocalDate.now(ZoneOffset.UTC).format(DAY_FORMAT);
        String key = day + "/" + UUID.randomUUID() + (extension.isBlank() ? "" : "." + extension);
        Path target = resolve(key);
        Files.createDirectories(target.getParent());
        Files.write(target, content);
        return key;
    }

    @Override
    public byte[] load(String objectKey) throws IOException {
        Path target = resolve(objectKey);
        if (!Files.exists(target)) {
            throw new NoSuchFileException(target.toString());
        }
        return Files.readAllBytes(target);
    }

    @Override
    public void delete(String objectKey) throws IOException {
        Files.deleteIfExists(resolve(objectKey));
    }

    private Path resolve(String objectKey) {
        Path target = root.resolve(objectKey).normalize();
        if (!target.startsWith(root)) {
            throw new IllegalArgumentException("非法的附件对象键");
        }
        return target;
    }
}