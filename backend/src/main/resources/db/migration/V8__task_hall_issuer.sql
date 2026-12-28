-- 任务大厅发榜人：记录发布者，便于展示“我发布的”并禁止接自己的悬赏。
ALTER TABLE task_hall_tasks ADD COLUMN issuer_id BIGINT;
ALTER TABLE task_hall_tasks
    ADD CONSTRAINT fk_task_hall_tasks_issuer FOREIGN KEY (issuer_id) REFERENCES employees (id);
CREATE INDEX idx_task_hall_tasks_issuer ON task_hall_tasks (issuer_id);