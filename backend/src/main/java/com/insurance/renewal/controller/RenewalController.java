package com.insurance.renewal.controller;

import com.insurance.renewal.entity.Policy;
import com.insurance.renewal.entity.Reminder;
import com.insurance.renewal.entity.AuditLog;
import com.insurance.renewal.service.RenewalService;
import com.insurance.renewal.service.EmailService;
import com.insurance.renewal.repository.PolicyRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/renewals")
@CrossOrigin(origins = { "http://localhost:4200", "http://localhost", "https://renewal.shareindiainsurance.com" }) // Allow Angular frontend and production domain
public class RenewalController {

    @Autowired
    private RenewalService renewalService;

    @Autowired
    private EmailService emailService;

    @Autowired
    private PolicyRepository policyRepository;

    @Autowired
    private com.insurance.renewal.service.FileStorageService fileStorageService;

    @GetMapping("/timeline/{days}")
    public List<Policy> getTimelinePolicies(
            @PathVariable("days") int days,
            @RequestParam(value = "branch", required = false) String branch,
            @RequestParam(value = "sourceTeam", required = false) String sourceTeam) {
        System.out.println("API Request: /timeline/" + days);
        List<Policy> policies = renewalService.getPoliciesForTimeline(days, branch, sourceTeam);

        // PROJECT DATES FOR VISUAL CONSISTENCY (As per User "Consider dates according to you")
        // Only run for normal expiry timeline, not for team routing / returns
        if (sourceTeam == null || sourceTeam.trim().isEmpty() || "null".equals(sourceTeam)) {
            LocalDate targetDate = LocalDate.now().plusDays(days);
            int targetYear = targetDate.getYear();

            policies.forEach(p -> {
                if (p.getExpiryDate() != null && p.getExpiryDate().getYear() != targetYear) {
                    // Shift year to match Target
                    p.setExpiryDate(p.getExpiryDate().withYear(targetYear));
                    // Adjust Start/End dates roughly (assuming 1 year term)
                    p.setPolicyEndDate(p.getExpiryDate());
                    p.setPolicyStartDate(p.getExpiryDate().minusYears(1).plusDays(1));

                    // Fix Status visual (Don't show EXPIRED for future target)
                    if (days >= 0) {
                        p.setStatus("ACTIVE");
                    }
                }
            });
        }

        System.out.println("Found " + policies.size() + " policies for " + days + " days bucket.");
        policies.forEach(
                p -> System.out.println(" - Policy: " + p.getPolicyNumber() + " | Expiry: " + p.getExpiryDate()));
        return policies;
    }

    @GetMapping("/follow-ups/{days}")
    public ResponseEntity<List<Policy>> getFollowUpsByTimeline(
            @PathVariable("days") int days,
            @RequestParam(value = "branch", required = false) String branch,
            @RequestParam(value = "sourceTeam", required = false) String sourceTeam) {
        return ResponseEntity.ok(renewalService.getFollowUpsForTimeline(days, branch, sourceTeam));
    }

    @GetMapping("/admin/stats")
    public ResponseEntity<Map<String, Object>> getAdminStats(@RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getAdminStats(branch));
    }

    @GetMapping("/timeline-counts")
    public ResponseEntity<Map<Integer, Long>> getTimelineCounts(
            @RequestParam(value = "branch", required = false) String branch,
            @RequestParam(value = "sourceTeam", required = false) String sourceTeam) {
        return ResponseEntity.ok(renewalService.getTimelineCounts(branch, sourceTeam));
    }

    @GetMapping("/todays-work")
    public ResponseEntity<List<Policy>> getTodaysWork(
            @RequestParam(value = "branch", required = false) String branch,
            @RequestParam(value = "sourceTeam", required = false) String sourceTeam) {
        return ResponseEntity.ok(renewalService.getTodaysWork(branch, sourceTeam));
    }

    @GetMapping("/monthly-activity-report")
    public ResponseEntity<List<com.insurance.renewal.dto.MonthlyActivityDTO>> getMonthlyActivityReport(
            @RequestParam("year") int year,
            @RequestParam("month") int month,
            @RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getMonthlyActivityReport(year, month, branch));
    }

    @GetMapping("/todays-report")
    public ResponseEntity<Map<String, List<Policy>>> getTodaysReport(
            @RequestParam(value = "branch", required = false) String branch,
            @RequestParam(value = "sourceTeam", required = false) String sourceTeam) {
        return ResponseEntity.ok(renewalService.getTodaysReport(branch, sourceTeam));
    }

    @GetMapping("/high-value-deals")
    public ResponseEntity<List<Policy>> getHighValueDeals(@RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getHighValueDeals(branch));
    }

    @Autowired
    private com.insurance.renewal.service.ExcelUploadService excelUploadService;

    private boolean canPerformPolicyActions(org.springframework.security.core.Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return false;
        }
        String name = auth.getName();
        if (name == null || "anonymousUser".equalsIgnoreCase(name)) {
            return false;
        }
        return auth.getAuthorities().stream()
                .map(a -> a.getAuthority() != null ? a.getAuthority().toUpperCase().replace("ROLE_", "").trim() : "")
                .anyMatch(r -> r.equals("ADMIN")
                        || r.equals("RENEWER")
                        || r.equals("RENEWER_MANAGER")
                        || r.equals("SERVICING")
                        || r.equals("POLICY_SERVICING")
                        || r.equals("POLICY_ISSUANCE")
                        || r.equals("MIS"));
    }

    @PostMapping("/policies")
    public ResponseEntity<?> createPolicy(@RequestBody Policy policy) {
        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (!canPerformPolicyActions(auth)) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Access denied. Only Admin, Renewer, Policy Servicing, and MIS can add policies."));
        }
        String agentName = auth.getName();
        if (agentName == null || agentName.equals("anonymousUser")) {
            agentName = "System Admin";
        }

        return ResponseEntity.ok(renewalService.createPolicy(policy, agentName));
    }

    @GetMapping("/search-customer")
    public ResponseEntity<List<Map<String, Object>>> searchCustomerForRenewal(
            @RequestParam(value = "query", required = false) String query) {
        return ResponseEntity.ok(renewalService.searchCustomerForRenewal(query));
    }

    @GetMapping("/policies/download-format")
    public ResponseEntity<org.springframework.core.io.Resource> downloadFormat() {
        try {
            org.springframework.core.io.ClassPathResource resource = new org.springframework.core.io.ClassPathResource("Format.xlsx");
            return ResponseEntity.ok()
                    .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=Format.xlsx")
                    .contentType(org.springframework.http.MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(resource);
        } catch (Exception e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @Autowired
    private com.insurance.renewal.repository.UserRepository userRepository;

    @Autowired
    private com.insurance.renewal.repository.AuditLogRepository auditLogRepository;

    @PostMapping(value = "/policies/upload-assign", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadAndAssignPolicies(
            @org.springframework.web.bind.annotation.RequestParam("file") org.springframework.web.multipart.MultipartFile file,
            @org.springframework.web.bind.annotation.RequestParam("renewerUsername") String renewerUsername,
            @org.springframework.web.bind.annotation.RequestParam("branch") String branch) {
        try {
            excelUploadService.processAndAssignExcel(file, renewerUsername, branch);
            
            // Update Renewer's assigned branches to include this new branch
            userRepository.findByUsername(renewerUsername).ifPresent(user -> {
                String currentBranches = user.getAssignedBranch();
                if (currentBranches == null || currentBranches.trim().isEmpty() || currentBranches.equals("null")) {
                    user.setAssignedBranch(branch);
                    userRepository.save(user);
                } else {
                    java.util.List<String> branches = new java.util.ArrayList<>(java.util.Arrays.asList(currentBranches.split(",")));
                    boolean exists = branches.stream().anyMatch(b -> b.trim().equalsIgnoreCase(branch.trim()));
                    if (!exists) {
                        user.setAssignedBranch(currentBranches + "," + branch);
                        userRepository.save(user);
                    }
                }
            });
            
            return ResponseEntity.ok(java.util.Collections.singletonMap("message", "Policies uploaded and assigned successfully."));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.badRequest().body(java.util.Collections.singletonMap("error", "Error uploading file: " + e.getMessage()));
        }
    }

    @PostMapping("/{policyId}/log-call")
    public ResponseEntity<Reminder> logCall(
            @PathVariable("policyId") Long policyId,
            @RequestBody Map<String, Object> payload) {

        String notes = (String) payload.get("notes");
        String outcome = (String) payload.get("outcome");
        String dateStr = (String) payload.get("nextFollowUp");
        java.time.LocalDateTime nextFollowUp = dateStr != null ? java.time.LocalDateTime.parse(dateStr) : null;

        String contactTo = (String) payload.get("contactTo");
        String contactName = (String) payload.get("contactName");
        String contactNumber = (String) payload.get("contactNumber");

        // Get current user
        String agentName = (String) payload.get("agentName");
        if (agentName == null || agentName.isEmpty()) {
            agentName = org.springframework.security.core.context.SecurityContextHolder.getContext()
                    .getAuthentication().getName();
        }

        if (agentName == null || agentName.equals("anonymousUser")) {
            agentName = "System Admin"; // Fallback if no user is logged in
        }

        return ResponseEntity.ok(renewalService.logCall(policyId, notes, outcome, nextFollowUp, agentName, contactTo, contactName, contactNumber));
    }

    @PostMapping("/{policyId}/send-email")
    public ResponseEntity<Map<String, String>> sendCustomerEmail(@PathVariable("policyId") Long policyId) {
        String agentName = org.springframework.security.core.context.SecurityContextHolder.getContext()
                .getAuthentication().getName();

        if (agentName == null || agentName.equals("anonymousUser")) {
            agentName = "System Admin";
        }

        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found with ID: " + policyId));

        emailService.sendCustomerRenewalEmail(policy, agentName);
        
        com.insurance.renewal.entity.AuditLog log = new com.insurance.renewal.entity.AuditLog();
        log.setPolicyId(policy.getId());
        log.setFieldName("Action");
        log.setOldValue("");
        log.setNewValue("Customer Mailed");
        log.setUpdatedBy(agentName);
        log.setUpdatedAt(java.time.LocalDateTime.now());
        auditLogRepository.save(log);

        return ResponseEntity.ok(Map.of("message", "Email sent successfully"));
    }

    @PostMapping("/{policyId}/email-rm")
    public ResponseEntity<Map<String, String>> sendRmEmail(@PathVariable("policyId") Long policyId) {
        String agentName = org.springframework.security.core.context.SecurityContextHolder.getContext()
                .getAuthentication().getName();

        if (agentName == null || agentName.equals("anonymousUser")) {
            agentName = "System Admin";
        }

        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found with ID: " + policyId));

        emailService.sendRmEmail(policy, agentName);
        
        com.insurance.renewal.entity.AuditLog log = new com.insurance.renewal.entity.AuditLog();
        log.setPolicyId(policy.getId());
        log.setFieldName("Action");
        log.setOldValue("");
        log.setNewValue("RM Mailed");
        log.setUpdatedBy(agentName);
        log.setUpdatedAt(java.time.LocalDateTime.now());
        auditLogRepository.save(log);

        return ResponseEntity.ok(Map.of("message", "RM Email sent successfully"));
    }

    @PostMapping("/{policyId}/rm-update")
    public ResponseEntity<Policy> saveRmUpdate(@PathVariable("policyId") Long policyId,
            @RequestBody Map<String, String> payload,
            org.springframework.security.core.Authentication authentication) {
        String updateText = payload.get("rmUpdate");
        String agentName = authentication != null ? authentication.getName() : "System Admin";
        if (agentName.equals("anonymousUser")) agentName = "System Admin";
        
        Policy updated = renewalService.saveRmUpdate(policyId, updateText, agentName);
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/admin/call-records")
    public ResponseEntity<List<Reminder>> getAllCallRecords(@RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getAllCallRecords(branch));
    }

    @GetMapping("/admin/renewer-stats")
    public ResponseEntity<List<Map<String, Object>>> getRenewerStats(
            @RequestParam(required = false) String date,
            @RequestParam(required = false) String agentName) {
        return ResponseEntity.ok(renewalService.getRenewerStats(date, agentName));
    }

    @GetMapping("/admin/records")
    public ResponseEntity<Map<String, List<Policy>>> getRecordsForDate(
            @RequestParam("date") String date, 
            @RequestParam(value = "branch", required = false) String branch) {
        System.out.println("API Request: /admin/records?date=" + date + "&branch=" + branch);
        LocalDate selectedDate = LocalDate.parse(date);
        return ResponseEntity.ok(renewalService.getRecordsForDate(selectedDate, branch));
    }

    @GetMapping("/admin/records/next-60-days")
    public ResponseEntity<Map<String, List<Policy>>> getRecordsForNext60Days(
            @RequestParam(value = "branch", required = false) String branch) {
        System.out.println("API Request: /admin/records/next-60-days?branch=" + branch);
        return ResponseEntity.ok(renewalService.getRecordsForNext60Days(branch));
    }

    @GetMapping("/search")
    public ResponseEntity<List<Policy>> searchPolicies(
            @RequestParam("query") String query,
            @RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.searchPolicies(query, branch));
    }

    @GetMapping("/by-posp")
    public ResponseEntity<List<Policy>> getPoliciesByPosp(
            @RequestParam("posp") String posp,
            @RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getPoliciesByPosp(posp, branch));
    }

    @GetMapping("/posp-names")
    public ResponseEntity<List<String>> getPospNames(
            @RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getDistinctPospNamesForCurrentUser(branch));
    }

    @GetMapping("/late-renewals")
    public ResponseEntity<List<Policy>> getLateRenewals() {
        return ResponseEntity.ok(renewalService.getLateRenewals());
    }

    @PostMapping(value = "/renew/{id}", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Policy> renewPolicy(
            @PathVariable("id") Long id,
            @RequestPart("data") String payloadJson,
            @RequestPart(value = "file", required = false) org.springframework.web.multipart.MultipartFile file) {

        try {
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            @SuppressWarnings("unchecked")
            Map<String, Object> payload = mapper.readValue(payloadJson, Map.class);

            // File Saving Logic
            String paymentDocumentPath = null;
            if (file != null && !file.isEmpty()) {
                paymentDocumentPath = fileStorageService.saveFile(file);
            }

            String endDateStr = (String) payload.get("newEndDate");
            LocalDate newEndDate = (endDateStr != null && !endDateStr.isEmpty())
                    ? LocalDate.parse(endDateStr)
                    : null;
            String startDateStr = (String) payload.get("newStartDate");
            LocalDate newStartDate = (startDateStr != null && !startDateStr.isEmpty())
                    ? LocalDate.parse(startDateStr)
                    : null;

            String agentName = (String) payload.get("agentName");
            if (agentName == null || agentName.isEmpty()) {
                agentName = org.springframework.security.core.context.SecurityContextHolder.getContext()
                        .getAuthentication().getName();
            }

            // Extract payment details safely
            String paymentMode = (String) payload.get("paymentMode");
            String paymentReference = (String) payload.get("paymentReference");
            String paymentBank = (String) payload.get("paymentBank");
            String paymentDateStr = (String) payload.get("paymentDate");

            java.math.BigDecimal paymentAmount = null;
            Object amountObj = payload.get("paymentAmount");
            if (amountObj != null) {
                paymentAmount = new java.math.BigDecimal(amountObj.toString());
            }

            LocalDate paymentDate = (paymentDateStr != null && !paymentDateStr.isEmpty())
                    ? LocalDate.parse(paymentDateStr)
                    : null;

            String lateRenewalReason = (String) payload.get("lateRenewalReason");

            return ResponseEntity.ok(
                    renewalService.renewPolicy(id, newEndDate, newStartDate, agentName, lateRenewalReason, paymentMode,
                            paymentReference, paymentAmount, paymentDate, paymentBank, paymentDocumentPath));
        } catch (Exception e) {
            e.printStackTrace(); // Helpful for debugging
            throw new RuntimeException("Error renewing policy: " + e.getMessage());
        }
    }

    @GetMapping("/servicing/pending")
    public ResponseEntity<List<Policy>> getPendingIssuancePolicies(@RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getPoliciesForServicing(branch));
    }

    @GetMapping("/servicing/history")
    public ResponseEntity<List<Policy>> getServicedHistory(@RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getServicedPolicies(branch));
    }

    @PostMapping("/servicing/issue/{id}")
    public ResponseEntity<?> issuePolicy(
            @PathVariable("id") Long id,
            @RequestPart("policy") String policyJson,
            @RequestPart(value = "file", required = false) org.springframework.web.multipart.MultipartFile file) {

        try {
            // Parse JSON
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            // Configure mapper to handle LocalDate if not already configured globally or
            // use string setters
            mapper.registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());
            Policy policyDetails = mapper.readValue(policyJson, Policy.class);

            String documentPath = null;
            if (file != null && !file.isEmpty()) {
                documentPath = fileStorageService.saveFile(file);
            }

            String agentName = org.springframework.security.core.context.SecurityContextHolder.getContext()
                    .getAuthentication().getName();
            if (agentName == null || agentName.equals("anonymousUser")) {
                agentName = "Service Team";
            }

            return ResponseEntity.ok(renewalService.issuePolicy(id, policyDetails, documentPath, agentName));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(java.util.Map.of("message", e.getMessage()));
        } catch (org.springframework.dao.DataIntegrityViolationException e) {
            String rootMsg = e.getRootCause() != null ? e.getRootCause().getMessage() : e.getMessage();
            if (rootMsg != null && rootMsg.contains("Duplicate entry") && rootMsg.contains("policy_number")) {
                return ResponseEntity.badRequest().body(java.util.Map.of("message", "A policy with this policy number already exists in the system."));
            }
            return ResponseEntity.badRequest().body(java.util.Map.of("message", "Database error: " + (rootMsg != null ? rootMsg : e.getMessage())));
        } catch (java.io.IOException e) {
            return ResponseEntity.status(500).body(java.util.Map.of("message", "Error processing issuance file: " + e.getMessage()));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(500).body(java.util.Map.of("message", e.getMessage() != null ? e.getMessage() : "Error issuing policy"));
        }
    }

    @GetMapping("/policies/{id}")
    public ResponseEntity<Policy> getPolicyById(@PathVariable("id") Long id) {
        return policyRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/policies/{id}")
    public ResponseEntity<Policy> updatePolicyDetails(
            @PathVariable("id") Long id,
            @RequestBody Policy policy) {
        return ResponseEntity.ok(renewalService.updatePolicyDetails(id, policy));
    }

    @GetMapping("/call-history/{policyId}")
    public ResponseEntity<List<com.insurance.renewal.entity.CallHistory>> getCallHistory(@PathVariable("policyId") Long policyId) {
        return ResponseEntity.ok(renewalService.getCallHistory(policyId));
    }

    @DeleteMapping("/policies/{id}")
    public ResponseEntity<Void> deletePolicy(@PathVariable("id") Long id) {
        renewalService.deletePolicy(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/todays-work-progress")
    public ResponseEntity<Map<String, Integer>> getTodaysWorkProgress(
            @RequestParam(value = "branch", required = false) String branch,
            @RequestParam(value = "sourceTeam", required = false) String sourceTeam) {
        return ResponseEntity.ok(renewalService.getTodaysWorkProgress(branch, sourceTeam));
    }

    @GetMapping("/{id}/audit-logs")
    public ResponseEntity<List<AuditLog>> getAuditLogs(@PathVariable("id") Long id) {
        return ResponseEntity.ok(renewalService.getAuditLogs(id));
    }

    @GetMapping("/{id}/endorsements")
    public ResponseEntity<?> getPolicyEndorsements(@PathVariable("id") Long id) {
        try {
            return ResponseEntity.ok(renewalService.getPolicyEndorsements(id));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "Failed to fetch endorsements: " + e.getMessage()));
        }
    }

    @PostMapping("/{id}/endorsements")
    public ResponseEntity<?> createPolicyEndorsement(
            @PathVariable("id") Long id,
            @RequestBody Map<String, Object> payload) {
        try {
            org.springframework.security.core.Authentication auth =
                    org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            if (!canPerformPolicyActions(auth)) {
                return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN)
                        .body(Map.of("message", "Access denied. Only Admin, Renewer, Policy Servicing, and MIS can record endorsements."));
            }
            String username = auth.getName();
            return ResponseEntity.ok(renewalService.createEndorsement(id, payload, username));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "Failed to save endorsement: " + e.getMessage()));
        }
    }

    @GetMapping("/returned-to-renewer")
    public ResponseEntity<List<Policy>> getReturnedToRenewerPolicies() {
        return ResponseEntity.ok(renewalService.getReturnedToRenewerPolicies());
    }

    @GetMapping("/{id}/payment-proof")
    public ResponseEntity<org.springframework.core.io.Resource> getPaymentProof(@PathVariable("id") Long id) {
        try {
            Policy policy = policyRepository.findById(id).orElse(null);
            if (policy == null || policy.getPaymentDocumentPath() == null) {
                return ResponseEntity.notFound().build();
            }
            java.io.File file = fileStorageService.resolveFile(policy.getPaymentDocumentPath(), null);
            if (file == null) {
                return ResponseEntity.notFound().build();
            }
            return fileStorageService.serveFile(file, "Payment_Proof_" + policy.getPolicyNumber());
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/{id}/policy-document")
    public ResponseEntity<org.springframework.core.io.Resource> getPolicyDocument(@PathVariable("id") Long id) {
        try {
            Policy policy = policyRepository.findById(id).orElse(null);
            if (policy == null || policy.getPolicyDocumentPath() == null) {
                return ResponseEntity.notFound().build();
            }
            java.io.File file = fileStorageService.resolveFile(policy.getPolicyDocumentPath(), null);
            if (file == null) {
                return ResponseEntity.notFound().build();
            }
            return fileStorageService.serveFile(file, "Policy_" + policy.getPolicyNumber());
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.notFound().build();
        }
    }
}
