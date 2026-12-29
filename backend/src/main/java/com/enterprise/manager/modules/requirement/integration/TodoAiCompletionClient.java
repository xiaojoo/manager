package com.enterprise.manager.modules.requirement.integration;

import org.springframework.stereotype.Component;

/**
 * AI 完成度评估占位实现。
 * TODO(ai-evaluation): 接入真实 AI 评估服务后移除占位返回逻辑，改为调用模型接口并解析完成度。
 */
@Component
public class TodoAiCompletionClient implements AiCompletionClient {

    @Override
    public AiCompletionResult evaluate(AiCompletionCommand command) {
        // TODO(ai-evaluation): 调用 AI 评估接口，输入代码仓库快照与上传的截图/文档，输出完成度百分比与说明
        return AiCompletionResult.unavailable();
    }
}
