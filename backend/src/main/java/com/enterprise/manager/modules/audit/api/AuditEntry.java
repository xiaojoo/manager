package com.enterprise.manager.modules.audit.api;

import com.enterprise.manager.security.CurrentUser;

/** 审计条目：谁（actor）在什么时间对哪个资源做了什么、前后值是什么、理由是什么。 */
public record AuditEntry(
        Long actorId,
        String actorName,
        String action,
        String resourceType,
        Long resourceId,
        Long projectId,
        String summary,
        String beforeData,
        String afterData,
        String reason) {

    public static Builder builder() {
        return new Builder();
    }

    public static final class Builder {
        private Long actorId;
        private String actorName;
        private String action;
        private String resourceType;
        private Long resourceId;
        private Long projectId;
        private String summary;
        private String beforeData;
        private String afterData;
        private String reason;

        public Builder actor(CurrentUser actor) {
            this.actorId = actor.employeeId();
            this.actorName = actor.name();
            return this;
        }

        public Builder actor(Long actorId, String actorName) {
            this.actorId = actorId;
            this.actorName = actorName;
            return this;
        }

        public Builder action(String action) {
            this.action = action;
            return this;
        }

        public Builder resource(String resourceType, Long resourceId) {
            this.resourceType = resourceType;
            this.resourceId = resourceId;
            return this;
        }

        public Builder projectId(Long projectId) {
            this.projectId = projectId;
            return this;
        }

        public Builder summary(String summary) {
            this.summary = summary;
            return this;
        }

        public Builder before(String beforeData) {
            this.beforeData = beforeData;
            return this;
        }

        public Builder after(String afterData) {
            this.afterData = afterData;
            return this;
        }

        public Builder reason(String reason) {
            this.reason = reason;
            return this;
        }

        public AuditEntry build() {
            return new AuditEntry(actorId, actorName, action, resourceType, resourceId, projectId,
                    summary, beforeData, afterData, reason);
        }
    }
}
