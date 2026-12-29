package com.enterprise.manager.modules.requirement.integration;

import java.util.List;

/**
 * AI 完成度评估接口（TODO: 后续接入真实 AI 评估服务）。
 * <p>后续实现应结合需求描述/验收标准、开发者上传的代码、截图与文档，输出完成度与评估说明。</p>
 */
public interface AiCompletionClient {

    // TODO(ai-evaluation): 接入 AI 评估服务，根据代码仓库快照与交付材料判定完成度
    AiCompletionResult evaluate(AiCompletionCommand command);

    record AiCompletionCommand(
            Long requirementId,
            Long projectId,
            String title,
            String description,
            String acceptanceCriteria,
            String materialNote,
            List<String> materialNames,
            CodeRepositoryClient.CodeRepositorySnapshot codeSnapshot) {
    }

    record AiCompletionResult(Status status, int completionPercent, String summary) {

        public enum Status {
            COMPLETED,
            UNAVAILABLE,
            FAILED
        }

        public static AiCompletionResult unavailable() {
            return new AiCompletionResult(Status.UNAVAILABLE, 0, "AI 评估服务尚未接入");
        }
    }
}
