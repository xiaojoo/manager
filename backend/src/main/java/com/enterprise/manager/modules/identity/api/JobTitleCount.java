package com.enterprise.manager.modules.identity.api;

/** 岗位（员工 title）及对应员工数量统计。 */
public record JobTitleCount(String title, long count) {
}
