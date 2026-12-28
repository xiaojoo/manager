-- =====================================================================
-- 项目资料附件：复用 attachments 表，scope=PROJECT；补充 project_id 外键与查询索引。
-- =====================================================================
ALTER TABLE attachments
    ADD CONSTRAINT fk_attachments_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE;
CREATE INDEX idx_attachments_project ON attachments (project_id, scope);