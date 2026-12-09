package com.insurance.renewal.controller;

import com.insurance.renewal.entity.User;
import com.insurance.renewal.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = { "http://localhost:4200", "http://localhost", "https://renewal.shareindiainsurance.com" })
public class AuthController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private com.insurance.renewal.repository.PolicyRepository policyRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private com.insurance.renewal.service.RenewalService renewalService;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    private void ensureColumnsAreText() {
        String[] alterStatements = new String[] {
            "ALTER TABLE users MODIFY COLUMN assigned_product_type TEXT",
            "ALTER TABLE users MODIFY COLUMN assigned_branch TEXT",
            "ALTER TABLE users MODIFY COLUMN assigned_premium_range TEXT",
            "ALTER TABLE users MODIFY COLUMN assigned_customers TEXT",
            "ALTER TABLE users MODIFY COLUMN assigned_rm TEXT",
            "ALTER TABLE users MODIFY COLUMN assigned_posp TEXT"
        };
        for (String sql : alterStatements) {
            try {
                jdbcTemplate.execute(sql);
            } catch (Exception ignored) {}
        }
    }

    @GetMapping("/auth/login")
    public ResponseEntity<Map<String, String>> login() {
        // If we reach here, Basic Auth has already succeeded
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String role = auth.getAuthorities().iterator().next().getAuthority().replace("ROLE_", "");

        Map<String, String> response = new HashMap<>();
        response.put("username", auth.getName());
        response.put("role", role);

        userRepository.findByUsername(auth.getName()).ifPresent(user -> {
            if (user.getEmail() != null) response.put("email", user.getEmail());
            if (user.getAssignedBranch() != null) response.put("assignedBranch", user.getAssignedBranch());
            if (user.getAssignedProductType() != null) response.put("assignedProductType", user.getAssignedProductType());
            if (user.getAssignedPremiumRange() != null) response.put("assignedPremiumRange", user.getAssignedPremiumRange());
            if (user.getAssignedRm() != null) response.put("assignedRm", user.getAssignedRm());
            if (user.getAssignedPosp() != null) response.put("assignedPosp", user.getAssignedPosp());
            if (user.getAssignedCustomers() != null) response.put("assignedCustomers", user.getAssignedCustomers());
        });

        return ResponseEntity.ok(response);
    }

    @PostMapping("/admin/users")
    public ResponseEntity<?> createUser(@RequestBody Map<String, String> payload) {
        String username = payload.get("username");
        String password = payload.get("password");
        String role = payload.get("role"); // ADMIN or RENEWER

        if (userRepository.findByUsername(username).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Username already exists"));
        }

        User user = new User();
        user.setUsername(username);
        user.setPassword(passwordEncoder.encode(password));
        user.setRole(role.startsWith("ROLE_") ? role : "ROLE_" + role);
        String email = payload.get("email");
        if (email != null && !email.trim().isEmpty()) {
            user.setEmail(email.trim());
        }

        if (role.contains("RENEWER")) {
            user.setAssignedBranch(payload.get("assignedBranch"));
            user.setAssignedProductType(payload.get("assignedProductType"));
            user.setAssignedPremiumRange(payload.get("assignedPremiumRange"));
            user.setAssignedCustomers(payload.get("assignedCustomers"));
        } else if (role.contains("RM")) {
            user.setAssignedBranch(payload.get("assignedBranch"));
            user.setAssignedRm(payload.get("assignedRm"));
        } else if (role.contains("POSP")) {
            user.setAssignedPosp(payload.get("assignedPosp"));
        } else if (role.contains("CLAIMS_MANAGER") || role.contains("UNDERWRITING_MANAGER")) {
            user.setAssignedBranch(payload.get("assignedBranch"));
            user.setAssignedProductType(payload.get("assignedProductType"));
        } else if (role.contains("SERVICING") || role.contains("MIS")) {
            user.setAssignedBranch(payload.get("assignedBranch"));
        }

        try {
            return ResponseEntity.ok(userRepository.save(user));
        } catch (Exception e) {
            try {
                ensureColumnsAreText();
                return ResponseEntity.ok(userRepository.save(user));
            } catch (Exception retryEx) {
                return ResponseEntity.badRequest().body(Map.of("message", retryEx.getMessage() != null ? retryEx.getMessage() : "Failed to create user"));
            }
        }
    }

    @GetMapping("/admin/customers-by-branch")
    @org.springframework.security.access.prepost.PreAuthorize("hasAuthority('ADMIN') or hasRole('ADMIN')")
    public ResponseEntity<java.util.List<String>> getCustomersByBranch(@RequestParam("branch") String branch) {
        if (branch == null || branch.trim().isEmpty() || branch.equals("null")) {
            return ResponseEntity.ok(java.util.Collections.emptyList());
        }
        if (branch.contains(",")) {
            java.util.List<String> branches = java.util.Arrays.asList(branch.split(","));
            return ResponseEntity.ok(policyRepository.findDistinctCustomerNamesByBranches(branches));
        }
        return ResponseEntity.ok(policyRepository.findDistinctCustomerNamesByBranch(branch));
    }

    @GetMapping("/admin/rm-names")
    @org.springframework.security.access.prepost.PreAuthorize("hasAuthority('ADMIN') or hasRole('ADMIN')")
    public ResponseEntity<java.util.List<String>> getRmNamesByBranch(@RequestParam(value = "branch", required = false) String branch) {
        if (branch == null || branch.trim().isEmpty() || branch.equals("null")) {
            return ResponseEntity.ok(java.util.Collections.emptyList());
        }
        if (branch.contains(",")) {
            java.util.List<String> branches = java.util.Arrays.asList(branch.split(","));
            return ResponseEntity.ok(policyRepository.findDistinctRmNamesByBranches(branches));
        }
        return ResponseEntity.ok(policyRepository.findDistinctRmNamesByBranch(branch));
    }

    @GetMapping("/admin/posp-names")
    @org.springframework.security.access.prepost.PreAuthorize("isAuthenticated()")
    public ResponseEntity<java.util.List<String>> getPospNames(@RequestParam(value = "branch", required = false) String branch) {
        return ResponseEntity.ok(renewalService.getDistinctPospNamesForCurrentUser(branch));
    }

    @GetMapping("/admin/users")
    public java.util.List<User> getUsers() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String currentRole = auth.getAuthorities().iterator().next().getAuthority().replace("ROLE_", "");

        java.util.List<User> users = userRepository.findAll();
        
        if (currentRole.equals("CLAIMS_MANAGER")) {
            users = users.stream().filter(u -> "ROLE_CLAIMS".equals(u.getRole())).collect(java.util.stream.Collectors.toList());
        } else if (currentRole.equals("SALES_MANAGER")) {
            users = users.stream().filter(u -> "ROLE_SALES".equals(u.getRole())).collect(java.util.stream.Collectors.toList());
        } else if (currentRole.equals("UNDERWRITING_MANAGER")) {
            users = users.stream().filter(u -> "ROLE_UNDERWRITING".equals(u.getRole())).collect(java.util.stream.Collectors.toList());
        }
        
        return users;
    }

    @PutMapping("/admin/users/{id}")
    @org.springframework.security.access.prepost.PreAuthorize("hasAuthority('ADMIN') or hasRole('ADMIN')")
    public ResponseEntity<?> updateUser(@PathVariable("id") Long id, @RequestBody Map<String, String> payload) {
        return userRepository.findById(id).map(user -> {
            if (payload.containsKey("password") && payload.get("password") != null && !payload.get("password").trim().isEmpty()) {
                user.setPassword(passwordEncoder.encode(payload.get("password")));
            }
            if (payload.containsKey("email")) {
                String email = payload.get("email");
                user.setEmail(email != null && !email.trim().isEmpty() ? email.trim() : null);
            }
            if (payload.containsKey("assignedBranch")) {
                user.setAssignedBranch(payload.get("assignedBranch"));
            }
            if (payload.containsKey("assignedProductType")) {
                user.setAssignedProductType(payload.get("assignedProductType"));
            }
            if (payload.containsKey("assignedPremiumRange")) {
                user.setAssignedPremiumRange(payload.get("assignedPremiumRange"));
            }
            if (payload.containsKey("assignedCustomers")) {
                user.setAssignedCustomers(payload.get("assignedCustomers"));
            }
            if (payload.containsKey("assignedRm")) {
                user.setAssignedRm(payload.get("assignedRm"));
            }
            if (payload.containsKey("assignedPosp")) {
                user.setAssignedPosp(payload.get("assignedPosp"));
            }
            return ResponseEntity.ok(userRepository.save(user));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/admin/users/{id}")
    public ResponseEntity<User> deleteUser(@PathVariable("id") Long id) {
        // Soft delete: Toggle active status
        return userRepository.findById(id).map(user -> {
            user.setActive(!user.isActive());
            return ResponseEntity.ok(userRepository.save(user));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/admin/users/{id}/hard")
    public ResponseEntity<?> hardDeleteUser(@PathVariable("id") Long id) {
        return userRepository.findById(id).map(user -> {
            userRepository.delete(user);
            return ResponseEntity.ok().build();
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/auth/change-password")
    public ResponseEntity<String> changePassword(@RequestBody Map<String, String> payload) {
        String oldPassword = payload.get("oldPassword");
        String newPassword = payload.get("newPassword");

        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found"));

        // Since we are using NoOpPasswordEncoder (as configured in SecurityConfig), we
        // check plain text
        // or whatever encoder is actually active. Code says NoOpPasswordEncoder.
        if (!user.getPassword().equals(oldPassword)) {
            return ResponseEntity.badRequest().body("Incorrect old password");
        }

        user.setPassword(newPassword); // NoOp encoder implies plain text save
        userRepository.save(user);

        return ResponseEntity.ok("Password changed successfully");
    }
}
