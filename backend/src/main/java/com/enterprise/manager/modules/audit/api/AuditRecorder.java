package com.enterprise.manager.modules.audit.api;

/** 审计记录门面：其他模块通过该接口写入审计日志，不直接访问审计模块的内部实现。 */
public interface AuditRecorder {

    void record(AuditEntry entry);
}
