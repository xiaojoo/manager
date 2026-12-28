package com.enterprise.manager.modules.attachment.service;

import java.io.IOException;

/**
 * 文件二进制存储端口。
 *
 * <p>TODO(distributed-storage): 当前由 {@link LocalFileStorage} 将文件写入本机目录，仅用于本地开发与演示；
 * 后续接入分布式对象存储（S3 / MinIO / OSS）时新增实现并切换 {@code app.storage.type}，
 * 业务层只需保存返回的对象键，不感知底层存储实现。</p>
 */
public interface FileStorage {

    /** 保存文件并返回唯一对象键。 */
    String store(byte[] content, String extension, String contentType) throws IOException;

    /** 按对象键读取文件内容。 */
    byte[] load(String objectKey) throws IOException;

    /** 删除对象键对应的文件，供清理暂存或失败回滚使用。 */
    void delete(String objectKey) throws IOException;
}