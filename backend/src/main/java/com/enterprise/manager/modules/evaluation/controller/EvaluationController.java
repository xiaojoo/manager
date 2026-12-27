package com.enterprise.manager.modules.evaluation.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.evaluation.dto.AcceptanceDecisionRequest;
import com.enterprise.manager.modules.evaluation.dto.EvaluationBundleResponse;
import com.enterprise.manager.modules.evaluation.dto.FeedbackRequest;
import com.enterprise.manager.modules.evaluation.dto.SaveChecklistRequest;
import com.enterprise.manager.modules.evaluation.dto.SaveEvaluationRequest;
import com.enterprise.manager.modules.evaluation.service.EvaluationService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 评估与验收接口：挂载在需求子资源下（/api/requirements/{requirementId}/...），
 * 仅做参数接收与响应包装，权限与业务规则全部在 {@link EvaluationService} 和需求模块门面中校验。
 */
@RestController
@RequestMapping("/api/requirements/{requirementId}")
public class EvaluationController {

    private final EvaluationService evaluationService;
    private final CurrentUserProvider currentUserProvider;

    public EvaluationController(EvaluationService evaluationService, CurrentUserProvider currentUserProvider) {
        this.evaluationService = evaluationService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping("/evaluation")
    public ApiResponse<EvaluationBundleResponse> bundle(@PathVariable("requirementId") Long requirementId) {
        return ApiResponse.ok(evaluationService.getBundle(requirementId, currentUserProvider.require()));
    }

    @PutMapping("/evaluation")
    public ApiResponse<EvaluationBundleResponse> saveEvaluation(@PathVariable("requirementId") Long requirementId,
                                                                @Valid @RequestBody SaveEvaluationRequest request) {
        return ApiResponse.ok("实施前评估已保存",
                evaluationService.saveEvaluation(requirementId, request, currentUserProvider.require()));
    }

    @PutMapping("/checklist")
    public ApiResponse<EvaluationBundleResponse> saveChecklist(@PathVariable("requirementId") Long requirementId,
                                                               @Valid @RequestBody SaveChecklistRequest request) {
        return ApiResponse.ok("验收清单已更新",
                evaluationService.saveChecklist(requirementId, request, currentUserProvider.require()));
    }

    @PostMapping("/acceptance")
    public ApiResponse<EvaluationBundleResponse> decideAcceptance(@PathVariable("requirementId") Long requirementId,
                                                                  @Valid @RequestBody AcceptanceDecisionRequest request) {
        return ApiResponse.ok("验收结论已记录",
                evaluationService.decideAcceptance(requirementId, request, currentUserProvider.require()));
    }

    @PostMapping("/feedback")
    public ApiResponse<EvaluationBundleResponse> submitFeedback(@PathVariable("requirementId") Long requirementId,
                                                                @Valid @RequestBody FeedbackRequest request) {
        return ApiResponse.ok("反馈已提交（仅用于需求质量改进）",
                evaluationService.submitFeedback(requirementId, request, currentUserProvider.require()));
    }
}
