-- 需求：任务层级（主子任务）、领取时勾选 AI 评估完成后自动关闭、开发者交付材料与 AI 完成度评估结果。
ALTER TABLE requirements ADD COLUMN parent_id BIGINT;
ALTER TABLE requirements
    ADD CONSTRAINT fk_requirements_parent FOREIGN KEY (parent_id) REFERENCES requirements (id);
CREATE INDEX idx_requirements_parent ON requirements (parent_id);

ALTER TABLE requirements ADD COLUMN auto_close_on_ai_complete BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE requirements ADD COLUMN ai_completion_percent INT;
ALTER TABLE requirements ADD COLUMN ai_evaluation_status VARCHAR(24);
ALTER TABLE requirements ADD COLUMN ai_evaluation_summary VARCHAR(2000);
ALTER TABLE requirements ADD COLUMN ai_evaluated_at TIMESTAMP(6) WITH TIME ZONE;
ALTER TABLE requirements ADD COLUMN ai_confirm_pending BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE requirements ADD COLUMN ai_confirmed_at TIMESTAMP(6) WITH TIME ZONE;
ALTER TABLE requirements ADD COLUMN material_note VARCHAR(2000);
ALTER TABLE requirements ADD COLUMN materials_submitted_at TIMESTAMP(6) WITH TIME ZONE;
