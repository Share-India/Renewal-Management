package com.insurance.renewal.entity;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Entity
@Table(name = "automated_email_logs", indexes = {
    @Index(name = "idx_auto_email_dedup", columnList = "policy_id, stage_code, cycle_key, recipient_email"),
    @Index(name = "idx_auto_email_sent_at", columnList = "sent_at")
})
public class AutomatedEmailLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "policy_id", nullable = false)
    private Long policyId;

    @Column(name = "policy_number")
    private String policyNumber;

    @Column(name = "stage_code", nullable = false, length = 80)
    private String stageCode;

    @Column(name = "cycle_key", nullable = false, length = 64)
    private String cycleKey;

    @Column(name = "recipient_email", nullable = false)
    private String recipientEmail;

    @Column(name = "recipient_role", length = 80)
    private String recipientRole;

    @Column(name = "subject", length = 300)
    private String subject;

    @Column(name = "status", nullable = false, length = 30)
    private String status; // SENT, FAILED, SKIPPED

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "sent_at", nullable = false)
    private LocalDateTime sentAt;
}
