package com.insurance.renewal.entity;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Entity
@com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
@Table(name = "policies", indexes = {
    @Index(name = "idx_policy_expiry", columnList = "expiry_date"),
    @Index(name = "idx_policy_status", columnList = "status"),
    @Index(name = "idx_policy_branch", columnList = "branch"),
    @Index(name = "idx_policy_routed_at", columnList = "routed_at"),
    @Index(name = "idx_policy_customer_code", columnList = "customer_code"),
    @Index(name = "idx_policy_master_client", columnList = "master_client")
})
public class Policy {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "policy_number", nullable = false, unique = true)
    private String policyNumber;

    @Column(name = "application_number")
    private String applicationNumber;

    @Column(name = "customer_code")
    private String customerCode;

    /**
     * Hidden internal grouping key for customer_code generation (e.g. linking retail policies
     * under a parent corporate client). Never serialized or displayed in UI responses.
     */
    @com.fasterxml.jackson.annotation.JsonProperty(access = com.fasterxml.jackson.annotation.JsonProperty.Access.WRITE_ONLY)
    @Column(name = "master_client", length = 255)
    private String masterClient;

    @ManyToOne(fetch = FetchType.EAGER, cascade = { CascadeType.PERSIST, CascadeType.MERGE })
    @JoinColumn(name = "customer_id", nullable = false)
    @org.hibernate.annotations.NotFound(action = org.hibernate.annotations.NotFoundAction.IGNORE)
    private Customer customer;

    @Column(nullable = false)
    private String type;

    @Column(nullable = false)
    private BigDecimal amount;

    @Column(name = "expiry_date", nullable = false)
    private LocalDate expiryDate;

    @Column(nullable = false)
    private String status; // ACTIVE, EXPIRED, RENEWED

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "insurance_name")
    private String insuranceName;

    @Column(name = "policy_start_date")
    private LocalDate policyStartDate;

    @Column(name = "policy_end_date")
    private LocalDate policyEndDate;

    @Column(name = "product_name")
    private String productName;

    @Column(name = "due_premium")
    private BigDecimal duePremium;

    @Column(name = "rm_name")
    private String rmName;

    @Column(name = "rm_email")
    private String rmEmail;

    @Column(name = "associate_name")
    private String associateName;

    @Column(name = "associate_code")
    private String associateCode;

    @Column(name = "posp_name")
    private String pospName;

    @Column(name = "vehicle_reg_no")
    private String vehicleRegNo;

    @Column(name = "vehicle_model")
    private String vehicleModel;

    @Column(name = "mfg_year")
    private String mfgYear;

    @Column(name = "vehicle_type")
    private String vehicleType;

    @Column(name = "od_amount")
    private BigDecimal odAmount;

    @Column(name = "tp_amount")
    private BigDecimal tpAmount;

    @Column(name = "idv")
    private BigDecimal idv;

    @lombok.EqualsAndHashCode.Exclude
    @lombok.ToString.Exclude
    @OneToOne(mappedBy = "policy", cascade = CascadeType.ALL)
    @com.fasterxml.jackson.annotation.JsonProperty(access = com.fasterxml.jackson.annotation.JsonProperty.Access.READ_ONLY)
    private Reminder reminder;

    @Column(name = "is_late_renewal")
    private Boolean lateRenewal = false;

    @Column(name = "late_renewal_gap")
    private Integer lateRenewalGap;

    @Column(name = "late_renewal_reason", columnDefinition = "TEXT")
    private String lateRenewalReason;

    // Payment Details
    @Column(name = "payment_mode")
    private String paymentMode; // CHEQUE, NEFT, UPI

    @Column(name = "payment_reference")
    private String paymentReference; // Cheque No, UTR, Txn ID

    @Column(name = "payment_date")
    private LocalDate paymentDate;

    @Column(name = "payment_amount")
    private BigDecimal paymentAmount;

    @Column(name = "payment_bank")
    private String paymentBank; // Bank Name (for Cheque)

    // Servicing Details
    @Column(name = "policy_issue_date")
    private LocalDate policyIssueDate;

    @Column(name = "net_premium")
    private BigDecimal netPremium;

    @Column(name = "sum_insured")
    private BigDecimal sumInsured;

    @Column(name = "previous_policy_number")
    private String previousPolicyNumber;

    @Column(name = "last_expiry_date")
    private LocalDate lastExpiryDate; // Stores the expiry date at the time of renewal

    @Column(name = "policy_document_path")
    private String policyDocumentPath;

    @Column(name = "payment_document_path")
    private String paymentDocumentPath;

    // MIS Enrichment Fields
    @Column(name = "business_type")
    private String businessType; // Fresh, Renewal, Portability

    @Column(name = "login_status")
    private String loginStatus; // Issued, Logged, Cancelled

    @Column(name = "branch")
    private String branch;

    @Column(name = "rm_update", columnDefinition = "TEXT")
    private String rmUpdate;

    // Workflow & Routing Fields
    @Column(name = "target_team")
    private String targetTeam;
    
    @Column(name = "routed_at")
    private LocalDate routedAt;

    @Column(name = "claims_routed_at")
    private LocalDate claimsRoutedAt;

    @Column(name = "sales_routed_at")
    private LocalDate salesRoutedAt;

    @Column(name = "underwriting_routed_at")
    private LocalDate underwritingRoutedAt;

    @Column(name = "last_routed_from")
    private String lastRoutedFrom;

    @Column(name = "current_assignee")
    private String currentAssignee;

    @Column(name = "original_renewer")
    private String originalRenewer;

    @Column(name = "claims_excel_path")
    private String claimsExcelPath;

    @Column(name = "claims_pdf_path")
    private String claimsPdfPath;

    @Column(name = "underwriting_doc_path")
    private String underwritingDocPath;

    @Column(name = "underwriting_note", columnDefinition = "TEXT")
    private String underwritingNote;

    @Column(name = "claims_note", columnDefinition = "TEXT")
    private String claimsNote;

    @Column(name = "sales_note", columnDefinition = "TEXT")
    private String salesNote;
    @Column(name = "servicing_note", columnDefinition = "TEXT")
    private String servicingNote;

    @Column(name = "is_hot_sale")
    private Boolean isHotSale = false;

    @Column(name = "hot_sale_source")
    private String hotSaleSource; // "RM" or "SALES"

    @Column(name = "hot_sale_by")
    private String hotSaleBy;

    @Column(name = "case_work_decision")
    private String caseWorkDecision; // "WILL_WORK", "WILL_NOT_WORK", null

    @Column(name = "case_decision_source")
    private String caseDecisionSource; // "RM" or "SALES"

    @Column(name = "case_decision_by")
    private String caseDecisionBy;

    @Column(name = "case_decision_at")
    private java.time.LocalDateTime caseDecisionAt;

    @Column(name = "case_decision_note", columnDefinition = "TEXT")
    private String caseDecisionNote;

    @OneToMany(mappedBy = "policy", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private java.util.List<PolicyDocument> teamDocuments = new java.util.ArrayList<>();

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
        syncCustomerCode();
    }

    @PreUpdate
    protected void onUpdate() {
        syncCustomerCode();
    }

    private void syncCustomerCode() {
        // Only fall back to customer.customerCode when policy.customerCode is blank,
        // so master_client-derived policy codes are never overwritten.
        if ((this.customerCode == null || this.customerCode.trim().isEmpty())
                && customer != null && customer.getCustomerCode() != null && !customer.getCustomerCode().trim().isEmpty()) {
            this.customerCode = customer.getCustomerCode();
        }
    }
}
