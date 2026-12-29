package com.enterprise.manager.modules.requirement.dto;

/** 领取需求时的可选设置。 */
public record RequirementClaimRequest(boolean autoCloseOnAiComplete) {
}
