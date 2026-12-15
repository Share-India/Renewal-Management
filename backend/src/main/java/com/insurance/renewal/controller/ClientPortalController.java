package com.insurance.renewal.controller;

import com.insurance.renewal.entity.ClientAccount;
import com.insurance.renewal.entity.Customer;
import com.insurance.renewal.entity.Policy;
import com.insurance.renewal.entity.PolicyEndorsement;
import com.insurance.renewal.entity.Reminder;
import com.insurance.renewal.repository.ClientAccountRepository;
import com.insurance.renewal.repository.PolicyEndorsementRepository;
import com.insurance.renewal.repository.PolicyRepository;
import com.insurance.renewal.service.ClientTokenService;
import com.insurance.renewal.service.FileStorageService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.io.File;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * External Client Portal API (served for client.shareindiainsurance.com).
 * Authenticated strictly via signed HMAC Bearer tokens issued to ClientAccount records,
 * enforcing strict customerCode data isolation and returning ONLY client-safe fields.
 */
@RestController
@RequestMapping("/api/client")
@CrossOrigin(origins = {
    "http://localhost:4201",
    "http://localhost:4200",
    "http://localhost:8080",
    "http://localhost:8081",
    "http://localhost",
    "https://client.shareindiainsurance.com",
    "https://renewal.shareindiainsurance.com"
})
public class ClientPortalController {

    private static final ZoneId IST_ZONE = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter DISPLAY_DATE_FMT = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH);

    @Autowired
    private ClientAccountRepository clientAccountRepository;

    @Autowired
    private PolicyRepository policyRepository;

    @Autowired
    private PolicyEndorsementRepository policyEndorsementRepository;

    @Autowired
    private ClientTokenService clientTokenService;

    @Autowired
    private FileStorageService fileStorageService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody Map<String, Object> payload) {
        String loginId = payload.get("loginId") != null ? payload.get("loginId").toString().trim() : "";
        String password = payload.get("password") != null ? payload.get("password").toString() : "";

        if (loginId.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Please enter both Login ID and Password."));
        }

        Optional<ClientAccount> opt = clientAccountRepository.findByLoginIdIgnoreCase(loginId);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Invalid Login ID or Password."));
        }

        ClientAccount account = opt.get();
        if (!account.isActive()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Your client portal access is currently deactivated. Please contact Share India Insurance support."));
        }

        if (!clientTokenService.verifyPassword(password, account.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Invalid Login ID or Password."));
        }

        account.setLastLoginAt(LocalDateTime.now(IST_ZONE));
        clientAccountRepository.save(account);

        String token = clientTokenService.generateToken(account);
        Map<String, Object> portfolio = buildClientPortfolio(account);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("token", token);
        response.put("expiresInSeconds", ClientTokenService.TOKEN_TTL_SECONDS);
        response.put("account", portfolio.get("client"));
        response.put("portfolio", portfolio);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/me")
    public ResponseEntity<?> getProfile(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Client-Token", required = false) String clientTokenHeader) {
        ClientAccount account = authenticate(authHeader, clientTokenHeader, null);
        if (account == null) {
            return unauthorizedResponse();
        }
        return ResponseEntity.ok(toClientProfile(account));
    }

    @PostMapping("/auth/change-password")
    public ResponseEntity<?> changePassword(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Client-Token", required = false) String clientTokenHeader,
            @RequestBody Map<String, Object> payload) {
        ClientAccount account = authenticate(authHeader, clientTokenHeader, null);
        if (account == null) {
            return unauthorizedResponse();
        }

        String currentPassword = payload.get("currentPassword") != null ? payload.get("currentPassword").toString() : "";
        String newPassword = payload.get("newPassword") != null ? payload.get("newPassword").toString().trim() : "";

        if (currentPassword.isEmpty() || newPassword.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Current password and new password are required."));
        }
        if (newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("message", "New password must be at least 6 characters long."));
        }
        if (!clientTokenService.verifyPassword(currentPassword, account.getPassword())) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("message", "Current password is incorrect."));
        }

        account.setPassword(clientTokenService.hashPassword(newPassword));
        clientAccountRepository.save(account);
        return ResponseEntity.ok(Map.of("message", "Password updated successfully."));
    }

    @GetMapping("/policies")
    public ResponseEntity<?> getClientPolicies(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Client-Token", required = false) String clientTokenHeader) {
        ClientAccount account = authenticate(authHeader, clientTokenHeader, null);
        if (account == null) {
            return unauthorizedResponse();
        }
        return ResponseEntity.ok(buildClientPortfolio(account));
    }

    /**
     * Fast single-query indexed portfolio builder — avoids JPA N+1 eager loading on teamDocuments
     * and avoids disk I/O inside the policy list loop.
     */
    private Map<String, Object> buildClientPortfolio(ClientAccount account) {
        String code = account.getCustomerCode() != null ? account.getCustomerCode().trim() : "";
        LocalDate today = LocalDate.now(IST_ZONE);
        LocalDate premiumWindowStart = today.minusMonths(14);

        String sql =
            "SELECT p.id, p.policy_number, p.application_number, " +
            "       COALESCE(NULLIF(p.customer_code, ''), c.customer_code) AS customer_code, " +
            "       TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, ''))) AS policy_holder_name, " +
            "       p.type, p.insurance_name, p.product_name, p.business_type, p.branch, " +
            "       p.policy_start_date, p.policy_end_date, p.expiry_date, p.policy_issue_date, " +
            "       p.due_premium, p.amount, p.net_premium, p.sum_insured, " +
            "       p.status, p.target_team, p.claims_routed_at, p.sales_routed_at, p.underwriting_routed_at, " +
            "       r.last_call_outcome, " +
            "       p.rm_name, p.rm_email, " +
            "       p.vehicle_reg_no, p.vehicle_model, p.mfg_year, p.vehicle_type, p.idv, " +
            "       p.policy_document_path, p.payment_document_path, " +
            "       COALESCE(ec.cnt, 0) AS endorsement_count " +
            "FROM ( " +
            "    SELECT p1.id FROM policies p1 WHERE p1.customer_code = ? " +
            "    UNION " +
            "    SELECT p2.id FROM policies p2 JOIN customers c2 ON p2.customer_id = c2.id " +
            "    WHERE (p2.customer_code IS NULL OR p2.customer_code = '') AND c2.customer_code = ? " +
            ") matched " +
            "JOIN policies p ON p.id = matched.id " +
            "LEFT JOIN customers c ON p.customer_id = c.id " +
            "LEFT JOIN reminders r ON r.policy_id = p.id " +
            "LEFT JOIN ( " +
            "    SELECT policy_id, COUNT(*) AS cnt FROM policy_endorsements GROUP BY policy_id " +
            ") ec ON ec.policy_id = p.id " +
            "ORDER BY COALESCE(p.policy_end_date, p.expiry_date) ASC, p.id DESC";

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql, code, code);

        long activePolicies = 0;
        long upcomingRenewals = 0;
        long expiredPolicies = 0;
        long premiumPolicyCount = 0;
        BigDecimal totalAnnualPremium = BigDecimal.ZERO;
        BigDecimal totalSumInsured = BigDecimal.ZERO;

        List<Map<String, Object>> policyDtos = new ArrayList<>(rows.size());
        for (Map<String, Object> row : rows) {
            LocalDate startDate = toLocalDate(row.get("policy_start_date"));
            LocalDate endDate = toLocalDate(row.get("policy_end_date"));
            LocalDate expiryDate = toLocalDate(row.get("expiry_date"));
            LocalDate issueDate = toLocalDate(row.get("policy_issue_date"));
            LocalDate effectiveEnd = endDate != null ? endDate : expiryDate;
            Long daysToExpiry = effectiveEnd != null ? ChronoUnit.DAYS.between(today, effectiveEnd) : null;

            String status = toStr(row.get("status"));
            String targetTeam = toStr(row.get("target_team"));
            String outcome = toStr(row.get("last_call_outcome"));
            boolean hasRoutedMilestone = row.get("claims_routed_at") != null
                    || row.get("sales_routed_at") != null
                    || row.get("underwriting_routed_at") != null;

            StatusInfo statusInfo = computeClientStatusFromFields(status, outcome, targetTeam, hasRoutedMilestone, daysToExpiry);

            BigDecimal duePrem = toBigDecimal(row.get("due_premium"));
            BigDecimal amount = toBigDecimal(row.get("amount"));
            BigDecimal netPrem = toBigDecimal(row.get("net_premium"));
            BigDecimal effPremium = duePrem != null ? duePrem : (amount != null ? amount : netPrem);
            BigDecimal sumInsured = toBigDecimal(row.get("sum_insured"));
            String rawType = toStr(row.get("type"));

            Map<String, Object> dto = new LinkedHashMap<>(28);
            dto.put("id", row.get("id") != null ? ((Number) row.get("id")).longValue() : null);
            dto.put("policyNumber", toStr(row.get("policy_number")));
            dto.put("applicationNumber", toStrOrNull(row.get("application_number")));
            dto.put("customerCode", toStr(row.get("customer_code")));
            dto.put("policyHolderName", toStr(row.get("policy_holder_name")));
            dto.put("type", rawType);
            dto.put("category", normalizePolicyCategory(rawType));
            dto.put("insuranceName", toStrOrNull(row.get("insurance_name")));
            dto.put("productName", toStrOrNull(row.get("product_name")));
            dto.put("businessType", toStrOrNull(row.get("business_type")));
            dto.put("branch", toStrOrNull(row.get("branch")));
            dto.put("policyStartDate", startDate);
            dto.put("expiryDate", effectiveEnd);
            dto.put("daysToExpiry", daysToExpiry);
            dto.put("premium", effPremium);
            dto.put("amount", amount);
            dto.put("sumInsured", sumInsured);
            dto.put("status", status);
            dto.put("liveStatus", statusInfo.label);
            dto.put("liveStatusTone", statusInfo.tone);
            dto.put("progressStep", statusInfo.step);
            dto.put("progressMessage", statusInfo.message);
            dto.put("endorsementCount", row.get("endorsement_count") != null ? ((Number) row.get("endorsement_count")).longValue() : 0L);
            dto.put("rmName", toStrOrNull(row.get("rm_name")));
            dto.put("rmEmail", toStrOrNull(row.get("rm_email")));
            dto.put("vehicleRegNo", toStrOrNull(row.get("vehicle_reg_no")));
            dto.put("vehicleModel", toStrOrNull(row.get("vehicle_model")));
            dto.put("mfgYear", toStrOrNull(row.get("mfg_year")));
            dto.put("vehicleType", toStrOrNull(row.get("vehicle_type")));
            dto.put("idv", toBigDecimal(row.get("idv")));
            // Fast path check (zero disk I/O in list view; exact file existence verified on detail/download)
            dto.put("hasPolicyDocument", isNonBlank(toStrOrNull(row.get("policy_document_path"))));
            dto.put("hasPaymentDocument", isNonBlank(toStrOrNull(row.get("payment_document_path"))));

            policyDtos.add(dto);

            if ("Expired".equals(statusInfo.label)) {
                expiredPolicies++;
            } else {
                activePolicies++;
                if (daysToExpiry != null && daysToExpiry >= 0 && daysToExpiry <= 60
                        && !"Renewed".equals(statusInfo.label)) {
                    upcomingRenewals++;
                }
            }
            LocalDate premiumRefDate = startDate != null ? startDate
                    : (issueDate != null ? issueDate
                    : (effectiveEnd != null ? effectiveEnd.minusYears(1).plusDays(1) : null));
            boolean inLast14Months = (premiumRefDate != null
                    && !premiumRefDate.isBefore(premiumWindowStart)
                    && !premiumRefDate.isAfter(today))
                    || (startDate != null && startDate.isAfter(today)
                    && issueDate != null && !issueDate.isBefore(premiumWindowStart) && !issueDate.isAfter(today));

            if (inLast14Months && effPremium != null) {
                totalAnnualPremium = totalAnnualPremium.add(effPremium);
                premiumPolicyCount++;
            }
            if (sumInsured != null) {
                totalSumInsured = totalSumInsured.add(sumInsured);
            }
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalPolicies", policyDtos.size());
        summary.put("activePolicies", activePolicies);
        summary.put("upcomingRenewals60Days", upcomingRenewals);
        summary.put("expiredPolicies", expiredPolicies);
        summary.put("totalAnnualPremium", totalAnnualPremium);
        summary.put("premiumPolicyCount", premiumPolicyCount);
        summary.put("premiumWindowMonths", 14);
        summary.put("premiumWindowStart", premiumWindowStart);
        summary.put("premiumWindowEnd", today);
        summary.put("totalSumInsured", totalSumInsured);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("client", toClientProfile(account));
        response.put("summary", summary);
        response.put("policies", policyDtos);
        return response;
    }

    private LocalDate toLocalDate(Object val) {
        if (val == null) return null;
        if (val instanceof LocalDate ld) return ld;
        if (val instanceof Date d) return d.toLocalDate();
        if (val instanceof java.sql.Timestamp ts) return ts.toLocalDateTime().toLocalDate();
        try {
            return LocalDate.parse(val.toString().substring(0, 10));
        } catch (Exception e) {
            return null;
        }
    }

    private BigDecimal toBigDecimal(Object val) {
        if (val == null) return null;
        if (val instanceof BigDecimal bd) return bd;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        try {
            return new BigDecimal(val.toString().trim());
        } catch (Exception e) {
            return null;
        }
    }

    private String toStr(Object val) {
        return val == null ? "" : val.toString().trim();
    }

    private String toStrOrNull(Object val) {
        if (val == null) return null;
        String s = val.toString().trim();
        return s.isEmpty() ? null : s;
    }

    @GetMapping("/policies/{id}")
    public ResponseEntity<?> getClientPolicyDetails(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Client-Token", required = false) String clientTokenHeader) {
        ClientAccount account = authenticate(authHeader, clientTokenHeader, null);
        if (account == null) {
            return unauthorizedResponse();
        }

        Optional<Policy> opt = policyRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", "Policy not found."));
        }

        Policy policy = opt.get();
        if (!ownsPolicy(policy, account.getCustomerCode())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Access denied: this policy does not belong to your account."));
        }

        List<PolicyEndorsement> endorsements = policyEndorsementRepository.findByPolicyIdOrderByCreatedAtDescIdDesc(policy.getId());
        LocalDate today = LocalDate.now(IST_ZONE);

        Map<String, Object> dto = toSafePolicySummaryDto(policy, endorsements.size(), today);

        // Additional client-safe policy detail fields
        dto.put("policyStartDate", policy.getPolicyStartDate());
        dto.put("policyEndDate", getEffectiveEndDate(policy));
        dto.put("policyIssueDate", policy.getPolicyIssueDate());
        dto.put("lastExpiryDate", policy.getLastExpiryDate());
        dto.put("previousPolicyNumber", policy.getPreviousPolicyNumber());
        dto.put("netPremium", policy.getNetPremium());
        dto.put("duePremium", policy.getDuePremium());
        dto.put("odAmount", policy.getOdAmount());
        dto.put("tpAmount", policy.getTpAmount());

        Customer c = policy.getCustomer();
        if (c != null) {
            Map<String, Object> holder = new LinkedHashMap<>();
            holder.put("name", buildFullName(c));
            holder.put("email", c.getEmail());
            holder.put("phone", c.getPhone());
            holder.put("city", c.getCity());
            holder.put("state", c.getState());
            holder.put("gstNumber", c.getGstNumber());
            holder.put("billingFrequency", c.getBillingFrequency());
            dto.put("policyHolder", holder);
        }

        // Payment confirmation summary (only client-safe payment receipt metadata)
        if (policy.getPaymentDate() != null || policy.getPaymentAmount() != null || isNonBlank(policy.getPaymentMode())) {
            Map<String, Object> payment = new LinkedHashMap<>();
            payment.put("mode", policy.getPaymentMode());
            payment.put("date", policy.getPaymentDate());
            payment.put("amount", policy.getPaymentAmount());
            payment.put("bank", policy.getPaymentBank());
            payment.put("reference", policy.getPaymentReference());
            dto.put("paymentSummary", payment);
        }

        // 5-Step Live Policy & Renewal Progress Tracker
        dto.put("progressSteps", buildProgressSteps(policy, today));

        // Endorsement Summary & History (strictly sanitized — no internal staff usernames)
        BigDecimal currentPremium = getEffectivePremium(policy);
        BigDecimal currentAmount = policy.getAmount();
        BigDecimal originalBasePremium = currentPremium;
        BigDecimal originalBaseAmount = currentAmount;
        if (!endorsements.isEmpty()) {
            PolicyEndorsement earliest = endorsements.get(endorsements.size() - 1);
            if (earliest.getPreviousPremium() != null) {
                originalBasePremium = earliest.getPreviousPremium();
            }
            if (earliest.getPreviousAmount() != null) {
                originalBaseAmount = earliest.getPreviousAmount();
            }
        }

        List<Map<String, Object>> endorsementDtos = new ArrayList<>();
        for (PolicyEndorsement e : endorsements) {
            Map<String, Object> eMap = new LinkedHashMap<>();
            eMap.put("id", e.getId());
            eMap.put("endorsementDate", e.getEndorsementDate());
            eMap.put("previousPremium", e.getPreviousPremium());
            eMap.put("newPremium", e.getNewPremium());
            eMap.put("previousAmount", e.getPreviousAmount());
            eMap.put("newAmount", e.getNewAmount());
            eMap.put("remarks", e.getRemarks());
            eMap.put("recordedAt", e.getCreatedAt());
            endorsementDtos.add(eMap);
        }

        Map<String, Object> endorsementSummary = new LinkedHashMap<>();
        endorsementSummary.put("count", endorsements.size());
        endorsementSummary.put("originalBasePremium", originalBasePremium);
        endorsementSummary.put("originalBaseAmount", originalBaseAmount);
        endorsementSummary.put("latestPremium", currentPremium);
        endorsementSummary.put("latestAmount", currentAmount);
        endorsementSummary.put("history", endorsementDtos);
        dto.put("endorsements", endorsementSummary);

        return ResponseEntity.ok(dto);
    }

    @GetMapping("/policies/{id}/document")
    public ResponseEntity<Resource> downloadOfficialDocument(
            @PathVariable Long id,
            @RequestParam(value = "type", defaultValue = "policy") String docType,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Client-Token", required = false) String clientTokenHeader,
            @RequestParam(value = "token", required = false) String queryToken) {
        ClientAccount account = authenticate(authHeader, clientTokenHeader, queryToken);
        if (account == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Optional<Policy> opt = policyRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        Policy policy = opt.get();
        if (!ownsPolicy(policy, account.getCustomerCode())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        String rawPath;
        String fallbackName;
        if ("payment".equalsIgnoreCase(docType)) {
            rawPath = policy.getPaymentDocumentPath();
            fallbackName = "Payment_Receipt_" + safeFileToken(policy.getPolicyNumber()) + ".pdf";
        } else {
            rawPath = policy.getPolicyDocumentPath();
            fallbackName = "Policy_Copy_" + safeFileToken(policy.getPolicyNumber()) + ".pdf";
        }

        if (!isNonBlank(rawPath)) {
            return ResponseEntity.notFound().build();
        }

        File file = fileStorageService.resolveFile(rawPath, null);
        if (file == null || !file.exists() || !file.canRead()) {
            return ResponseEntity.notFound().build();
        }

        // Preserve original file extension when serving
        String origName = file.getName();
        String downloadName = fallbackName;
        int dot = origName.lastIndexOf('.');
        if (dot > 0) {
            String ext = origName.substring(dot);
            if (!downloadName.toLowerCase(Locale.ROOT).endsWith(ext.toLowerCase(Locale.ROOT))) {
                downloadName = downloadName.replaceFirst("\\.[^.]+$", "") + ext;
            }
        }
        return fileStorageService.serveFile(file, downloadName);
    }

    // ---------- Helpers ----------

    private ClientAccount authenticate(String authHeader, String clientTokenHeader, String queryToken) {
        String raw = isNonBlank(authHeader) ? authHeader
                : (isNonBlank(clientTokenHeader) ? clientTokenHeader : queryToken);
        ClientTokenService.ClientSession session = clientTokenService.parseAndVerify(raw);
        if (session == null) {
            return null;
        }
        Optional<ClientAccount> opt = clientAccountRepository.findById(session.getAccountId());
        if (opt.isEmpty()) {
            return null;
        }
        ClientAccount account = opt.get();
        if (!account.isActive()) {
            return null;
        }
        if (!normalizeCode(account.getCustomerCode()).equals(normalizeCode(session.getCustomerCode()))) {
            return null;
        }
        return account;
    }

    private ResponseEntity<Map<String, Object>> unauthorizedResponse() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("message", "Session expired or unauthorized. Please sign in again."));
    }

    private boolean ownsPolicy(Policy policy, String accountCustomerCode) {
        String expected = normalizeCode(accountCustomerCode);
        if (expected.isEmpty() || policy == null) {
            return false;
        }
        // Policy-level customer_code is authoritative (supports master_client grouping)
        String policyCode = normalizeCode(policy.getCustomerCode());
        if (!policyCode.isEmpty()) {
            return expected.equals(policyCode);
        }
        if (policy.getCustomer() != null && expected.equals(normalizeCode(policy.getCustomer().getCustomerCode()))) {
            return true;
        }
        return false;
    }

    private Map<Long, Long> loadEndorsementCounts(List<Policy> policies) {
        Map<Long, Long> map = new HashMap<>();
        if (policies == null || policies.isEmpty()) {
            return map;
        }
        List<Long> ids = new ArrayList<>();
        for (Policy p : policies) {
            if (p.getId() != null) ids.add(p.getId());
        }
        if (ids.isEmpty()) {
            return map;
        }
        for (Object[] row : policyEndorsementRepository.countByPolicyIdIn(ids)) {
            if (row[0] != null && row[1] != null) {
                map.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
            }
        }
        return map;
    }

    private Map<String, Object> toClientProfile(ClientAccount account) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", account.getId());
        map.put("loginId", account.getLoginId());
        map.put("customerCode", account.getCustomerCode());
        map.put("clientName", account.getClientName());
        map.put("email", account.getEmail());
        map.put("phone", account.getPhone());
        map.put("lastLoginAt", account.getLastLoginAt());
        return map;
    }

    private Map<String, Object> toSafePolicySummaryDto(Policy p, long endorsementCount, LocalDate today) {
        LocalDate effectiveEnd = getEffectiveEndDate(p);
        Long daysToExpiry = effectiveEnd != null ? ChronoUnit.DAYS.between(today, effectiveEnd) : null;
        StatusInfo statusInfo = computeClientStatus(p, daysToExpiry);

        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", p.getId());
        dto.put("policyNumber", p.getPolicyNumber());
        dto.put("applicationNumber", p.getApplicationNumber());
        dto.put("customerCode", isNonBlank(p.getCustomerCode())
                ? p.getCustomerCode()
                : (p.getCustomer() != null ? p.getCustomer().getCustomerCode() : ""));
        dto.put("policyHolderName", p.getCustomer() != null ? buildFullName(p.getCustomer()) : "");
        dto.put("type", p.getType());
        dto.put("category", normalizePolicyCategory(p.getType()));
        dto.put("insuranceName", p.getInsuranceName());
        dto.put("productName", p.getProductName());
        dto.put("businessType", p.getBusinessType());
        dto.put("branch", p.getBranch());
        dto.put("policyStartDate", p.getPolicyStartDate());
        dto.put("expiryDate", effectiveEnd);
        dto.put("daysToExpiry", daysToExpiry);
        dto.put("premium", getEffectivePremium(p));
        dto.put("amount", p.getAmount());
        dto.put("sumInsured", p.getSumInsured());
        dto.put("status", p.getStatus());
        dto.put("liveStatus", statusInfo.label);
        dto.put("liveStatusTone", statusInfo.tone);
        dto.put("progressStep", statusInfo.step);
        dto.put("progressMessage", statusInfo.message);
        dto.put("endorsementCount", endorsementCount);
        dto.put("rmName", p.getRmName());
        dto.put("rmEmail", p.getRmEmail());

        // Vehicle details (for Motor policies)
        dto.put("vehicleRegNo", p.getVehicleRegNo());
        dto.put("vehicleModel", p.getVehicleModel());
        dto.put("mfgYear", p.getMfgYear());
        dto.put("vehicleType", p.getVehicleType());
        dto.put("idv", p.getIdv());

        // Official document availability (never expose raw server file paths!)
        dto.put("hasPolicyDocument", isDocumentAvailable(p.getPolicyDocumentPath()));
        dto.put("hasPaymentDocument", isDocumentAvailable(p.getPaymentDocumentPath()));
        return dto;
    }

    private List<Map<String, Object>> buildProgressSteps(Policy p, LocalDate today) {
        LocalDate effectiveEnd = getEffectiveEndDate(p);
        Long daysToExpiry = effectiveEnd != null ? ChronoUnit.DAYS.between(today, effectiveEnd) : null;
        StatusInfo statusInfo = computeClientStatus(p, daysToExpiry);
        int currentStep = statusInfo.step;

        LocalDate reviewDate = p.getClaimsRoutedAt() != null ? p.getClaimsRoutedAt()
                : (p.getSalesRoutedAt() != null ? p.getSalesRoutedAt()
                : (p.getUnderwritingRoutedAt() != null ? p.getUnderwritingRoutedAt() : p.getRoutedAt()));
        String expiryPrefix = (daysToExpiry != null && daysToExpiry < 0) ? "Expired " : "Expires ";

        String[] titles = {
            "Policy Active",
            "Renewal Window",
            "Under Review",
            "Payment & Issuance",
            "Policy Renewed"
        };
        String[] subtitles = {
            p.getPolicyStartDate() != null ? "Effective " + formatDisplayDate(p.getPolicyStartDate()) : "Coverage Active",
            effectiveEnd != null ? expiryPrefix + formatDisplayDate(effectiveEnd) : "Renewal Scheduled",
            statusInfo.step >= 3
                    ? (reviewDate != null ? "Started " + formatDisplayDate(reviewDate) : "Renewal review initiated")
                    : "Scheduled prior to expiry",
            p.getPaymentDate() != null && statusInfo.step >= 4
                    ? "Paid " + formatDisplayDate(p.getPaymentDate())
                    : "Payment & issuance processing",
            p.getPolicyIssueDate() != null && currentStep == 5
                    ? "Issued " + formatDisplayDate(p.getPolicyIssueDate())
                    : "Final policy copy issuance"
        };

        List<Map<String, Object>> steps = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("stepNumber", i);
            s.put("title", titles[i - 1]);
            s.put("subtitle", subtitles[i - 1]);
            String state;
            if (currentStep == 5) {
                state = "completed";
            } else if (i < currentStep) {
                state = "completed";
            } else if (i == currentStep) {
                state = "current";
            } else {
                state = "upcoming";
            }
            s.put("state", state);
            steps.add(s);
        }
        return steps;
    }

    private String formatDisplayDate(LocalDate d) {
        return d == null ? "" : d.format(DISPLAY_DATE_FMT);
    }

    private StatusInfo computeClientStatus(Policy p, Long daysToExpiry) {
        Reminder r = p.getReminder();
        String outcome = (r != null && r.getLastCallOutcome() != null) ? r.getLastCallOutcome() : "";
        boolean hasRoutedMilestone = p.getClaimsRoutedAt() != null
                || p.getSalesRoutedAt() != null
                || p.getUnderwritingRoutedAt() != null;
        return computeClientStatusFromFields(p.getStatus(), outcome, p.getTargetTeam(), hasRoutedMilestone, daysToExpiry);
    }

    private StatusInfo computeClientStatusFromFields(
            String rawStatus, String rawOutcome, String rawTargetTeam, boolean hasRoutedMilestone, Long daysToExpiry) {
        String status = rawStatus != null ? rawStatus.trim().toUpperCase(Locale.ROOT) : "";
        String outcome = rawOutcome != null ? rawOutcome.trim().toLowerCase(Locale.ROOT) : "";
        String targetTeam = rawTargetTeam != null ? rawTargetTeam.trim().toUpperCase(Locale.ROOT) : "";

        boolean isRenewedOutcome = "renewed".equals(outcome)
                || "externally renewed".equals(outcome)
                || "late renewed".equals(outcome);

        // Step 5: Renewed (explicit RENEWED record, OR renewed outcome whose new cycle hasn't entered the next 75-day renewal window)
        if ("RENEWED".equals(status)
                || (isRenewedOutcome && (daysToExpiry == null || daysToExpiry > 75))) {
            return new StatusInfo("Renewed", "success", 5,
                    "Your renewal has been completed and the updated policy is recorded.");
        }

        // Step 4: Payment received / Pending Issuance
        if ("PENDING_ISSUANCE".equals(status) || "pending issuance".equals(outcome)) {
            return new StatusInfo("Payment & Issuance", "purple", 4,
                    "Renewal payment has been received and policy issuance is currently in progress.");
        }

        boolean inActiveReview = "CLAIMS".equals(targetTeam)
                || "SALES".equals(targetTeam)
                || "UNDERWRITING".equals(targetTeam)
                || hasRoutedMilestone
                || (!outcome.isEmpty() && !"pending".equals(outcome) && !isRenewedOutcome);

        // Expired
        if ("EXPIRED".equals(status) || (daysToExpiry != null && daysToExpiry < 0)) {
            int step = inActiveReview ? 3 : 2;
            return new StatusInfo("Expired", "danger", step,
                    "This policy has crossed its expiry date. Please contact your Relationship Manager for renewal assistance.");
        }

        // Step 3: Under Review (within renewal cycle or routed across teams)
        if (inActiveReview && (daysToExpiry == null || daysToExpiry <= 90)) {
            return new StatusInfo("Renewal In Progress", "info", 3,
                    "Our renewal specialists are currently reviewing and preparing your renewal quote.");
        }

        // Step 2: Renewal Window Open (<= 60 days warning, 61-75 days info)
        if (daysToExpiry != null && daysToExpiry <= 60) {
            return new StatusInfo("Renewal Due Soon", "warning", 2,
                    "Policy renewal is due within " + daysToExpiry + " days. Our team will coordinate your renewal shortly.");
        }
        if (daysToExpiry != null && daysToExpiry <= 75) {
            return new StatusInfo("Renewal Window Open", "info", 2,
                    "Your policy has entered the 75-day renewal preparation window.");
        }

        // Step 1: Active
        return new StatusInfo("Active", "success", 1,
                "Your policy is active and in good standing.");
    }

    /**
     * Exact category normalizer matching Policy Servicing classification rules:
     * Health, Life, Motor, GMC, GPA, GTL, Marine -> own categories; all others -> Commercial Insurance.
     */
    private String normalizePolicyCategory(String rawType) {
        String t = rawType == null ? "" : rawType.trim().toLowerCase(Locale.ROOT);
        if (t.contains("gmc") || t.contains("group medical") || t.contains("group health")) {
            return "GMC Insurance";
        }
        if (t.contains("gpa") || t.contains("group personal accident")) {
            return "GPA Insurance";
        }
        if (t.contains("gtl") || t.contains("group term life")) {
            return "GTL Insurance";
        }
        if (t.contains("marine")) {
            return "Marine Insurance";
        }
        if (t.contains("health") || t.contains("mediclaim")) {
            return "Health Insurance";
        }
        if (t.contains("life")) {
            return "Life Insurance";
        }
        if (t.contains("motor") || t.contains("auto") || t.contains("vehicle") || t.contains("car") || t.contains("two wheeler")) {
            return "Motor Insurance";
        }
        return "Commercial Insurance";
    }

    private LocalDate getEffectiveEndDate(Policy p) {
        return p.getPolicyEndDate() != null ? p.getPolicyEndDate() : p.getExpiryDate();
    }

    private BigDecimal getEffectivePremium(Policy p) {
        if (p.getDuePremium() != null) return p.getDuePremium();
        if (p.getAmount() != null) return p.getAmount();
        return p.getNetPremium();
    }

    private boolean isDocumentAvailable(String rawPath) {
        if (!isNonBlank(rawPath)) {
            return false;
        }
        File resolved = fileStorageService.resolveFile(rawPath, null);
        return resolved != null && resolved.exists() && resolved.canRead();
    }

    private String buildFullName(Customer c) {
        String first = c.getFirstName() != null ? c.getFirstName().trim() : "";
        String last = c.getLastName() != null ? c.getLastName().trim() : "";
        return (first + " " + last).trim();
    }

    private String safeFileToken(String s) {
        return s == null ? "document" : s.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private boolean isNonBlank(String s) {
        return s != null && !s.trim().isEmpty();
    }

    private String normalizeCode(String code) {
        return code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    }

    private static class StatusInfo {
        final String label;
        final String tone;
        final int step;
        final String message;

        StatusInfo(String label, String tone, int step, String message) {
            this.label = label;
            this.tone = tone;
            this.step = step;
            this.message = message;
        }
    }
}
