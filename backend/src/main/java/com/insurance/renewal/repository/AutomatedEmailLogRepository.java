package com.insurance.renewal.repository;

import com.insurance.renewal.entity.AutomatedEmailLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AutomatedEmailLogRepository extends JpaRepository<AutomatedEmailLog, Long> {

    boolean existsByPolicyIdAndStageCodeAndCycleKeyAndRecipientEmailIgnoreCaseAndStatus(
            Long policyId,
            String stageCode,
            String cycleKey,
            String recipientEmail,
            String status
    );

    List<AutomatedEmailLog> findTop200ByOrderBySentAtDesc();
}
