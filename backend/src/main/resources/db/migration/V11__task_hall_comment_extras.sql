-- 悬赏评论扩展：星级评分与评论附件。
ALTER TABLE task_hall_comments ADD COLUMN rating INT;

ALTER TABLE attachments ADD COLUMN task_hall_comment_id BIGINT;
ALTER TABLE attachments
    ADD CONSTRAINT fk_attachments_task_hall_comment FOREIGN KEY (task_hall_comment_id) REFERENCES task_hall_comments (id);
CREATE INDEX idx_attachments_task_hall_comment ON attachments (task_hall_comment_id);
