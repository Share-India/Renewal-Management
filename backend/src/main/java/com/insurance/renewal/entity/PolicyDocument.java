package com.insurance.renewal.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

@Entity
@Table(name = "policy_documents")
@com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
@Data
@NoArgsConstructor
@AllArgsConstructor
public class PolicyDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String fileName;
    
    private String filePath;

    private String uploadedByTeam;
    
    private String documentType;
    
    private String originalFilename;

    private String uploadedByUsername;

    @Column(name = "uploaded_by_role")
    private String uploadedByRole;

    @Column(name = "upload_date")
    private java.time.LocalDateTime uploadDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "policy_id")
    @JsonIgnore
    private Policy policy;

    @PrePersist
    protected void onCreate() {
        if (uploadDate == null) {
            uploadDate = java.time.LocalDateTime.now();
        }
    }

    public java.time.LocalDateTime getUploadedAt() {
        return uploadDate != null ? uploadDate : java.time.LocalDateTime.now();
    }
}
