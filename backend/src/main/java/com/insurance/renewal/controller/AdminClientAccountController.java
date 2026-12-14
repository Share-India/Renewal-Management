package com.insurance.renewal.controller;

import com.insurance.renewal.entity.ClientAccount;
import com.insurance.renewal.repository.ClientAccountRepository;
import com.insurance.renewal.repository.PolicyRepository;
import com.insurance.renewal.service.ClientTokenService;
import com.insurance.renewal.service.CustomerCodeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;

@RestController
@RequestMapping("/api/admin/client-accounts")
@CrossOrigin(origins = { "http://localhost:4200", "http://localhost:8080", "http://localhost", "https://renewal.shareindiainsurance.com" })
public class AdminClientAccountController {

    private static final String CLIENT_PORTAL_URL = "https://client.shareindiainsurance.com";

    @Autowired
    private ClientAccountRepository clientAccountRepository;

    @Autowired
    private PolicyRepository policyRepository;

    @Autowired
    private ClientTokenService clientTokenService;

    @Autowired
    private CustomerCodeService customerCodeService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listClientAccounts() {
        List<ClientAccount> accounts = clientAccountRepository.findAllByOrderByCreatedAtDesc();
        Map<String, Long> policyCountMap = loadPolicyCountsByCustomerCode();

        List<Map<String, Object>> result = new ArrayList<>();
        for (ClientAccount acc : accounts) {
            long count = policyCountMap.getOrDefault(normalizeCode(acc.getCustomerCode()), 0L);
            result.add(toAccountDto(acc, count));
        }
        return ResponseEntity.ok(result);
    }

    @GetMapping("/search-customers")
    public ResponseEntity<List<Map<String, Object>>> searchCustomers(
            @RequestParam(value = "query", required = false, defaultValue = "") String query) {
        String trimmed = query == null ? "" : query.trim();
        String sql;
        Object[] params;

        String clientNameExpr =
            "COALESCE(" +
            "  MAX(CASE WHEN p.master_client IS NOT NULL AND TRIM(p.master_client) != '' " +
            "           AND LOWER(TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, '')))) = LOWER(TRIM(p.master_client)) " +
            "           THEN TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, ''))) END), " +
            "  MIN(CASE WHEN p.master_client IS NOT NULL AND TRIM(p.master_client) != '' " +
            "           AND LOWER(TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, '')))) LIKE CONCAT(LOWER(TRIM(p.master_client)), '%') " +
            "           THEN TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, ''))) END), " +
            "  MAX(TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, ''))))" +
            ")";

        if (trimmed.isEmpty()) {
            sql = "SELECT UPPER(TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code))) AS cust_code, " +
                  "       " + clientNameExpr + " AS client_name, " +
                  "       MAX(c.email) AS email, " +
                  "       MAX(c.phone) AS phone, " +
                  "       COUNT(DISTINCT p.id) AS policy_count, " +
                  "       SUBSTRING_INDEX(GROUP_CONCAT(DISTINCT p.policy_number ORDER BY p.expiry_date DESC SEPARATOR ', '), ', ', 3) AS sample_policies " +
                  "FROM policies p " +
                  "JOIN customers c ON p.customer_id = c.id " +
                  "WHERE COALESCE(NULLIF(p.customer_code, ''), c.customer_code) IS NOT NULL " +
                  "  AND TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code)) != '' " +
                  "GROUP BY UPPER(TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code))) " +
                  "ORDER BY policy_count DESC, client_name ASC " +
                  "LIMIT 25";
            params = new Object[0];
        } else {
            String like = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";
            sql = "SELECT UPPER(TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code))) AS cust_code, " +
                  "       " + clientNameExpr + " AS client_name, " +
                  "       MAX(c.email) AS email, " +
                  "       MAX(c.phone) AS phone, " +
                  "       COUNT(DISTINCT p.id) AS policy_count, " +
                  "       SUBSTRING_INDEX(GROUP_CONCAT(DISTINCT p.policy_number ORDER BY p.expiry_date DESC SEPARATOR ', '), ', ', 3) AS sample_policies " +
                  "FROM policies p " +
                  "JOIN customers c ON p.customer_id = c.id " +
                  "WHERE COALESCE(NULLIF(p.customer_code, ''), c.customer_code) IS NOT NULL " +
                  "  AND TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code)) != '' " +
                  "  AND (LOWER(COALESCE(p.customer_code, '')) LIKE ? " +
                  "    OR LOWER(COALESCE(c.customer_code, '')) LIKE ? " +
                  "    OR LOWER(COALESCE(p.master_client, '')) LIKE ? " +
                  "    OR LOWER(TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, '')))) LIKE ? " +
                  "    OR LOWER(COALESCE(c.email, '')) LIKE ? " +
                  "    OR COALESCE(c.phone, '') LIKE ? " +
                  "    OR LOWER(COALESCE(p.policy_number, '')) LIKE ?) " +
                  "GROUP BY UPPER(TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code))) " +
                  "ORDER BY policy_count DESC, client_name ASC " +
                  "LIMIT 30";
            params = new Object[] { like, like, like, like, like, like, like };
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql, params);

        // Map existing loginIds by customerCode for instant visibility in Admin UI
        Map<String, List<String>> existingLoginsByCode = new HashMap<>();
        for (ClientAccount acc : clientAccountRepository.findAll()) {
            String code = normalizeCode(acc.getCustomerCode());
            existingLoginsByCode.computeIfAbsent(code, k -> new ArrayList<>()).add(acc.getLoginId());
        }

        List<Map<String, Object>> results = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String code = row.get("cust_code") != null ? row.get("cust_code").toString().trim() : "";
            if (code.isEmpty()) continue;

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("customerCode", code);
            item.put("clientName", row.get("client_name") != null ? row.get("client_name").toString().trim() : code);
            item.put("email", row.get("email") != null ? row.get("email").toString().trim() : "");
            item.put("phone", row.get("phone") != null ? row.get("phone").toString().trim() : "");
            item.put("policyCount", row.get("policy_count") != null ? ((Number) row.get("policy_count")).longValue() : 0L);
            item.put("samplePolicies", row.get("sample_policies") != null ? row.get("sample_policies").toString() : "");
            item.put("existingLoginIds", existingLoginsByCode.getOrDefault(normalizeCode(code), Collections.emptyList()));
            results.add(item);
        }
        return ResponseEntity.ok(results);
    }

    @PostMapping
    public ResponseEntity<?> createClientAccount(@RequestBody Map<String, Object> payload) {
        String customerCode = getTrimmed(payload, "customerCode").toUpperCase(Locale.ROOT);
        String loginId = getTrimmed(payload, "loginId");
        String password = payload.get("password") != null ? payload.get("password").toString().trim() : "";
        String clientName = getTrimmed(payload, "clientName");
        String email = getTrimmed(payload, "email");
        String phone = getTrimmed(payload, "phone");

        if (customerCode.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Customer Code is required."));
        }
        if (loginId.length() < 3 || loginId.contains(" ")) {
            return ResponseEntity.badRequest().body(Map.of("message", "Login ID must be at least 3 characters with no spaces."));
        }
        if (password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("message", "Password must be at least 6 characters long."));
        }
        if (clientAccountRepository.existsByLoginIdIgnoreCase(loginId)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Login ID '" + loginId + "' already exists. Please choose another Login ID."));
        }

        long policyCount = policyRepository.countPoliciesByCustomerCode(customerCode);
        if (policyCount == 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("message", "No policies found for Customer Code '" + customerCode + "'. Please select a valid Customer Code."));
        }

        // Fill clientName/email/phone from customer records if not supplied
        if (clientName.isEmpty() || email.isEmpty() || phone.isEmpty()) {
            try {
                List<Map<String, Object>> info = jdbcTemplate.queryForList(
                        "SELECT TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, ''))) AS full_name, " +
                        "       c.email, c.phone " +
                        "FROM policies p JOIN customers c ON p.customer_id = c.id " +
                        "WHERE UPPER(TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code))) = ? LIMIT 1",
                        customerCode);
                if (!info.isEmpty()) {
                    Map<String, Object> row = info.get(0);
                    if (clientName.isEmpty() && row.get("full_name") != null) {
                        clientName = row.get("full_name").toString().trim();
                    }
                    if (email.isEmpty() && row.get("email") != null) {
                        email = row.get("email").toString().trim();
                    }
                    if (phone.isEmpty() && row.get("phone") != null) {
                        phone = row.get("phone").toString().trim();
                    }
                }
            } catch (Exception ignored) {}
        }
        if (clientName.isEmpty()) {
            clientName = customerCode;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String adminUser = (auth != null && auth.getName() != null) ? auth.getName() : "ADMIN";

        ClientAccount account = new ClientAccount();
        account.setLoginId(loginId);
        account.setPassword(clientTokenService.hashPassword(password));
        account.setCustomerCode(customerCode);
        account.setClientName(clientName);
        account.setEmail(email.isEmpty() ? null : email);
        account.setPhone(phone.isEmpty() ? null : phone);
        account.setActive(true);
        account.setCreatedBy(adminUser);

        ClientAccount saved = clientAccountRepository.save(account);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", "Client portal login created successfully.");
        response.put("portalUrl", CLIENT_PORTAL_URL);
        response.put("account", toAccountDto(saved, policyCount));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateClientAccount(@PathVariable Long id, @RequestBody Map<String, Object> payload) {
        Optional<ClientAccount> opt = clientAccountRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", "Client account not found."));
        }

        ClientAccount account = opt.get();

        if (payload.containsKey("loginId")) {
            String newLoginId = getTrimmed(payload, "loginId");
            if (newLoginId.length() < 3 || newLoginId.contains(" ")) {
                return ResponseEntity.badRequest().body(Map.of("message", "Login ID must be at least 3 characters with no spaces."));
            }
            if (!newLoginId.equalsIgnoreCase(account.getLoginId())
                    && clientAccountRepository.existsByLoginIdIgnoreCase(newLoginId)) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("message", "Login ID '" + newLoginId + "' is already in use."));
            }
            account.setLoginId(newLoginId);
        }

        if (payload.containsKey("customerCode")) {
            String newCode = getTrimmed(payload, "customerCode").toUpperCase(Locale.ROOT);
            if (newCode.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("message", "Customer Code cannot be empty."));
            }
            account.setCustomerCode(newCode);
        }

        if (payload.containsKey("clientName")) {
            String newName = getTrimmed(payload, "clientName");
            if (!newName.isEmpty()) {
                account.setClientName(newName);
            }
        }

        if (payload.containsKey("email")) {
            String newEmail = getTrimmed(payload, "email");
            account.setEmail(newEmail.isEmpty() ? null : newEmail);
        }

        if (payload.containsKey("phone")) {
            String newPhone = getTrimmed(payload, "phone");
            account.setPhone(newPhone.isEmpty() ? null : newPhone);
        }

        if (payload.containsKey("active") && payload.get("active") != null) {
            account.setActive(Boolean.parseBoolean(payload.get("active").toString()));
        }

        if (payload.containsKey("password") && payload.get("password") != null) {
            String newPass = payload.get("password").toString().trim();
            if (!newPass.isEmpty()) {
                if (newPass.length() < 6) {
                    return ResponseEntity.badRequest().body(Map.of("message", "New password must be at least 6 characters long."));
                }
                account.setPassword(clientTokenService.hashPassword(newPass));
            }
        }

        ClientAccount saved = clientAccountRepository.save(account);
        long policyCount = policyRepository.countPoliciesByCustomerCode(saved.getCustomerCode());

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", "Client portal account updated successfully.");
        response.put("account", toAccountDto(saved, policyCount));
        return ResponseEntity.ok(response);
    }

    @PutMapping("/{id}/toggle")
    public ResponseEntity<?> toggleClientAccount(@PathVariable Long id) {
        Optional<ClientAccount> opt = clientAccountRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", "Client account not found."));
        }
        ClientAccount account = opt.get();
        account.setActive(!account.isActive());
        ClientAccount saved = clientAccountRepository.save(account);
        long policyCount = policyRepository.countPoliciesByCustomerCode(saved.getCustomerCode());

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", saved.isActive() ? "Client account activated." : "Client account deactivated.");
        response.put("account", toAccountDto(saved, policyCount));
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteClientAccount(@PathVariable Long id) {
        if (!clientAccountRepository.existsById(id)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", "Client account not found."));
        }
        clientAccountRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Client portal account deleted successfully."));
    }

    /**
     * Hidden admin-only backend endpoint to import a Policy -> Master Client Excel mapping
     * and automatically unify SIIBPL customer_code across all linked policies.
     */
    @PostMapping("/import-master-clients")
    public ResponseEntity<?> importMasterClients(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Please provide a valid Excel file (.xlsx or .xls)."));
        }
        try {
            Map<String, Object> summary = customerCodeService.importMasterClientsFromExcel(file.getInputStream());
            return ResponseEntity.ok(summary);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to import master client mapping: " + e.getMessage()));
        }
    }

    @PostMapping("/sync-master-clients")
    public ResponseEntity<?> syncMasterClientCodes() {
        return ResponseEntity.ok(customerCodeService.syncMasterClientCustomerCodes());
    }

    private Map<String, Long> loadPolicyCountsByCustomerCode() {
        Map<String, Long> map = new HashMap<>();
        try {
            List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                    "SELECT UPPER(TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code))) AS cust_code, " +
                    "       COUNT(DISTINCT p.id) AS cnt " +
                    "FROM policies p LEFT JOIN customers c ON p.customer_id = c.id " +
                    "WHERE COALESCE(NULLIF(p.customer_code, ''), c.customer_code) IS NOT NULL " +
                    "GROUP BY UPPER(TRIM(COALESCE(NULLIF(p.customer_code, ''), c.customer_code)))");
            for (Map<String, Object> r : rows) {
                if (r.get("cust_code") != null && r.get("cnt") != null) {
                    map.put(r.get("cust_code").toString().trim().toUpperCase(Locale.ROOT),
                            ((Number) r.get("cnt")).longValue());
                }
            }
        } catch (Exception ignored) {}
        return map;
    }

    private Map<String, Object> toAccountDto(ClientAccount acc, long policyCount) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", acc.getId());
        dto.put("loginId", acc.getLoginId());
        dto.put("customerCode", acc.getCustomerCode());
        dto.put("clientName", acc.getClientName());
        dto.put("email", acc.getEmail());
        dto.put("phone", acc.getPhone());
        dto.put("active", acc.isActive());
        dto.put("createdBy", acc.getCreatedBy());
        dto.put("createdAt", acc.getCreatedAt());
        dto.put("lastLoginAt", acc.getLastLoginAt());
        dto.put("policyCount", policyCount);
        dto.put("portalUrl", CLIENT_PORTAL_URL);
        return dto;
    }

    private String getTrimmed(Map<String, Object> payload, String key) {
        Object val = payload.get(key);
        return val == null ? "" : val.toString().trim();
    }

    private String normalizeCode(String code) {
        return code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    }
}
