package com.enterprise.manager;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 企业管理平台后端入口。
 *
 * <p>采用模块化单体：按领域划分 {@code modules/*}，每个模块内部遵循 MVC 分层
 * （controller → service → repository → entity），跨模块仅通过 {@code api} 包中的门面交互。</p>
 */
@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class ManagerApplication {

    public static void main(String[] args) {
        SpringApplication.run(ManagerApplication.class, args);
    }
}
