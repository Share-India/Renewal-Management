package com.insurance.renewal.entity;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Entity
@Table(name = "policy_endorsements", indexes = {
    @Index(name = "idx_endorsement_policy_id", columnList = "policy_id"),
    @Index(name = "idx_endorsement_date", columnList = "endorsement_date")
})
public class PolicyEndorsement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "policy_id", nullable = false)
    private Long policyId;

    @Column(name = "endorsement_date", nullable = false)
    private LocalDate endorsementDate;

    @Column(name = "previous_premium", precision = 15, scale = 2)
    private BigDecimal previousPremium;

    @Column(name = "new_premium", nullable = false, precision = 15, scale = 2)
    private BigDecimal newPremium;

    @Column(name = "previous_amount", precision = 15, scale = 2)
    private BigDecimal previousAmount;

    @Column(name = "new_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal newAmount;

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "created_by", nullable = false)
    private String createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }
}
