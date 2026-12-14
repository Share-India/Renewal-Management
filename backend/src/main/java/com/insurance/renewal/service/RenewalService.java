package com.insurance.renewal.service;

import com.insurance.renewal.entity.Policy;
import com.insurance.renewal.entity.Reminder;
import com.insurance.renewal.entity.CallHistory;
import com.insurance.renewal.entity.Customer;
import com.insurance.renewal.repository.PolicyRepository;
import com.insurance.renewal.repository.ReminderRepository;
import com.insurance.renewal.repository.CallHistoryRepository;
import com.insurance.renewal.repository.CallHistoryRepository;
import com.insurance.renewal.repository.CustomerRepository;
import com.insurance.renewal.repository.AuditLogRepository;
import com.insurance.renewal.entity.AuditLog;
import com.insurance.renewal.entity.PolicyEndorsement;
import com.insurance.renewal.repository.PolicyEndorsementRepository;
import com.insurance.renewal.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.Arrays;
import java.util.Set;
import java.util.HashSet;
import java.util.Optional;

@Service
public class RenewalService {

    @Autowired
    private PolicyRepository policyRepository;

    @Autowired
    private ReminderRepository reminderRepository;

    @Autowired
    private CallHistoryRepository callHistoryRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private PolicyEndorsementRepository policyEndorsementRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CustomerCodeService customerCodeService;

    private com.insurance.renewal.entity.User getEffectiveUser(com.insurance.renewal.entity.User user) {
        if (user == null || user.getRole() == null) return user;
        boolean isAdmin = user.getRole().contains("ADMIN");
        boolean isRm = user.getRole().contains("RM");
        if (isAdmin || isRm) {
            org.springframework.web.context.request.ServletRequestAttributes sra = 
                (org.springframework.web.context.request.ServletRequestAttributes) org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
            if (sra != null) {
                String viewAs = sra.getRequest().getHeader("X-Admin-View-As");
                if (viewAs != null && !viewAs.isEmpty()) {
                    if (isRm && !isAdmin && !viewAs.equals("sales")) {
                        return user; // RM can only view as sales
                    }
                    com.insurance.renewal.entity.User mockUser = new com.insurance.renewal.entity.User();
                    mockUser.setUsername(user.getUsername());
                    mockUser.setAssignedBranch(user.getAssignedBranch());
                    mockUser.setAssignedCustomers(user.getAssignedCustomers());
                    mockUser.setAssignedProductType(user.getAssignedProductType());
                    mockUser.setAssignedPremiumRange(user.getAssignedPremiumRange());
                    mockUser.setAssignedRm(user.getAssignedRm());
                    if (viewAs.equals("claims")) mockUser.setRole("ROLE_CLAIMS_MANAGER");
                    else if (viewAs.equals("sales")) mockUser.setRole("ROLE_SALES_MANAGER");
                    else if (viewAs.equals("underwriting")) mockUser.setRole("ROLE_UNDERWRITING_MANAGER");
                    else mockUser.setRole(user.getRole());
                    return mockUser;
                }
            }
        }
        return user;
    }

    public List<Policy> applyRenewerFilters(List<Policy> policies) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            return policies;

        String username = auth.getName();
        com.insurance.renewal.entity.User user = userRepository.findByUsername(username).orElse(null);
        com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
        
        if (effectiveUser == null || effectiveUser.getRole() == null || effectiveUser.getRole().contains("ADMIN"))
            return policies; // ADMIN sees everything

        return applySpecificRenewerFilters(policies, effectiveUser);
    }

    public List<Policy> applyReturnsRenewerFilters(List<Policy> policies) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            return policies;

        String username = auth.getName();
        com.insurance.renewal.entity.User user = userRepository.findByUsername(username).orElse(null);
        com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
        
        if (effectiveUser == null || effectiveUser.getRole() == null || effectiveUser.getRole().contains("ADMIN"))
            return policies; // ADMIN sees everything

        return policies.stream().filter(p -> {
            // 1. If assigned to this renewer -> show
            if (effectiveUser.getUsername() != null && effectiveUser.getUsername().equalsIgnoreCase(p.getCurrentAssignee())) {
                return true;
            }
            // 2. If originalRenewer was this renewer -> show
            if (p.getOriginalRenewer() != null && effectiveUser.getUsername() != null && effectiveUser.getUsername().equalsIgnoreCase(p.getOriginalRenewer().trim())) {
                return true;
            }
            // 3. If assigned to another renewer -> hide from this renewer
            if (p.getCurrentAssignee() != null && !p.getCurrentAssignee().trim().isEmpty()) {
                Optional<com.insurance.renewal.entity.User> assigneeUser = userRepository.findByUsername(p.getCurrentAssignee().trim());
                if (assigneeUser.isPresent() && assigneeUser.get().getRole() != null && assigneeUser.get().getRole().contains("RENEWER")) {
                    if (effectiveUser.getUsername() == null || !effectiveUser.getUsername().equalsIgnoreCase(p.getCurrentAssignee().trim())) {
                        return false;
                    }
                }
            }
            // 4. If renewer has branch restrictions, ensure policy matches branch
            if (effectiveUser.getAssignedBranch() != null && !effectiveUser.getAssignedBranch().trim().isEmpty()
                    && !effectiveUser.getAssignedBranch().equals("null")) {
                if (p.getBranch() == null) return false;
                String[] assignedBranches = effectiveUser.getAssignedBranch().split("\\s*,\\s*");
                boolean branchMatch = false;
                for (String branch : assignedBranches) {
                    if (branch.equalsIgnoreCase(p.getBranch().trim())) {
                        branchMatch = true;
                        break;
                    }
                }
                if (!branchMatch) return false;
            }

            return true;
        }).collect(java.util.stream.Collectors.toList());
    }

    public List<Policy> applyRenewerFiltersForDateRecords(List<Policy> policies) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            return policies;

        String username = auth.getName();
        com.insurance.renewal.entity.User user = userRepository.findByUsername(username).orElse(null);
        com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
        
        if (effectiveUser == null || effectiveUser.getRole() == null || effectiveUser.getRole().contains("ADMIN"))
            return policies;

        String role = effectiveUser.getRole();
        if ("ROLE_CLAIMS_MANAGER".equals(role) || "ROLE_UNDERWRITING_MANAGER".equals(role) || "ROLE_SALES_MANAGER".equals(role) || "CLAIMS_MANAGER".equals(role) || "UNDERWRITING_MANAGER".equals(role) || "SALES_MANAGER".equals(role)) {
            return policies.stream().filter(p -> {
                if ("ROLE_SALES_MANAGER".equals(role)) {
                    if (effectiveUser.getAssignedRm() != null && !effectiveUser.getAssignedRm().trim().isEmpty() && !effectiveUser.getAssignedRm().equals("null")) {
                        if (p.getRmName() == null || p.getRmName().trim().isEmpty()) return false;
                        String[] allowedRms = effectiveUser.getAssignedRm().split("\\s*,\\s*");
                        boolean match = false;
                        for (String rm : allowedRms) {
                            if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                }
                if (effectiveUser.getAssignedBranch() != null && !effectiveUser.getAssignedBranch().trim().isEmpty() && !effectiveUser.getAssignedBranch().equals("null")) {
                    if (p.getBranch() == null) return false;
                    String[] assignedBranches = effectiveUser.getAssignedBranch().split("\\s*,\\s*");
                    boolean branchMatch = false;
                    for (String b : assignedBranches) {
                        if (b.equalsIgnoreCase(p.getBranch().trim())) {
                            branchMatch = true;
                            break;
                        }
                    }
                    if (!branchMatch) return false;
                }
                if (effectiveUser.getAssignedProductType() != null && !effectiveUser.getAssignedProductType().trim().isEmpty() && !effectiveUser.getAssignedProductType().equals("null")) {
                    if (p.getType() == null) return false;
                    String[] allowedTypes = effectiveUser.getAssignedProductType().split("\\s*,\\s*");
                    boolean match = false;
                    for (String t : allowedTypes) {
                        if (t.equalsIgnoreCase(p.getType().trim())) {
                            match = true;
                            break;
                        }
                    }
                    if (!match) return false;
                }
                return true;
            }).collect(java.util.stream.Collectors.toList());
        }

        return applySpecificRenewerFilters(policies, effectiveUser);
    }

    private List<Reminder> applyRenewerFiltersToRemindersForDateRecords(List<Reminder> reminders) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            return reminders;

        String username = auth.getName();
        com.insurance.renewal.entity.User user = userRepository.findByUsername(username).orElse(null);
        com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
        
        if (effectiveUser == null || effectiveUser.getRole() == null || effectiveUser.getRole().contains("ADMIN"))
            return reminders;

        String role = effectiveUser.getRole();
        if ("ROLE_CLAIMS_MANAGER".equals(role) || "ROLE_UNDERWRITING_MANAGER".equals(role) || "ROLE_SALES_MANAGER".equals(role) || "CLAIMS_MANAGER".equals(role) || "UNDERWRITING_MANAGER".equals(role) || "SALES_MANAGER".equals(role)) {
            return reminders.stream().filter(r -> {
                Policy p = r.getPolicy();
                if (p == null) return false;
                if ("ROLE_SALES_MANAGER".equals(role)) {
                    if (effectiveUser.getAssignedRm() != null && !effectiveUser.getAssignedRm().trim().isEmpty() && !effectiveUser.getAssignedRm().equals("null")) {
                        if (p.getRmName() == null || p.getRmName().trim().isEmpty()) return false;
                        String[] allowedRms = effectiveUser.getAssignedRm().split("\\s*,\\s*");
                        boolean match = false;
                        for (String rm : allowedRms) {
                            if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                }
                if (effectiveUser.getAssignedBranch() != null && !effectiveUser.getAssignedBranch().trim().isEmpty() && !effectiveUser.getAssignedBranch().equals("null")) {
                    if (p.getBranch() == null) return false;
                    String[] assignedBranches = effectiveUser.getAssignedBranch().split("\\s*,\\s*");
                    boolean branchMatch = false;
                    for (String b : assignedBranches) {
                        if (b.equalsIgnoreCase(p.getBranch().trim())) {
                            branchMatch = true;
                            break;
                        }
                    }
                    if (!branchMatch) return false;
                }
                if (effectiveUser.getAssignedProductType() != null && !effectiveUser.getAssignedProductType().trim().isEmpty() && !effectiveUser.getAssignedProductType().equals("null")) {
                    if (p.getType() == null) return false;
                    String[] allowedTypes = effectiveUser.getAssignedProductType().split("\\s*,\\s*");
                    boolean match = false;
                    for (String t : allowedTypes) {
                        if (t.equalsIgnoreCase(p.getType().trim())) {
                            match = true;
                            break;
                        }
                    }
                    if (!match) return false;
                }
                return true;
            }).collect(java.util.stream.Collectors.toList());
        }

        return applyRenewerFiltersToReminders(reminders);
    }

    private List<Policy> applySpecificRenewerFilters(List<Policy> policies, com.insurance.renewal.entity.User user) {
        return policies.stream().filter(p -> {
            // Role CLAIMS, SALES, UNDERWRITING Logic
            String role = user.getRole();
            if (role != null) {
                if (role.equals("ROLE_CLAIMS_MANAGER") || role.equals("CLAIMS_MANAGER")) {
                    boolean teamMatch = "CLAIMS".equals(p.getTargetTeam()) || 
                                        (Boolean.TRUE.equals(p.getIsHotSale()) && "SALES".equals(p.getHotSaleSource()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam()));
                    if (!teamMatch) return false;
                    if (user.getAssignedBranch() != null && !user.getAssignedBranch().trim().isEmpty() && !user.getAssignedBranch().equals("null")) {
                        if (p.getBranch() == null) return false;
                        String[] assignedBranches = user.getAssignedBranch().split("\\s*,\\s*");
                        boolean branchMatch = false;
                        for (String b : assignedBranches) {
                            if (b.equalsIgnoreCase(p.getBranch().trim())) {
                                branchMatch = true;
                                break;
                            }
                        }
                        if (!branchMatch) return false;
                    }
                    if (user.getAssignedProductType() != null && !user.getAssignedProductType().trim().isEmpty() && !user.getAssignedProductType().equals("null")) {
                        if (p.getType() == null) return false;
                        String[] allowedTypes = user.getAssignedProductType().split("\\s*,\\s*");
                        boolean match = false;
                        for (String t : allowedTypes) {
                            if (t.equalsIgnoreCase(p.getType().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return true;
                }
                if (role.equals("ROLE_SALES_MANAGER")) {
                    if (!"SALES".equals(p.getTargetTeam()) || "RENEWER".equalsIgnoreCase(p.getTargetTeam())) {
                        return false;
                    }
                    if (user.getAssignedRm() != null && !user.getAssignedRm().trim().isEmpty() && !user.getAssignedRm().equals("null")) {
                        if (p.getRmName() == null || p.getRmName().trim().isEmpty()) return false;
                        String[] allowedRms = user.getAssignedRm().split("\\s*,\\s*");
                        boolean match = false;
                        for (String rm : allowedRms) {
                            if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return true;
                }
                if (role.equals("ROLE_UNDERWRITING_MANAGER") || role.equals("UNDERWRITING_MANAGER")) {
                    boolean teamMatch = "UNDERWRITING".equals(p.getTargetTeam()) || 
                                        (Boolean.TRUE.equals(p.getIsHotSale()) && "SALES".equals(p.getHotSaleSource()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam()));
                    if (!teamMatch) return false;
                    if (user.getAssignedBranch() != null && !user.getAssignedBranch().trim().isEmpty() && !user.getAssignedBranch().equals("null")) {
                        if (p.getBranch() == null) return false;
                        String[] assignedBranches = user.getAssignedBranch().split("\\s*,\\s*");
                        boolean branchMatch = false;
                        for (String b : assignedBranches) {
                            if (b.equalsIgnoreCase(p.getBranch().trim())) {
                                branchMatch = true;
                                break;
                            }
                        }
                        if (!branchMatch) return false;
                    }
                    if (user.getAssignedProductType() != null && !user.getAssignedProductType().trim().isEmpty() && !user.getAssignedProductType().equals("null")) {
                        if (p.getType() == null) return false;
                        String[] allowedTypes = user.getAssignedProductType().split("\\s*,\\s*");
                        boolean match = false;
                        for (String t : allowedTypes) {
                            if (t.equalsIgnoreCase(p.getType().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return true;
                }
                if (role.equals("ROLE_CLAIMS") || role.equals("ROLE_CLAIMS_MEMBER") || role.equals("ROLE_UNDERWRITING") || role.equals("ROLE_UNDERWRITING_MEMBER")) {
                    if (user.getUsername().equals(p.getCurrentAssignee()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam())) return true;
                    if (Boolean.TRUE.equals(p.getIsHotSale()) && "SALES".equals(p.getHotSaleSource()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam())) return true;
                    return false;
                }
                if (role.equals("ROLE_SALES") || role.equals("ROLE_SALES_MEMBER")) {
                    if (!"SALES".equals(p.getTargetTeam()) || "RENEWER".equalsIgnoreCase(p.getTargetTeam())) {
                        return false;
                    }
                    if (user.getAssignedRm() != null && !user.getAssignedRm().trim().isEmpty() && !user.getAssignedRm().equals("null")) {
                        if (p.getRmName() == null || p.getRmName().trim().isEmpty()) return false;
                        String[] allowedRms = user.getAssignedRm().split("\\s*,\\s*");
                        boolean match = false;
                        for (String rm : allowedRms) {
                            if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return user.getUsername().equals(p.getCurrentAssignee());
                }
            }

            // Role RM Logic
            if (user.getRole().contains("RM")) {
                if (user.getAssignedBranch() != null && !user.getAssignedBranch().isEmpty()
                        && !user.getAssignedBranch().equals("null")) {
                    if (p.getBranch() == null) return false;
                    String[] assignedBranches = user.getAssignedBranch().split("\\s*,\\s*");
                    boolean branchMatch = false;
                    for (String b : assignedBranches) {
                        if (b.equalsIgnoreCase(p.getBranch().trim())) {
                            branchMatch = true;
                            break;
                        }
                    }
                    if (!branchMatch) return false;
                }
                if (user.getAssignedRm() != null && !user.getAssignedRm().isEmpty()
                        && !user.getAssignedRm().equals("null")) {
                    if (p.getRmName() == null)
                        return false;
                    String[] allowedRms = user.getAssignedRm().split("\\s*,\\s*");
                    boolean match = false;
                    for (String rm : allowedRms) {
                        if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                            match = true;
                            break;
                        }
                    }
                    if (!match)
                        return false;
                }
                return true;
            }

            // Role POSP Logic
            if (user.getRole() != null && user.getRole().contains("POSP")) {
                if (user.getAssignedPosp() != null && !user.getAssignedPosp().isEmpty() && !user.getAssignedPosp().equals("null")) {
                    if (p.getAssociateName() == null)
                        return false;
                    String[] allowedPosps = user.getAssignedPosp().split("\\s*,\\s*");
                    boolean match = false;
                    for (String posp : allowedPosps) {
                        if (posp.equalsIgnoreCase(p.getAssociateName().trim())) {
                            match = true;
                            break;
                        }
                    }
                    if (!match)
                        return false;
                }
                return true;
            }

            // Role RENEWER Logic
            if (p.getTargetTeam() != null && !p.getTargetTeam().equalsIgnoreCase("RENEWER")) {
                // Policy is routed to another team (CLAIMS, SALES, UNDERWRITING).
                // Keep it visible for the renewer who routed/owns it!
                if (p.getOriginalRenewer() != null && !p.getOriginalRenewer().trim().isEmpty()) {
                    if (user.getUsername().equalsIgnoreCase(p.getOriginalRenewer().trim())) {
                        return true;
                    } else {
                        return false;
                    }
                }
            }
            if (user.getUsername().equals(p.getCurrentAssignee())) {
                return true;
            }
            if (p.getCurrentAssignee() != null && !p.getCurrentAssignee().trim().isEmpty()) {
                Optional<com.insurance.renewal.entity.User> assigneeUser = userRepository.findByUsername(p.getCurrentAssignee());
                if (assigneeUser.isPresent() && !"ROLE_RENEWER".equals(assigneeUser.get().getRole())) {
                    // Leftover assignee from CLAIMS/UNDERWRITING/SALES team; allow criteria matching below
                } else {
                    return false; // Explicitly assigned to someone else
                }
            }

            if (user.getAssignedBranch() != null && !user.getAssignedBranch().isEmpty()
                    && !user.getAssignedBranch().equals("null")) {
                if (p.getBranch() == null) return false;
                String[] assignedBranches = user.getAssignedBranch().split("\\s*,\\s*");
                boolean branchMatch = false;
                for (String branch : assignedBranches) {
                    if (branch.equalsIgnoreCase(p.getBranch())) {
                        branchMatch = true;
                        break;
                    }
                }
                if (!branchMatch) return false;
            }
            if (user.getAssignedCustomers() != null && !user.getAssignedCustomers().isEmpty()
                    && !user.getAssignedCustomers().equals("null")) {
                if (p.getCustomer() == null || p.getCustomer().getFirstName() == null)
                    return false;
                String fullName = p.getCustomer().getFirstName() + " " + p.getCustomer().getLastName();
                String[] allowedCustomers = user.getAssignedCustomers().split("\\s*,\\s*");
                boolean match = false;
                for (String c : allowedCustomers) {
                    if (c.equalsIgnoreCase(fullName.trim())) {
                        match = true;
                        break;
                    }
                }
                if (!match)
                    return false;
            } else if (user.getAssignedProductType() != null && !user.getAssignedProductType().isEmpty()
                    && !user.getAssignedProductType().equals("null")) {
                if (p.getType() == null)
                    return false;
                String[] allowedTypes = user.getAssignedProductType().split("\\s*,\\s*");
                boolean match = false;
                for (String t : allowedTypes) {
                    if (t.equalsIgnoreCase(p.getType())) {
                        match = true;
                        break;
                    }
                }
                if (!match)
                    return false;
            }
            if (user.getAssignedPremiumRange() != null && !user.getAssignedPremiumRange().isEmpty()
                    && !user.getAssignedPremiumRange().equals("null")) {
                double amount = p.getAmount() != null ? p.getAmount().doubleValue() : 0;
                String range = user.getAssignedPremiumRange().trim();
                boolean matchesAnyRange = false;

                if (range.contains("<50,000") && amount < 50000) {
                    matchesAnyRange = true;
                }
                if (range.contains("50,000-1,00,000") && amount >= 50000 && amount <= 100000) {
                    matchesAnyRange = true;
                }
                if (range.contains(">1,00,000") && amount > 100000) {
                    matchesAnyRange = true;
                }

                if (!matchesAnyRange)
                    return false;
            }



            return true;
        }).collect(java.util.stream.Collectors.toList());
    }

    private List<Reminder> applyRenewerFiltersToReminders(List<Reminder> reminders) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            return reminders;

        String username = auth.getName();
        com.insurance.renewal.entity.User user = userRepository.findByUsername(username).orElse(null);
        com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);

        if (effectiveUser == null || effectiveUser.getRole() == null || effectiveUser.getRole().contains("ADMIN"))
            return reminders; // ADMIN sees everything

        return reminders.stream().filter(r -> {
            Policy p = r.getPolicy();
            if (p == null)
                return false;

            // Role CLAIMS, SALES, UNDERWRITING Logic
            String role = effectiveUser.getRole();
            if (role != null) {
                if (role.equals("ROLE_CLAIMS_MANAGER") || role.equals("CLAIMS_MANAGER")) {
                    boolean teamMatch = "CLAIMS".equals(p.getTargetTeam()) || 
                                        (Boolean.TRUE.equals(p.getIsHotSale()) && "SALES".equals(p.getHotSaleSource()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam()));
                    if (!teamMatch) return false;
                    if (effectiveUser.getAssignedBranch() != null && !effectiveUser.getAssignedBranch().trim().isEmpty() && !effectiveUser.getAssignedBranch().equals("null")) {
                        if (p.getBranch() == null) return false;
                        String[] assignedBranches = effectiveUser.getAssignedBranch().split("\\s*,\\s*");
                        boolean branchMatch = false;
                        for (String b : assignedBranches) {
                            if (b.equalsIgnoreCase(p.getBranch().trim())) {
                                branchMatch = true;
                                break;
                            }
                        }
                        if (!branchMatch) return false;
                    }
                    if (effectiveUser.getAssignedProductType() != null && !effectiveUser.getAssignedProductType().trim().isEmpty() && !effectiveUser.getAssignedProductType().equals("null")) {
                        if (p.getType() == null) return false;
                        String[] allowedTypes = effectiveUser.getAssignedProductType().split("\\s*,\\s*");
                        boolean match = false;
                        for (String t : allowedTypes) {
                            if (t.equalsIgnoreCase(p.getType().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return true;
                }
                if (role.equals("ROLE_SALES_MANAGER")) {
                    if (!"SALES".equals(p.getTargetTeam()) || "RENEWER".equalsIgnoreCase(p.getTargetTeam())) {
                        return false;
                    }
                    if (effectiveUser.getAssignedRm() != null && !effectiveUser.getAssignedRm().trim().isEmpty() && !effectiveUser.getAssignedRm().equals("null")) {
                        if (p.getRmName() == null || p.getRmName().trim().isEmpty()) return false;
                        String[] allowedRms = effectiveUser.getAssignedRm().split("\\s*,\\s*");
                        boolean match = false;
                        for (String rm : allowedRms) {
                            if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return true;
                }
                if (role.equals("ROLE_UNDERWRITING_MANAGER") || role.equals("UNDERWRITING_MANAGER")) {
                    boolean teamMatch = "UNDERWRITING".equals(p.getTargetTeam()) || 
                                        (Boolean.TRUE.equals(p.getIsHotSale()) && "SALES".equals(p.getHotSaleSource()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam()));
                    if (!teamMatch) return false;
                    if (effectiveUser.getAssignedBranch() != null && !effectiveUser.getAssignedBranch().trim().isEmpty() && !effectiveUser.getAssignedBranch().equals("null")) {
                        if (p.getBranch() == null) return false;
                        String[] assignedBranches = effectiveUser.getAssignedBranch().split("\\s*,\\s*");
                        boolean branchMatch = false;
                        for (String b : assignedBranches) {
                            if (b.equalsIgnoreCase(p.getBranch().trim())) {
                                branchMatch = true;
                                break;
                            }
                        }
                        if (!branchMatch) return false;
                    }
                    if (effectiveUser.getAssignedProductType() != null && !effectiveUser.getAssignedProductType().trim().isEmpty() && !effectiveUser.getAssignedProductType().equals("null")) {
                        if (p.getType() == null) return false;
                        String[] allowedTypes = effectiveUser.getAssignedProductType().split("\\s*,\\s*");
                        boolean match = false;
                        for (String t : allowedTypes) {
                            if (t.equalsIgnoreCase(p.getType().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return true;
                }
                if (role.equals("ROLE_CLAIMS") || role.equals("ROLE_CLAIMS_MEMBER") || role.equals("ROLE_UNDERWRITING") || role.equals("ROLE_UNDERWRITING_MEMBER")) {
                    if (effectiveUser.getUsername().equals(p.getCurrentAssignee()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam())) return true;
                    if (Boolean.TRUE.equals(p.getIsHotSale()) && "SALES".equals(p.getHotSaleSource()) && !"RENEWER".equalsIgnoreCase(p.getTargetTeam())) return true;
                    return false;
                }
                if (role.equals("ROLE_SALES") || role.equals("ROLE_SALES_MEMBER")) {
                    if (!"SALES".equals(p.getTargetTeam()) || "RENEWER".equalsIgnoreCase(p.getTargetTeam())) {
                        return false;
                    }
                    if (effectiveUser.getAssignedRm() != null && !effectiveUser.getAssignedRm().trim().isEmpty() && !effectiveUser.getAssignedRm().equals("null")) {
                        if (p.getRmName() == null || p.getRmName().trim().isEmpty()) return false;
                        String[] allowedRms = effectiveUser.getAssignedRm().split("\\s*,\\s*");
                        boolean match = false;
                        for (String rm : allowedRms) {
                            if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                                match = true;
                                break;
                            }
                        }
                        if (!match) return false;
                    }
                    return effectiveUser.getUsername().equals(p.getCurrentAssignee());
                }
            }

            // Role RM Logic
            if (effectiveUser.getRole().contains("RM")) {
                if (effectiveUser.getAssignedBranch() != null && !effectiveUser.getAssignedBranch().isEmpty()
                        && !effectiveUser.getAssignedBranch().equals("null")) {
                    if (p.getBranch() == null) return false;
                    String[] assignedBranches = effectiveUser.getAssignedBranch().split("\\s*,\\s*");
                    boolean branchMatch = false;
                    for (String branch : assignedBranches) {
                        if (branch.equalsIgnoreCase(p.getBranch())) {
                            branchMatch = true;
                            break;
                        }
                    }
                    if (!branchMatch) return false;
                }
                if (effectiveUser.getAssignedRm() != null && !effectiveUser.getAssignedRm().isEmpty()
                        && !effectiveUser.getAssignedRm().equals("null")) {
                    if (p.getRmName() == null)
                        return false;
                    String[] allowedRms = effectiveUser.getAssignedRm().split("\\s*,\\s*");
                    boolean match = false;
                    for (String rm : allowedRms) {
                        if (rm.equalsIgnoreCase(p.getRmName().trim())) {
                            match = true;
                            break;
                        }
                    }
                    if (!match)
                        return false;
                }
                return true;
            }

            // Role POSP Logic
            if (effectiveUser.getRole() != null && effectiveUser.getRole().contains("POSP")) {
                if (effectiveUser.getAssignedPosp() != null && !effectiveUser.getAssignedPosp().isEmpty() && !effectiveUser.getAssignedPosp().equals("null")) {
                    if (p.getAssociateName() == null) return false;
                    String[] allowedPosps = effectiveUser.getAssignedPosp().split("\\s*,\\s*");
                    boolean match = false;
                    for (String posp : allowedPosps) {
                        if (posp.equalsIgnoreCase(p.getAssociateName().trim())) {
                            match = true;
                            break;
                        }
                    }
                    if (!match) return false;
                }
                return true;
            }

            // Role RENEWER Logic
            if (p.getTargetTeam() != null && !p.getTargetTeam().equalsIgnoreCase("RENEWER")) {
                // Policy is routed to another team (CLAIMS, SALES, UNDERWRITING).
                // Keep it visible for the renewer who routed/owns it!
                if (p.getOriginalRenewer() != null && !p.getOriginalRenewer().trim().isEmpty()) {
                    if (effectiveUser.getUsername().equalsIgnoreCase(p.getOriginalRenewer().trim())) {
                        return true;
                    } else {
                        return false;
                    }
                }
            }
            if (effectiveUser.getUsername().equals(p.getCurrentAssignee())) {
                return true;
            }
            if (p.getCurrentAssignee() != null && !p.getCurrentAssignee().trim().isEmpty()) {
                Optional<com.insurance.renewal.entity.User> assigneeUser = userRepository.findByUsername(p.getCurrentAssignee());
                if (assigneeUser.isPresent() && !"ROLE_RENEWER".equals(assigneeUser.get().getRole())) {
                    // Leftover assignee from CLAIMS/UNDERWRITING/SALES team; allow criteria matching below
                } else {
                    return false; // Explicitly assigned to someone else
                }
            }

            if (effectiveUser.getAssignedBranch() != null && !effectiveUser.getAssignedBranch().isEmpty()
                    && !effectiveUser.getAssignedBranch().equals("null")) {
                if (p.getBranch() == null) return false;
                String[] assignedBranches = effectiveUser.getAssignedBranch().split("\\s*,\\s*");
                boolean branchMatch = false;
                for (String branch : assignedBranches) {
                    if (branch.equalsIgnoreCase(p.getBranch())) {
                        branchMatch = true;
                        break;
                    }
                }
                if (!branchMatch) return false;
            }
            if (effectiveUser.getAssignedCustomers() != null && !effectiveUser.getAssignedCustomers().isEmpty()
                    && !effectiveUser.getAssignedCustomers().equals("null")) {
                if (p.getCustomer() == null || p.getCustomer().getFirstName() == null)
                    return false;
                String fullName = p.getCustomer().getFirstName() + " " + p.getCustomer().getLastName();
                String[] allowedCustomers = effectiveUser.getAssignedCustomers().split("\\s*,\\s*");
                boolean match = false;
                for (String c : allowedCustomers) {
                    if (c.equalsIgnoreCase(fullName.trim())) {
                        match = true;
                        break;
                    }
                }
                if (!match)
                    return false;
            } else if (effectiveUser.getAssignedProductType() != null && !effectiveUser.getAssignedProductType().isEmpty()
                    && !effectiveUser.getAssignedProductType().equals("null")) {
                if (p.getType() == null)
                    return false;
                String[] allowedTypes = effectiveUser.getAssignedProductType().split("\\s*,\\s*");
                boolean match = false;
                for (String t : allowedTypes) {
                    if (t.equalsIgnoreCase(p.getType())) {
                        match = true;
                        break;
                    }
                }
                if (!match)
                    return false;
            }
            if (effectiveUser.getAssignedPremiumRange() != null && !effectiveUser.getAssignedPremiumRange().isEmpty()
                    && !effectiveUser.getAssignedPremiumRange().equals("null")) {
                double amount = p.getAmount() != null ? p.getAmount().doubleValue() : 0;
                String range = effectiveUser.getAssignedPremiumRange().trim();
                boolean matchesAnyRange = false;

                if (range.contains("<50,000") && amount < 50000) {
                    matchesAnyRange = true;
                }
                if (range.contains("50,000-1,00,000") && amount >= 50000 && amount <= 100000) {
                    matchesAnyRange = true;
                }
                if (range.contains(">1,00,000") && amount > 100000) {
                    matchesAnyRange = true;
                }

                if (!matchesAnyRange)
                    return false;
            }



            return true;
        }).collect(java.util.stream.Collectors.toList());
    }

    // Get policies expiring in exactly 'days' from now
    // If days is negative, it means expired 'days' ago
    public List<Policy> getPoliciesForTimeline(int days, String branch, String sourceTeam) {
        final String effectiveBranch = ("null".equalsIgnoreCase(branch) || "all".equalsIgnoreCase(branch)) ? null : (branch != null && !branch.trim().isEmpty() ? branch.trim() : null);
        LocalDate targetDate = LocalDate.now().plusDays(days);
        
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        String role = null;
        if (auth != null && auth.isAuthenticated()) {
            com.insurance.renewal.entity.User user = userRepository.findByUsername(auth.getName()).orElse(null);
            com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
            role = effectiveUser != null ? effectiveUser.getRole() : null;
        }
            
        boolean isTeam = role != null && (role.contains("CLAIMS") || role.contains("SALES") || role.contains("UNDERWRITING"));
        boolean isReturnsView = sourceTeam != null && !sourceTeam.trim().isEmpty() && !sourceTeam.equals("null");

        if (isTeam) {
            List<Policy> teamPolicies = policyRepository.findPoliciesByRoutedAt(targetDate);
            return applyRenewerFilters(teamPolicies);
        }

        List<Policy> policies;
        if (isReturnsView) {
            if (days == 600) {
                policies = policyRepository.findAllReturnedToRenewerPolicies(sourceTeam.toUpperCase(), effectiveBranch);
            } else {
                policies = policyRepository.findPoliciesByRoutedAt(targetDate);
            }
            policies = policies.stream()
                .filter(p -> ("RENEWER".equalsIgnoreCase(p.getTargetTeam()) || p.getTargetTeam() == null))
                .filter(p -> sourceTeam.equalsIgnoreCase(p.getLastRoutedFrom()))
                .filter(p -> !"PENDING_ISSUANCE".equalsIgnoreCase(p.getStatus()))
                .filter(p -> {
                    if (p.getReminder() != null) {
                        String outcome = p.getReminder().getLastCallOutcome();
                        if (outcome != null) {
                            outcome = outcome.toLowerCase();
                            if (outcome.equals("pending issuance") || outcome.equals("renewed") || outcome.equals("externally renewed")) {
                                return false;
                            }
                        }
                    }
                    return true;
                })
                .collect(java.util.stream.Collectors.toList());
            if (effectiveBranch != null && !effectiveBranch.trim().isEmpty() && !"null".equalsIgnoreCase(effectiveBranch)) {
                policies = policies.stream().filter(p -> effectiveBranch.equalsIgnoreCase(p.getBranch())).collect(java.util.stream.Collectors.toList());
            }
            return applyReturnsRenewerFilters(policies);
        } else {
            // Use the new method that excludes policies with future follow-ups
            policies = policyRepository.findAdminPoliciesForTimeline(targetDate, effectiveBranch);
            return applyRenewerFilters(policies);
        }
    }

    public List<Policy> getHighValueDeals(String branch) {
        LocalDate today = LocalDate.now();
        LocalDate nextMonth = today.plusDays(30);
        
        List<Policy> upcomingPolicies = policyRepository.findAllPoliciesForTargetDateRange(today, nextMonth, branch);
        
        return applyRenewerFilters(upcomingPolicies);
    }

    public List<Policy> getReturnedToRenewerPolicies() {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            return new java.util.ArrayList<>();

        com.insurance.renewal.entity.User user = userRepository.findByUsername(auth.getName()).orElse(null);
        com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
        if (effectiveUser == null || effectiveUser.getRole() == null)
            return new java.util.ArrayList<>();

        String role = effectiveUser.getRole();
        String team = null;
        if (role.contains("CLAIMS")) team = "CLAIMS";
        else if (role.contains("SALES")) team = "SALES";
        else if (role.contains("UNDERWRITING")) team = "UNDERWRITING";

        if (team == null) return new java.util.ArrayList<>();

        LocalDate today = LocalDate.now();
        LocalDate startDate = today.minusDays(75);

        List<Policy> returned = policyRepository.findReturnedToRenewerPolicies(team, startDate, today);
        if (effectiveUser.getAssignedRm() != null && !effectiveUser.getAssignedRm().trim().isEmpty() && !effectiveUser.getAssignedRm().equals("null")) {
            String[] allowedRms = effectiveUser.getAssignedRm().split("\\s*,\\s*");
            returned = returned.stream().filter(p -> {
                if (p.getRmName() == null || p.getRmName().trim().isEmpty()) return false;
                for (String rm : allowedRms) {
                    if (rm.equalsIgnoreCase(p.getRmName().trim())) return true;
                }
                return false;
            }).collect(java.util.stream.Collectors.toList());
        }
        return returned;
    }

    public List<Policy> getFollowUpsForTimeline(int days, String branch, String sourceTeam) {
        if (days == 600 && sourceTeam != null && !sourceTeam.trim().isEmpty() && !"null".equals(sourceTeam)) {
            LocalDate today = LocalDate.now();
            List<Reminder> reminders = applyRenewerFiltersToReminders(
                    reminderRepository.findPendingFollowUpsUpTo(today.plusDays(60).atTime(23, 59, 59), branch));
            List<Policy> policies = reminders.stream()
                    .filter(reminder -> reminder.getPolicy() != null)
                    .map(reminder -> {
                        Policy policy = reminder.getPolicy();
                        policy.setReminder(reminder);
                        return policy;
                    })
                    .filter(p -> ("RENEWER".equalsIgnoreCase(p.getTargetTeam()) || p.getTargetTeam() == null))
                    .filter(p -> sourceTeam.equalsIgnoreCase(p.getLastRoutedFrom()))
                    .collect(java.util.stream.Collectors.toList());
            return applyReturnsRenewerFilters(policies);
        }

        LocalDate targetDate = LocalDate.now().plusDays(days);
        List<Reminder> reminders = applyRenewerFiltersToReminders(
                reminderRepository.findByFollowUpDateBetweenWithValidPolicy(targetDate.atStartOfDay(), targetDate.atTime(23, 59, 59), branch));
        
        List<Policy> policies = reminders.stream()
                .filter(reminder -> reminder.getPolicy() != null)
                .map(reminder -> {
                    Policy policy = reminder.getPolicy();
                    policy.setReminder(reminder);
                    return policy;
                })
                .collect(java.util.stream.Collectors.toList());

        if (sourceTeam != null && !sourceTeam.trim().isEmpty() && !sourceTeam.equals("null")) {
            policies = policies.stream()
                .filter(p -> ("RENEWER".equalsIgnoreCase(p.getTargetTeam()) || p.getTargetTeam() == null))
                .filter(p -> sourceTeam.equalsIgnoreCase(p.getLastRoutedFrom()))
                .collect(java.util.stream.Collectors.toList());
            return applyReturnsRenewerFilters(policies);
        }

        return policies;
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public Map<String, Object> getAdminStats(String branch) {
        if ("null".equals(branch)) branch = null;
        Map<String, Object> stats = new HashMap<>();

        long totalPolicies;
        long totalReminders;

        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        String username = auth != null && auth.isAuthenticated() ? auth.getName() : null;
        com.insurance.renewal.entity.User user = username != null ? userRepository.findByUsername(username).orElse(null) : null;
        boolean isRmOrRenewerOrPosp = user != null && user.getRole() != null && (user.getRole().contains("RM") || user.getRole().contains("RENEWER") || user.getRole().contains("POSP"));

        if (isRmOrRenewerOrPosp) {
            if (user.getRole().contains("RM")) {
                List<String> assignedRms = null;
                if (user.getAssignedRm() != null && !user.getAssignedRm().trim().isEmpty() && !user.getAssignedRm().equals("null")) {
                    assignedRms = java.util.Arrays.stream(user.getAssignedRm().split(","))
                            .map(String::trim)
                            .map(String::toLowerCase)
                            .collect(java.util.stream.Collectors.toList());
                }

                if (assignedRms != null && !assignedRms.isEmpty()) {
                    if (branch != null && !branch.trim().isEmpty()) {
                        totalPolicies = policyRepository.countByBranchAndRmNamesIgnoreCase(branch, assignedRms);
                        totalReminders = reminderRepository.countByReminderStatusAndBranchAndRmNamesIgnoreCase("PENDING", branch, assignedRms);
                    } else {
                        totalPolicies = policyRepository.countByRmNamesIgnoreCase(assignedRms);
                        totalReminders = reminderRepository.countByReminderStatusAndRmNamesIgnoreCase("PENDING", assignedRms);
                    }
                } else {
                    totalPolicies = 0;
                    totalReminders = 0;
                }
            } else if (user.getRole().contains("POSP")) {
                List<String> assignedPosps = null;
                if (user.getAssignedPosp() != null && !user.getAssignedPosp().trim().isEmpty() && !user.getAssignedPosp().equals("null")) {
                    assignedPosps = java.util.Arrays.stream(user.getAssignedPosp().split(","))
                            .map(String::trim)
                            .map(String::toLowerCase)
                            .collect(java.util.stream.Collectors.toList());
                }
                
                if (assignedPosps != null && !assignedPosps.isEmpty()) {
                    if (branch != null && !branch.trim().isEmpty()) {
                        totalPolicies = policyRepository.countByBranchAndAssociateNamesIgnoreCase(branch, assignedPosps);
                        totalReminders = reminderRepository.countByReminderStatusAndBranchAndAssociateNamesIgnoreCase("PENDING", branch, assignedPosps);
                    } else {
                        totalPolicies = policyRepository.countByAssociateNamesIgnoreCase(assignedPosps);
                        totalReminders = reminderRepository.countByReminderStatusAndAssociateNamesIgnoreCase("PENDING", assignedPosps);
                    }
                } else {
                    totalPolicies = 0;
                    totalReminders = 0;
                }
            } else {
                List<Policy> allPols = (branch != null && !branch.trim().isEmpty()) ? policyRepository.findByBranchIgnoreCase(branch) : policyRepository.findAll();
                totalPolicies = applyRenewerFilters(allPols).size();
                
                List<Reminder> pendingRems = (branch != null && !branch.trim().isEmpty()) ? reminderRepository.findByReminderStatusAndBranchIgnoreCase("PENDING", branch) : reminderRepository.findByReminderStatusIgnoreCase("PENDING");
                totalReminders = applyRenewerFiltersToReminders(pendingRems).size();
            }
        } else {
            if (branch != null && !branch.trim().isEmpty()) {
                // Use efficient DB counting instead of fetching all entities into memory
                totalPolicies = policyRepository.countByBranchIgnoreCase(branch);
                totalReminders = reminderRepository.countByReminderStatusAndBranchIgnoreCase("PENDING", branch);
            } else {
                totalPolicies = policyRepository.count();
                totalReminders = reminderRepository.countByReminderStatusIgnoreCase("PENDING");
            }
        }

        // Today's Work Count needs to match the exact same logic as the Action Required
        // Progress Bar
        Map<String, Integer> progress = getTodaysWorkProgress(branch, null);
        long startCount = progress.get("remaining");

        stats.put("totalPolicies", totalPolicies);
        stats.put("totalReminders", totalReminders);
        stats.put("todaysWorkCount", startCount);

        return stats;
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public Map<Integer, Long> getTimelineCounts(String branch, String sourceTeam) {
        final String effectiveBranch = ("null".equalsIgnoreCase(branch) || "all".equalsIgnoreCase(branch)) ? null : (branch != null && !branch.trim().isEmpty() ? branch.trim() : null);
        Map<Integer, Long> counts = new HashMap<>();
        LocalDate today = LocalDate.now();

        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        String role = null;
        if (auth != null && auth.isAuthenticated()) {
            com.insurance.renewal.entity.User user = userRepository.findByUsername(auth.getName()).orElse(null);
            com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
            role = effectiveUser != null ? effectiveUser.getRole() : null;
        }
            
        boolean isTeam = role != null && (role.contains("CLAIMS") || role.contains("SALES") || role.contains("UNDERWRITING"));

        boolean isReturnsView = sourceTeam != null && !sourceTeam.trim().isEmpty() && !sourceTeam.equals("null");

        List<Integer> specificDays = (isTeam || isReturnsView) ? 
            Arrays.asList(0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14) :
            Arrays.asList(75, 60, 45, 30, 15, 7, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14, -15, -30, -45, -60, -75);

        if (isTeam || isReturnsView) {
            // Map the specific days to LocalDates
            List<LocalDate> targetDates = specificDays.stream()
                    .map(offset -> today.plusDays(offset))
                    .collect(java.util.stream.Collectors.toList());

            // Fetch ONLY the policies routed on these specific days
            List<Policy> allRoutedPolicies = policyRepository.findPoliciesByRoutedAtIn(targetDates);
            List<Policy> filteredTeamPolicies;

            if (isReturnsView) {
                filteredTeamPolicies = allRoutedPolicies.stream()
                        .filter(p -> ("RENEWER".equalsIgnoreCase(p.getTargetTeam()) || p.getTargetTeam() == null))
                        .filter(p -> sourceTeam.equalsIgnoreCase(p.getLastRoutedFrom()))
                        .filter(p -> !"PENDING_ISSUANCE".equalsIgnoreCase(p.getStatus()))
                        .filter(p -> {
                            if (p.getReminder() != null) {
                                String outcome = p.getReminder().getLastCallOutcome();
                                if (outcome != null) {
                                    outcome = outcome.toLowerCase();
                                    if (outcome.equals("pending issuance") || outcome.equals("renewed") || outcome.equals("externally renewed")) return false;
                                }
                            }
                            return true;
                        })
                        .collect(java.util.stream.Collectors.toList());
                if (effectiveBranch != null && !effectiveBranch.trim().isEmpty() && !"null".equalsIgnoreCase(effectiveBranch)) {
                    filteredTeamPolicies = filteredTeamPolicies.stream().filter(p -> effectiveBranch.equalsIgnoreCase(p.getBranch())).collect(java.util.stream.Collectors.toList());
                }
                filteredTeamPolicies = applyReturnsRenewerFilters(filteredTeamPolicies);

                for (Integer offset : specificDays) {
                    LocalDate targetDate = today.plusDays(offset);
                    long count = filteredTeamPolicies.stream()
                            .filter(p -> targetDate.equals(p.getRoutedAt()))
                            .count();
                    counts.put(offset, count);
                }

                // ALSO calculate total returned policies count for 600 ("All Returned Tasks")
                List<Policy> allReturned = policyRepository.findAllReturnedToRenewerPolicies(sourceTeam.toUpperCase(), effectiveBranch);
                allReturned = allReturned.stream()
                        .filter(p -> ("RENEWER".equalsIgnoreCase(p.getTargetTeam()) || p.getTargetTeam() == null))
                        .filter(p -> sourceTeam.equalsIgnoreCase(p.getLastRoutedFrom()))
                        .filter(p -> !"PENDING_ISSUANCE".equalsIgnoreCase(p.getStatus()))
                        .filter(p -> {
                            if (p.getReminder() != null) {
                                String outcome = p.getReminder().getLastCallOutcome();
                                if (outcome != null) {
                                    outcome = outcome.toLowerCase();
                                    if (outcome.equals("pending issuance") || outcome.equals("renewed") || outcome.equals("externally renewed")) return false;
                                }
                            }
                            return true;
                        })
                        .collect(java.util.stream.Collectors.toList());
                if (effectiveBranch != null && !effectiveBranch.trim().isEmpty() && !"null".equalsIgnoreCase(effectiveBranch)) {
                    allReturned = allReturned.stream().filter(p -> effectiveBranch.equalsIgnoreCase(p.getBranch())).collect(java.util.stream.Collectors.toList());
                }
                allReturned = applyReturnsRenewerFilters(allReturned);
                counts.put(600, (long) allReturned.size());
            } else {
                filteredTeamPolicies = applyRenewerFilters(allRoutedPolicies);
                for (Integer offset : specificDays) {
                    LocalDate targetDate = today.plusDays(offset);
                    long count = filteredTeamPolicies.stream()
                            .filter(p -> targetDate.equals(p.getRoutedAt()))
                            .count();
                    counts.put(offset, count);
                }
            }
        } else {
            for (Integer offset : specificDays) {
                LocalDate targetDate = today.plusDays(offset);
                List<Policy> expiringPolicies = applyRenewerFilters(
                        policyRepository.findAdminPoliciesForTimeline(targetDate, effectiveBranch));
                
                long expiringCount = expiringPolicies.size();

                List<Reminder> scheduledReminders = applyRenewerFiltersToReminders(
                        reminderRepository.findByFollowUpDateBetweenWithValidPolicy(
                                targetDate.atStartOfDay(),
                                targetDate.atTime(23, 59, 59),
                                effectiveBranch));
                
                long followUpCount = scheduledReminders.size();

                counts.put(offset, expiringCount + followUpCount);
            }
        }
        return counts;
    }

    @org.springframework.transaction.annotation.Transactional
    public Policy createPolicy(Policy policy, String agentName) {
        if (policy.getStatus() == null) {
            policy.setStatus("ACTIVE");
        }
        if (policy.getBusinessType() == null || policy.getBusinessType().trim().isEmpty()) {
            policy.setBusinessType("Fresh");
        }
        if (policy.getExpiryDate() == null && policy.getPolicyEndDate() != null) {
            policy.setExpiryDate(policy.getPolicyEndDate());
        }
        if ((policy.getAssociateName() == null || policy.getAssociateName().trim().isEmpty()) && policy.getPospName() != null) {
            policy.setAssociateName(policy.getPospName());
        } else if ((policy.getPospName() == null || policy.getPospName().trim().isEmpty()) && policy.getAssociateName() != null) {
            policy.setPospName(policy.getAssociateName());
        }

        // Handle Customer: Check if exists by id, email, or full name to reuse customer & code
        Customer customer = policy.getCustomer();
        if (customer != null) {
            Customer existingCustomer = null;
            if (customer.getId() != null) {
                existingCustomer = customerRepository.findById(customer.getId()).orElse(null);
            }
            if (existingCustomer == null && customer.getEmail() != null && !customer.getEmail().trim().isEmpty()) {
                existingCustomer = customerRepository.findByEmail(customer.getEmail().trim()).orElse(null);
            }
            if (existingCustomer == null && customer.getFirstName() != null) {
                String fullName = (customer.getFirstName() + " " + (customer.getLastName() != null ? customer.getLastName() : "")).trim();
                String existingCode = customerRepository.findCustomerCodeByName(fullName);
                if (existingCode != null && !existingCode.isEmpty()) {
                    existingCustomer = customerRepository.findByCustomerCode(existingCode).orElse(null);
                }
            }

            if (existingCustomer != null) {
                // Update customer details if provided
                if (customer.getFirstName() != null && !customer.getFirstName().trim().isEmpty()) existingCustomer.setFirstName(customer.getFirstName());
                if (customer.getLastName() != null && !customer.getLastName().trim().isEmpty()) existingCustomer.setLastName(customer.getLastName());
                if (customer.getPhone() != null && !customer.getPhone().trim().isEmpty()) existingCustomer.setPhone(customer.getPhone());
                if (customer.getDob() != null) existingCustomer.setDob(customer.getDob());
                if (customer.getGender() != null) existingCustomer.setGender(customer.getGender());
                if (customer.getAddress() != null) existingCustomer.setAddress(customer.getAddress());
                if (customer.getCity() != null) existingCustomer.setCity(customer.getCity());
                if (customer.getState() != null) existingCustomer.setState(customer.getState());
                if (customer.getPincode() != null) existingCustomer.setPincode(customer.getPincode());
                if (customer.getPanNumber() != null) existingCustomer.setPanNumber(customer.getPanNumber());
                if (customer.getBillingFrequency() != null) existingCustomer.setBillingFrequency(customer.getBillingFrequency());
                
                // Ensure customer code exists
                if (existingCustomer.getCustomerCode() == null || existingCustomer.getCustomerCode().trim().isEmpty() || !existingCustomer.getCustomerCode().startsWith("SIIBPL")) {
                    String fullName = ((existingCustomer.getFirstName() != null ? existingCustomer.getFirstName() : "") + " " + (existingCustomer.getLastName() != null ? existingCustomer.getLastName() : "")).trim();
                    existingCustomer.setCustomerCode(customerCodeService.resolveOrGenerateCode(null, fullName));
                }
                customerRepository.save(existingCustomer);
                policy.setCustomer(existingCustomer);
                if (policy.getMasterClient() != null && !policy.getMasterClient().trim().isEmpty()) {
                    String fullName = ((existingCustomer.getFirstName() != null ? existingCustomer.getFirstName() : "") + " " + (existingCustomer.getLastName() != null ? existingCustomer.getLastName() : "")).trim();
                    policy.setCustomerCode(customerCodeService.resolveOrGenerateCode(policy.getMasterClient(), fullName));
                } else {
                    policy.setCustomerCode(existingCustomer.getCustomerCode());
                }
            } else {
                // New Customer: assign customer code if not provided
                String fullName = ((customer.getFirstName() != null ? customer.getFirstName() : "") + " " + (customer.getLastName() != null ? customer.getLastName() : "")).trim();
                if (customer.getCustomerCode() == null || customer.getCustomerCode().trim().isEmpty() || !customer.getCustomerCode().startsWith("SIIBPL")) {
                    customer.setCustomerCode(customerCodeService.resolveOrGenerateCode(null, fullName));
                }
                if (policy.getMasterClient() != null && !policy.getMasterClient().trim().isEmpty()) {
                    policy.setCustomerCode(customerCodeService.resolveOrGenerateCode(policy.getMasterClient(), fullName));
                } else {
                    policy.setCustomerCode(customer.getCustomerCode());
                }
            }
        }

        // Check if policy number already exists (overwrite if already present)
        if (policy.getPolicyNumber() != null && !policy.getPolicyNumber().trim().isEmpty()) {
            java.util.Optional<Policy> existingPolicyOpt = policyRepository.findByPolicyNumber(policy.getPolicyNumber().trim());
            if (existingPolicyOpt.isPresent()) {
                Policy existing = existingPolicyOpt.get();
                policy.setId(existing.getId());
            }
        }

        Policy savedPolicy = policyRepository.save(policy);

        // Ensure default reminder
        Reminder reminder = reminderRepository.findByPolicyId(savedPolicy.getId()).orElse(null);
        if (reminder == null) {
            reminder = new Reminder();
            reminder.setPolicy(savedPolicy);
            reminder.setReminderStatus("PENDING");
            reminder.setLastCallOutcome("Pending");
            reminder.setLastUpdatedBy(agentName != null ? agentName : "System");
            reminder.setLastReminderSentAt(null);
            reminderRepository.save(reminder);
        }

        savedPolicy.setReminder(reminder);
        return savedPolicy;
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public List<Map<String, Object>> searchCustomerForRenewal(String query) {
        if (query == null || query.trim().isEmpty()) {
            return java.util.Collections.emptyList();
        }
        String cleanQuery = query.trim();

        // 1. Search customers by customer code, name, phone, email
        List<Customer> customers = customerRepository.searchCustomers(cleanQuery);

        // 2. Search customers by policy number match
        List<Customer> customersByPolicy = policyRepository.findCustomersByPolicyNumberSearch(cleanQuery);

        // Deduplicate customers by ID preserving order
        Map<Long, Customer> dedupMap = new java.util.LinkedHashMap<>();
        for (Customer c : customers) {
            if (c != null && c.getId() != null) {
                dedupMap.put(c.getId(), c);
            }
        }
        for (Customer c : customersByPolicy) {
            if (c != null && c.getId() != null) {
                dedupMap.putIfAbsent(c.getId(), c);
            }
        }

        // Limit results to 25 customers to keep response fast
        List<Map<String, Object>> result = new java.util.ArrayList<>();
        int count = 0;
        for (Customer customer : dedupMap.values()) {
            if (count++ >= 25) break;

            Map<String, Object> cMap = new java.util.LinkedHashMap<>();
            cMap.put("id", customer.getId());
            cMap.put("customerCode", customer.getCustomerCode());
            cMap.put("firstName", customer.getFirstName());
            cMap.put("lastName", customer.getLastName());
            String fullName = ((customer.getFirstName() != null ? customer.getFirstName() : "") + " " +
                               (customer.getLastName() != null ? customer.getLastName() : "")).trim();
            cMap.put("fullName", fullName);
            cMap.put("phone", customer.getPhone());
            cMap.put("email", customer.getEmail());
            cMap.put("gender", customer.getGender());
            cMap.put("dob", customer.getDob());
            cMap.put("address", customer.getAddress());
            cMap.put("city", customer.getCity());
            cMap.put("state", customer.getState());
            cMap.put("pincode", customer.getPincode());
            cMap.put("panNumber", customer.getPanNumber());
            cMap.put("billingFrequency", customer.getBillingFrequency());

            // Fetch customer policies
            List<Policy> policies = policyRepository.findPoliciesByCustomerId(customer.getId());
            Map<Long, Long> endorsementCountMap = new HashMap<>();
            if (!policies.isEmpty()) {
                List<Long> pIds = new java.util.ArrayList<>();
                for (Policy p : policies) {
                    if (p.getId() != null) pIds.add(p.getId());
                }
                if (!pIds.isEmpty()) {
                    try {
                        for (Object[] row : policyEndorsementRepository.countByPolicyIdIn(pIds)) {
                            if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                                endorsementCountMap.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
                            }
                        }
                    } catch (Exception ignored) {}
                }
            }
            List<Map<String, Object>> policySummaries = new java.util.ArrayList<>();
            for (Policy p : policies) {
                Map<String, Object> pMap = new java.util.LinkedHashMap<>();
                pMap.put("id", p.getId());
                pMap.put("policyNumber", p.getPolicyNumber());
                pMap.put("applicationNumber", p.getApplicationNumber());
                pMap.put("type", p.getType());
                pMap.put("insuranceName", p.getInsuranceName());
                pMap.put("productName", p.getProductName());
                pMap.put("duePremium", p.getDuePremium());
                pMap.put("amount", p.getAmount());
                pMap.put("policyStartDate", p.getPolicyStartDate());
                pMap.put("policyEndDate", p.getPolicyEndDate());
                pMap.put("expiryDate", p.getExpiryDate());
                pMap.put("status", p.getStatus());
                pMap.put("branch", p.getBranch());
                pMap.put("rmName", p.getRmName());
                pMap.put("associateName", p.getAssociateName());
                pMap.put("pospName", p.getPospName());
                pMap.put("vehicleRegNo", p.getVehicleRegNo());
                pMap.put("vehicleModel", p.getVehicleModel());
                pMap.put("businessType", p.getBusinessType());
                pMap.put("endorsementCount", endorsementCountMap.getOrDefault(p.getId(), 0L));
                policySummaries.add(pMap);
            }
            cMap.put("policies", policySummaries);
            cMap.put("policyCount", policySummaries.size());
            result.add(cMap);
        }
        return result;
    }

    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    @org.springframework.transaction.annotation.Transactional
    public void ensureRemindersExist() {
        try {
            // 0. Cleanup Orphans (Invalid policy references)
            reminderRepository.deleteOrphans();

            // 1. Cleanup Duplicates (Multiple reminders for same policy)
            reminderRepository.deleteDuplicates();

            // 2. Create Missing Reminders
            int count = reminderRepository.bulkCreateMissingReminders();
            
            if (count > 0) {
                System.out.println("Created default reminders for " + count + " policies via fast bulk DB insert.");
            }
        } catch (Exception e) {
            System.err.println("ERROR: Failed to ensure reminders exist on startup: " + e.getMessage());
        }
    }

    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    @org.springframework.transaction.annotation.Transactional
    public void autoIssueStuckLifeInsurancePolicies() {
        try {
            int updatedPolicies = policyRepository.bulkAutoIssueLifeInsurancePolicies();
            if (updatedPolicies > 0) {
                int updatedReminders = reminderRepository.bulkUpdateAutoIssuedReminders();
                System.out.println("Retroactively auto-issued " + updatedPolicies + 
                        " stuck Life Insurance policies directly to MIS (updated " + updatedReminders + " reminders).");
            }
        } catch (Exception e) {
            System.err.println("ERROR: Failed to retroactively issue Life Insurance policies: " + e.getMessage());
        }
    }

    @org.springframework.transaction.annotation.Transactional
    public Policy renewPolicy(Long policyId, LocalDate newEndDate, LocalDate newStartDate, String agentName,
            String lateRenewalReason, String paymentMode, String paymentReference, java.math.BigDecimal paymentAmount,
            LocalDate paymentDate, String paymentBank, String paymentDocumentPath) {
        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found: " + policyId));

        LocalDate oldExpiryDate = policy.getExpiryDate();

        // Determine reference date for Late Renewal Calculation
        // Use provided start date, or payment date, or today
        LocalDate referenceDate = (newStartDate != null) ? newStartDate
                : (paymentDate != null ? paymentDate : LocalDate.now());

        // Logic based on Policy Type
        String type = policy.getType();
        if ("Life Insurance".equalsIgnoreCase(type)) {
            // Life Insurance: Continuous
            policy.setLateRenewal(false);
            policy.setLateRenewalGap(null);
            policy.setLateRenewalReason(null);

            // Validation: Ensure Start Date is continuous (Next day of old expiry)
            // But we just trust the input or set it?
            // The prompt says "life will have next date of previous renewal"
            // We can enforce it here if newStartDate is null or just for logic.
            // For now, simpler to just disable the check as requested.
        } else if ("Health Insurance".equalsIgnoreCase(type)) {
            policy.setLateRenewal(false);
            policy.setLateRenewalGap(null);
            policy.setLateRenewalReason(null);
        } else {
            // Other: Check for Late Renewal (> 5 days gap)
            // Normalize oldExpiryDate to the reference year if it's in the past
            LocalDate comparisonDate = oldExpiryDate;
            if (comparisonDate.getYear() < referenceDate.getYear()) {
                comparisonDate = comparisonDate.withYear(referenceDate.getYear());
            }

            long gap = java.time.temporal.ChronoUnit.DAYS.between(comparisonDate, referenceDate);

            if (gap > 5) {
                policy.setLateRenewal(true);
                policy.setLateRenewalGap((int) gap);

                if (lateRenewalReason == null || lateRenewalReason.trim().isEmpty()) {
                    throw new IllegalArgumentException("Late renewal reason is required for gap > 5 days");
                }
                policy.setLateRenewalReason(lateRenewalReason);
            } else {
                policy.setLateRenewal(false);
                policy.setLateRenewalGap(null);
                policy.setLateRenewalReason(null);
            }
        }

        // DATES ARE NOT UPDATED HERE for most policies.
        // They will be updated by the Service Team during 'issuePolicy'.
        // However, Life Insurance bypasses Servicing and goes straight to MIS.
        boolean isLife = "Life Insurance".equalsIgnoreCase(type);

        if (isLife) {
            if (policy.getLastExpiryDate() == null) {
                policy.setLastExpiryDate(oldExpiryDate);
            }
            // Enforce Start Date = Old Expiry + 1 Day, and extend 1 Year
            policy.setPolicyStartDate(oldExpiryDate.plusDays(1));
            policy.setExpiryDate(oldExpiryDate.plusYears(1));
            policy.setPolicyEndDate(oldExpiryDate.plusYears(1));
            policy.setPolicyIssueDate(LocalDate.now());
            policy.setClaimsRoutedAt(null);
            policy.setSalesRoutedAt(null);
            policy.setUnderwritingRoutedAt(null);
        }

        // --- Payment & Status Logic ---
        policy.setPaymentMode(paymentMode);
        policy.setPaymentReference(paymentReference);
        policy.setPaymentAmount(paymentAmount);
        policy.setPaymentDate(paymentDate);
        policy.setPaymentBank(paymentBank);
        if (paymentDocumentPath != null) {
            policy.setPaymentDocumentPath(paymentDocumentPath);
        }

        String newStatus = isLife ? "ACTIVE" : "PENDING_ISSUANCE";
        String outcome = isLife ? "Renewed" : "Pending Issuance";
        String reminderStatus = isLife ? "Renewed" : "PENDING";

        policy.setStatus(newStatus); // Changed from unconditional PENDING_ISSUANCE

        // Reset reminder for the new cycle
        Reminder reminder = policy.getReminder();
        if (reminder == null) {
            reminder = new Reminder();
            reminder.setPolicy(policy);
        }

        // Update who performed the renewal
        reminder.setLastUpdatedBy(agentName);

        // Set outcome
        reminder.setLastCallOutcome(outcome);

        reminder.setLastReminderSentAt(java.time.LocalDateTime.now()); // Update timestamp
        reminder.setFollowUpDate(null);
        reminder.setFollowUpRequired(false);
        reminder.setReminderStatus(reminderStatus);

        policy.setReminder(reminder);

        // Create Call History record for the renewal
        CallHistory history = new CallHistory();
        history.setPolicy(policy);
        history.setCallDate(java.time.LocalDateTime.now());
        history.setCallOutcome(outcome);
        String notes = "Policy renewed. Status: " + outcome + ". Payment Mode: " + paymentMode + ". Ref: "
                + paymentReference;
        if (lateRenewalReason != null && !lateRenewalReason.trim().isEmpty()) {
            notes += ". Late Reason: " + lateRenewalReason;
        }
        history.setNotes(notes);

        // Update Reminder Notes as well so they show in the dashboard
        reminder.setNotes(notes);
        history.setAgentName(agentName);
        callHistoryRepository.save(history);

        return policyRepository.save(policy);

    }

    public Policy saveRmUpdate(Long policyId, String rmUpdate, String agentName) {
        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found"));
        
        String oldUpdate = policy.getRmUpdate();
        policy.setRmUpdate(rmUpdate);
        logChange(policyId, "RM Update", oldUpdate, rmUpdate, agentName);
        
        return policyRepository.save(policy);
    }

    private String resolveEffectiveBranch(String requestedBranch) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            return requestedBranch;

        String username = auth.getName();
        com.insurance.renewal.entity.User user = userRepository.findByUsername(username).orElse(null);
        if (user == null || "ADMIN".equals(user.getRole())) {
            return requestedBranch;
        }

        // If the user is restricted by an assigned branch, enforce their branch instead
        // of requested branch.
        String assignedBranch = user.getAssignedBranch();
        if (assignedBranch != null && !assignedBranch.trim().isEmpty() && !assignedBranch.equals("null")) {
            return assignedBranch;
        }

        // If no assigned branch restricts them (i.e. empty = "All Branches Globally"),
        // they may query by the requested dropdown branch.
        return requestedBranch;
    }

    public List<Policy> getPoliciesForServicing(String branch) {
        branch = resolveEffectiveBranch(branch);
        List<Policy> pending = policyRepository.findByStatus("PENDING_ISSUANCE", branch);
        List<Policy> rmHotSales = policyRepository.findHotSalesBySource("RM", branch);

        java.util.Map<Long, Policy> merged = new java.util.LinkedHashMap<>();
        if (pending != null) {
            for (Policy p : pending) {
                if (p.getPolicyIssueDate() == null) {
                    merged.put(p.getId(), p);
                }
            }
        }
        if (rmHotSales != null) {
            for (Policy p : rmHotSales) {
                if (p.getPolicyIssueDate() == null) {
                    merged.put(p.getId(), p);
                }
            }
        }
        return new java.util.ArrayList<>(merged.values());
    }

    public List<Policy> getServicedPolicies(String branch) {
        branch = resolveEffectiveBranch(branch);
        // Return policies that are ACTIVE and have an Issue Date (Serviced)
        return policyRepository.findByStatusAndPolicyIssueDateIsNotNullOrderByPolicyIssueDateDesc("ACTIVE", branch);
    }

    @org.springframework.transaction.annotation.Transactional
    public Policy issuePolicy(Long id, Policy details, String documentPath, String agentName) {
        Policy policy = policyRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Policy not found"));

        String rawNewPolicyNumber = details.getPolicyNumber();
        String newPolicyNumber = rawNewPolicyNumber != null ? rawNewPolicyNumber.trim() : null;

        if (newPolicyNumber == null || newPolicyNumber.isEmpty()) {
            throw new IllegalArgumentException("Policy number is required for policy issuance.");
        }

        // Handle case where another policy in the database already has this policy number
        java.util.Optional<Policy> existingPolicyOpt = policyRepository.findByPolicyNumber(newPolicyNumber);
        if (existingPolicyOpt.isPresent() && !existingPolicyOpt.get().getId().equals(id)) {
            Policy existingPolicy = existingPolicyOpt.get();

            // Determine if the existing policy belongs to the same customer/record
            // (e.g. pre-imported shell row from annual Excel/SQL upload)
            boolean isSameCustomer = false;
            if (policy.getCustomer() != null && existingPolicy.getCustomer() != null) {
                if (policy.getCustomer().getId() != null && policy.getCustomer().getId().equals(existingPolicy.getCustomer().getId())) {
                    isSameCustomer = true;
                } else if (policy.getCustomer().getEmail() != null && !policy.getCustomer().getEmail().trim().isEmpty()
                        && policy.getCustomer().getEmail().equalsIgnoreCase(existingPolicy.getCustomer().getEmail())) {
                    isSameCustomer = true;
                }
            }
            if (!isSameCustomer && policy.getVehicleRegNo() != null && !policy.getVehicleRegNo().trim().isEmpty()
                    && policy.getVehicleRegNo().equalsIgnoreCase(existingPolicy.getVehicleRegNo())) {
                isSameCustomer = true;
            }

            if (isSameCustomer) {
                System.out.println("DEBUG: issuePolicy - Merging into pre-existing policy record ID " + existingPolicy.getId() + " for policy number " + newPolicyNumber);
                if (details.getInsuranceName() != null) existingPolicy.setInsuranceName(details.getInsuranceName());
                if (details.getProductName() != null) existingPolicy.setProductName(details.getProductName());

                if (details.getPolicyStartDate() != null) {
                    existingPolicy.setPolicyStartDate(details.getPolicyStartDate());
                } else if (existingPolicy.getPolicyStartDate() == null) {
                    existingPolicy.setPolicyStartDate(policy.getExpiryDate() != null ? policy.getExpiryDate().plusDays(1) : LocalDate.now());
                }

                if (details.getExpiryDate() != null) {
                    existingPolicy.setLastExpiryDate(policy.getExpiryDate());
                    existingPolicy.setExpiryDate(details.getExpiryDate());
                    existingPolicy.setPolicyEndDate(details.getExpiryDate());
                }

                if (details.getNetPremium() != null) {
                    existingPolicy.setNetPremium(details.getNetPremium());
                    existingPolicy.setAmount(details.getNetPremium());
                    existingPolicy.setDuePremium(details.getNetPremium());
                }

                // Copy payment details
                if (details.getPaymentMode() != null) existingPolicy.setPaymentMode(details.getPaymentMode());
                else if (policy.getPaymentMode() != null) existingPolicy.setPaymentMode(policy.getPaymentMode());

                if (details.getPaymentReference() != null) existingPolicy.setPaymentReference(details.getPaymentReference());
                else if (policy.getPaymentReference() != null) existingPolicy.setPaymentReference(policy.getPaymentReference());

                if (details.getPaymentBank() != null) existingPolicy.setPaymentBank(details.getPaymentBank());
                else if (policy.getPaymentBank() != null) existingPolicy.setPaymentBank(policy.getPaymentBank());

                if (details.getPaymentDate() != null) existingPolicy.setPaymentDate(details.getPaymentDate());
                else if (policy.getPaymentDate() != null) existingPolicy.setPaymentDate(policy.getPaymentDate());

                if (details.getPaymentAmount() != null) existingPolicy.setPaymentAmount(details.getPaymentAmount());
                else if (policy.getPaymentAmount() != null) existingPolicy.setPaymentAmount(policy.getPaymentAmount());

                if (policy.getPaymentDocumentPath() != null) {
                    existingPolicy.setPaymentDocumentPath(policy.getPaymentDocumentPath());
                }

                if (details.getSumInsured() != null) existingPolicy.setSumInsured(details.getSumInsured());
                existingPolicy.setPolicyIssueDate(details.getPolicyIssueDate() != null ? details.getPolicyIssueDate() : LocalDate.now());
                existingPolicy.setPreviousPolicyNumber(policy.getPolicyNumber());

                if (documentPath != null) {
                    existingPolicy.setPolicyDocumentPath(documentPath);
                } else if (policy.getPolicyDocumentPath() != null && existingPolicy.getPolicyDocumentPath() == null) {
                    existingPolicy.setPolicyDocumentPath(policy.getPolicyDocumentPath());
                }

                existingPolicy.setStatus("ACTIVE");
                existingPolicy.setIsHotSale(false);

                // Mark the old pending policy as RENEWED so it leaves the pending queue and doesn't conflict
                policy.setStatus("RENEWED");
                policy.setPolicyIssueDate(existingPolicy.getPolicyIssueDate());
                policy.setIsHotSale(false);
                policyRepository.save(policy);

                // Add call history to existingPolicy
                CallHistory history = new CallHistory();
                history.setPolicy(existingPolicy);
                history.setCallDate(java.time.LocalDateTime.now());
                history.setCallOutcome("Policy Issued");
                String issueNotes = "Policy renewed and issued. Document: " + (existingPolicy.getPolicyDocumentPath() != null ? "Yes" : "No")
                        + " (Previous Policy: " + policy.getPolicyNumber() + ")";
                if (details.getNetPremium() != null) issueNotes += ". Net Premium: " + details.getNetPremium();
                if (details.getSumInsured() != null) issueNotes += ". Sum Insured: " + details.getSumInsured();
                history.setNotes(issueNotes);
                history.setAgentName(agentName);
                callHistoryRepository.save(history);

                // Reset reminder on existingPolicy
                Reminder reminder = existingPolicy.getReminder();
                if (reminder == null) {
                    reminder = new Reminder();
                    reminder.setPolicy(existingPolicy);
                }
                reminder.setFollowUpDate(null);
                reminder.setReminderStatus("Renewed");
                reminder.setLastCallOutcome("Renewed");
                reminder.setNotes(issueNotes);
                reminder.setLastUpdatedBy(agentName);
                reminder.setLastReminderSentAt(java.time.LocalDateTime.now());
                reminderRepository.save(reminder);

                // Close reminder on old policy
                Reminder oldReminder = policy.getReminder();
                if (oldReminder != null) {
                    oldReminder.setFollowUpDate(null);
                    oldReminder.setReminderStatus("Renewed");
                    oldReminder.setLastCallOutcome("Renewed");
                    reminderRepository.save(oldReminder);
                }

                return policyRepository.save(existingPolicy);
            } else {
                String customerName = existingPolicy.getCustomer() != null 
                        ? (existingPolicy.getCustomer().getFirstName() + " " + existingPolicy.getCustomer().getLastName()).trim()
                        : "ID: " + existingPolicy.getId();
                throw new IllegalArgumentException("Policy number '" + newPolicyNumber + "' already belongs to another customer (" + customerName + "). Please verify the policy number.");
            }
        }

        // Standard issuance: update policy in place
        policy.setPolicyNumber(newPolicyNumber);
        if (details.getPreviousPolicyNumber() != null && !details.getPreviousPolicyNumber().trim().isEmpty()) {
            policy.setPreviousPolicyNumber(details.getPreviousPolicyNumber().trim());
        }
        if (details.getInsuranceName() != null)
            policy.setInsuranceName(details.getInsuranceName());
        if ("Life Insurance".equalsIgnoreCase(policy.getType()) && policy.getLastExpiryDate() != null) {
            // Enforce Start Date = Old Expiry + 1 Day for Life Insurance
            policy.setPolicyStartDate(policy.getLastExpiryDate().plusDays(1));
            System.out.println("DEBUG: Enforcing Life Insurance Start Date: " + policy.getPolicyStartDate());
        } else if (details.getPolicyStartDate() != null) {
            policy.setPolicyStartDate(details.getPolicyStartDate());
        }
        if (details.getExpiryDate() != null) {
            // Save old expiry date for historical lookup
            policy.setLastExpiryDate(policy.getExpiryDate());

            System.out.println("DEBUG: issuePolicy - Setting new Expiry Date: " + details.getExpiryDate());
            policy.setExpiryDate(details.getExpiryDate());
            policy.setPolicyEndDate(details.getExpiryDate()); // Sync End Date
            policy.setClaimsRoutedAt(null);
            policy.setSalesRoutedAt(null);
            policy.setUnderwritingRoutedAt(null);
        } else {
            System.out.println("DEBUG: issuePolicy - WARNING: New Expiry Date is NULL!");
        }

        // New Fields
        if (details.getNetPremium() != null) {
            policy.setNetPremium(details.getNetPremium());
            policy.setAmount(details.getNetPremium()); // Sync Amount
            policy.setDuePremium(details.getNetPremium()); // Sync Due Premium (Display Field)
        }
        // Save Payment Details - Authentically Update to Current (Overwrite old data)
        if (details.getPaymentMode() != null) policy.setPaymentMode(details.getPaymentMode());
        if (details.getPaymentReference() != null) policy.setPaymentReference(details.getPaymentReference());
        if (details.getPaymentBank() != null) policy.setPaymentBank(details.getPaymentBank());
        if (details.getPaymentDate() != null) policy.setPaymentDate(details.getPaymentDate());
        if (details.getPaymentAmount() != null) policy.setPaymentAmount(details.getPaymentAmount());
        if (details.getSumInsured() != null)
            policy.setSumInsured(details.getSumInsured());
        policy.setPolicyIssueDate(details.getPolicyIssueDate() != null ? details.getPolicyIssueDate() : LocalDate.now());
        if (details.getProductName() != null)
            policy.setProductName(details.getProductName());

        if (documentPath != null) {
            policy.setPolicyDocumentPath(documentPath);
        }

        policy.setStatus("ACTIVE");
        policy.setIsHotSale(false); // Clear hot sale flag once issued

        // Update history to say 'Issued'
        CallHistory history = new CallHistory();
        history.setPolicy(policy);
        history.setCallDate(java.time.LocalDateTime.now());
        history.setCallOutcome("Policy Issued");
        String issueNotes = "Policy issued. Document: " + (policy.getPolicyDocumentPath() != null ? "Yes" : "No");
        if (details.getNetPremium() != null)
            issueNotes += ". Net Premium: " + details.getNetPremium();
        if (details.getSumInsured() != null)
            issueNotes += ". Sum Insured: " + details.getSumInsured();
        history.setNotes(issueNotes);
        history.setAgentName(agentName);
        callHistoryRepository.save(history);

        // RESET REMINDER FOR NEXT CYCLE
        Reminder reminder = policy.getReminder();
        if (reminder != null) {
            reminder.setFollowUpDate(null);
            reminder.setReminderStatus("Renewed"); // Mark as Renewed
            // Preserve Late Renewal status if applicable, otherwise Renewed
            String finalOutcome = Boolean.TRUE.equals(policy.getLateRenewal()) ? "Late Renewed" : "Renewed";
            reminder.setLastCallOutcome(finalOutcome);
            reminder.setNotes(issueNotes); // Sync notes to reminder
            reminder.setLastUpdatedBy(agentName);
            reminder.setLastReminderSentAt(java.time.LocalDateTime.now());
            reminderRepository.save(reminder);
        }

        return policyRepository.save(policy);
    }

    public java.io.File getPaymentProofFile(Long policyId) {
        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found"));

        String path = policy.getPaymentDocumentPath();
        if (path == null) {
            throw new RuntimeException("No payment document found for policies " + policyId);
        }
        return new java.io.File(path);
    }

    public java.io.File getPolicyDocumentFile(Long policyId) {
        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found"));

        String path = policy.getPolicyDocumentPath();
        if (path == null) {
            throw new RuntimeException("No policy document found for policy " + policyId);
        }
        return new java.io.File(path);
    }

    public Map<String, List<Policy>> getRecordsForDate(LocalDate date, String branch) {
        System.out.println("DEBUG: getRecordsForDate called for date: " + date + " branch: " + branch);
        Map<String, List<Policy>> records = new HashMap<>();

        // 1. Expiring Policies on this date
        List<Policy> expiring = applyRenewerFiltersForDateRecords(policyRepository.findAdminPoliciesForTimeline(date, branch));
        System.out.println("DEBUG: Found " + expiring.size() + " expiring policies for date: " + date);
        expiring.forEach(p -> System.out.println(" - Policy: " + p.getPolicyNumber() + ", Status: " + p.getStatus()));

        LocalDate today = LocalDate.now();
        if (!date.isBefore(today)) {
            expiring.forEach(p -> {
                if ("EXPIRED".equalsIgnoreCase(p.getStatus())) {
                    p.setStatus("ACTIVE");
                }
            });
        }

        records.put("expiringPolicies", expiring);

        // 2. Scheduled Follow-ups on this date
        java.time.LocalDateTime start = date.atStartOfDay();
        java.time.LocalDateTime end = date.atTime(java.time.LocalTime.MAX);
        System.out.println("Fetching follow-ups between " + start + " and " + end);

        List<Reminder> reminders = reminderRepository.findByFollowUpDateBetweenWithValidPolicy(start, end, branch);
        List<Reminder> filteredReminders = applyRenewerFiltersToRemindersForDateRecords(reminders);
        System.out.println("Found " + filteredReminders.size() + " follow-ups.");

        List<Policy> scheduledFollowUps = filteredReminders.stream()
                .filter(reminder -> reminder.getPolicy() != null)
                .map(reminder -> {
                    Policy policy = reminder.getPolicy();
                    policy.setReminder(reminder);
                    return policy;
                })
                .collect(java.util.stream.Collectors.toList());
        records.put("scheduledFollowUps", scheduledFollowUps);

        // Remove policies from 'expiring' if they are already in 'scheduledFollowUps'
        java.util.Set<Long> followUpPolicyIds = scheduledFollowUps.stream()
                .map(Policy::getId)
                .collect(java.util.stream.Collectors.toSet());

        List<Policy> filteredExpiring = expiring.stream()
                .filter(p -> !followUpPolicyIds.contains(p.getId()))
                .collect(java.util.stream.Collectors.toList());

        records.put("expiringPolicies", filteredExpiring);

        // 3. Worked on Policies (Renewed/Called today)
        List<Reminder> workedOn = reminderRepository.findByLastReminderSentAtBetweenWithValidPolicy(
                date.atStartOfDay(), date.atTime(23, 59, 59), branch);
        List<Reminder> filteredWorkedOn = applyRenewerFiltersToRemindersForDateRecords(workedOn);

        List<Policy> workedOnPolicies = filteredWorkedOn.stream()
                .map(reminder -> {
                    Policy policy = reminder.getPolicy();
                    policy.setReminder(reminder);
                    return policy;
                })
                .collect(java.util.stream.Collectors.toList());
        records.put("workedOnPolicies", workedOnPolicies);

        return records;
    }

    public Map<String, List<Policy>> getRecordsForNext60Days(String branch) {
        System.out.println("DEBUG: getRecordsForNext60Days called branch: " + branch);
        Map<String, List<Policy>> records = new HashMap<>();

        LocalDate today = LocalDate.now();
        LocalDate endBase = today.plusDays(60);

        // 1. ALL Policies expiring in next 60 days (ignoring followUps / updates)
        List<Policy> expiring = applyRenewerFiltersForDateRecords(policyRepository.findAllPoliciesForTargetDateRange(today, endBase, branch));
        System.out.println("DEBUG: Found " + expiring.size() + " expiring policies for next 60 days");

        records.put("expiringPolicies", expiring);
        records.put("scheduledFollowUps", new java.util.ArrayList<>()); // Return empty list since we hide this section anyway

        return records;
    }

    public List<Map<String, Object>> getRenewerStats(String dateStr, String agentName) {
        List<Map<String, Object>> stats = new java.util.ArrayList<>();
        
        // 1. Get all users and filter by RENEWER role only
        List<com.insurance.renewal.entity.User> allUsers = userRepository.findAll();
        List<com.insurance.renewal.entity.User> renewers = new java.util.ArrayList<>();
        for (com.insurance.renewal.entity.User u : allUsers) {
            if (u.getRole() != null && u.getRole().contains("RENEWER")) {
                if (agentName == null || agentName.trim().isEmpty() || agentName.equals(u.getUsername())) {
                    renewers.add(u);
                }
            }
        }
        
        // 2. Define date range
        java.time.LocalDateTime startOfRange;
        java.time.LocalDateTime endOfRange;
        
        if (dateStr != null && !dateStr.trim().isEmpty()) {
            java.time.LocalDate selectedDate = java.time.LocalDate.parse(dateStr);
            startOfRange = selectedDate.atStartOfDay();
            endOfRange = startOfRange.plusDays(1).minusNanos(1);
        } else {
            startOfRange = java.time.LocalDateTime.now().withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0);
            endOfRange = startOfRange.plusMonths(1).minusNanos(1);
        }
        
        List<Policy> allPoliciesInRange = policyRepository.findPoliciesOriginallyExpiringInRange(startOfRange.toLocalDate(), endOfRange.toLocalDate());
        
        for (com.insurance.renewal.entity.User user : renewers) {
            String username = user.getUsername();
            List<CallHistory> calls = callHistoryRepository.findByAgentNameAndCallDateBetween(username, startOfRange, endOfRange);
            
            Map<String, Integer> outcomeCounts = new HashMap<>();
            outcomeCounts.put("Renewed", 0);
            outcomeCounts.put("Interested", 0);
            outcomeCounts.put("Not Interested", 0);
            outcomeCounts.put("Call Back Later", 0);
            outcomeCounts.put("Voicemail", 0);
            outcomeCounts.put("Externally Renewed", 0);
            
            int total = 0;
            
            for (CallHistory call : calls) {
                String outcome = call.getCallOutcome();
                
                // Map "Pending Issuance" (used for most policies) to "Renewed" for stats purposes
                if ("Pending Issuance".equalsIgnoreCase(outcome)) {
                    outcome = "Renewed";
                }

                if (outcome != null && outcomeCounts.containsKey(outcome)) {
                    outcomeCounts.put(outcome, outcomeCounts.get(outcome) + 1);
                    total++;
                }
            }
            
            Set<Long> uniquePolicyIds = new HashSet<>();
            for (CallHistory call : calls) {
                if (call.getPolicy() != null) {
                    uniquePolicyIds.add(call.getPolicy().getId());
                }
            }
            int uniqueCount = uniquePolicyIds.size();
            
            int assignedCount = applySpecificRenewerFilters(allPoliciesInRange, user).size();
            
            Map<String, Object> renewerStat = new HashMap<>();
            renewerStat.put("agentName", username);
            renewerStat.put("stats", outcomeCounts);
            renewerStat.put("total", total);
            renewerStat.put("uniqueCount", uniqueCount);
            renewerStat.put("assignedCount", assignedCount);
            stats.add(renewerStat);
        }
        
        return stats;
    }

    public List<Reminder> getAllCallRecords(String branch) {
        // Fetch only the 500 most recent records to prevent freezing the Admin
        // Dashboard
        org.springframework.data.domain.Pageable top500 = org.springframework.data.domain.PageRequest.of(0, 500);
        return applyRenewerFiltersToReminders(reminderRepository.findTop500ByOrderByLastReminderSentAtDescWithValidPolicy(branch, top500));
    }

    @org.springframework.scheduling.annotation.Scheduled(cron = "0 0 0 * * ?") // Run at midnight
    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class) // Run on startup
    @org.springframework.transaction.annotation.Transactional
    public void updateExpiredPolicies() {
        int updatedCount = policyRepository.bulkUpdateExpiredPoliciesStatus();
        if (updatedCount > 0) {
            System.out.println("UPDATED " + updatedCount + " POLICIES TO EXPIRED STATUS (NATIVELY MIGRATED)");
        }
    }

    public List<Policy> searchPolicies(String query, String branch) {
        return applyRenewerFilters(policyRepository.searchPolicies(query, branch));
    }

    public List<Policy> getPoliciesByPosp(String posp, String branch) {
        if (posp == null || posp.trim().isEmpty() || posp.equalsIgnoreCase("all")) {
            return java.util.Collections.emptyList();
        }
        return applyRenewerFilters(policyRepository.findByAssociateName(posp.trim(), branch));
    }

    public List<String> getDistinctPospNamesForCurrentUser(String branch) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return java.util.Collections.emptyList();
        }

        String username = auth.getName();
        com.insurance.renewal.entity.User user = userRepository.findByUsername(username).orElse(null);
        com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);

        if (effectiveUser == null || effectiveUser.getRole() == null || effectiveUser.getRole().contains("ADMIN")) {
            if (branch != null && !branch.trim().isEmpty() && !branch.equalsIgnoreCase("null") && !branch.equalsIgnoreCase("all")) {
                return policyRepository.findDistinctAssociateNames(branch.trim());
            }
            return policyRepository.findDistinctAssociateNames();
        }

        String role = effectiveUser.getRole();

        // If user has assigned POSP explicitly
        if (effectiveUser.getAssignedPosp() != null && !effectiveUser.getAssignedPosp().trim().isEmpty() && !effectiveUser.getAssignedPosp().equalsIgnoreCase("null")) {
            return java.util.Arrays.stream(effectiveUser.getAssignedPosp().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty() && !s.equals("-"))
                    .distinct()
                    .sorted()
                    .collect(java.util.stream.Collectors.toList());
        }

        // For RM or Sales (Sales Manager, Sales User, RM)
        if (role.contains("RM") || role.contains("SALES")) {
            String effectiveBranch = branch;
            if (effectiveBranch == null || effectiveBranch.trim().isEmpty() || effectiveBranch.equalsIgnoreCase("null") || effectiveBranch.equalsIgnoreCase("all")) {
                effectiveBranch = effectiveUser.getAssignedBranch();
            }

            if (effectiveUser.getAssignedRm() != null && !effectiveUser.getAssignedRm().trim().isEmpty() && !effectiveUser.getAssignedRm().equalsIgnoreCase("null")) {
                List<String> allowedRms = java.util.Arrays.stream(effectiveUser.getAssignedRm().split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .map(String::toLowerCase)
                        .collect(java.util.stream.Collectors.toList());

                if (!allowedRms.isEmpty()) {
                    return policyRepository.findDistinctAssociateNamesByRmNames(allowedRms, effectiveBranch);
                }
            }

            if (effectiveBranch != null && !effectiveBranch.trim().isEmpty() && !effectiveBranch.equalsIgnoreCase("null") && !effectiveBranch.equalsIgnoreCase("all")) {
                return policyRepository.findDistinctAssociateNames(effectiveBranch.trim());
            }
            return policyRepository.findDistinctAssociateNames();
        }

        // For other roles (e.g. Renewer):
        String effectiveBranch = (branch != null && !branch.trim().isEmpty() && !branch.equalsIgnoreCase("null") && !branch.equalsIgnoreCase("all"))
                ? branch.trim() : effectiveUser.getAssignedBranch();
        if (effectiveBranch != null && !effectiveBranch.trim().isEmpty() && !effectiveBranch.equalsIgnoreCase("null") && !effectiveBranch.equalsIgnoreCase("all")) {
            return policyRepository.findDistinctAssociateNames(effectiveBranch);
        }
        return policyRepository.findDistinctAssociateNames();
    }

    public List<Policy> getLateRenewals() {
        return applyRenewerFilters(policyRepository.findByLateRenewalTrue());
    }

    @org.springframework.transaction.annotation.Transactional
    public Policy updatePolicyDetails(Long policyId, Policy updatedPolicy) {
        Policy existingPolicy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found: " + policyId));

        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        String agentName = (auth != null && auth.isAuthenticated() && auth.getName() != null
                && !"anonymousUser".equalsIgnoreCase(auth.getName()))
                ? auth.getName()
                : "Admin";
        boolean isAdminUser = auth != null && auth.isAuthenticated() && auth.getAuthorities().stream()
                .map(a -> a.getAuthority() != null ? a.getAuthority().toUpperCase().replace("ROLE_", "").trim() : "")
                .anyMatch(r -> r.equals("ADMIN"));

        // Helper for null-safe logging
        java.util.function.BiConsumer<String, String> logIfChanged = (fieldName, newValue) -> {
            // This needs reflection or manual map to get old value, or we check field by
            // field below
        };

        // Update fields only if they are not null and different
        if (updatedPolicy.getPolicyNumber() != null
                && !updatedPolicy.getPolicyNumber().equals(existingPolicy.getPolicyNumber())) {
            logChange(policyId, "Policy Number", existingPolicy.getPolicyNumber(), updatedPolicy.getPolicyNumber(),
                    agentName);
            existingPolicy.setPolicyNumber(updatedPolicy.getPolicyNumber());
        }
        if (updatedPolicy.getApplicationNumber() != null
                && !updatedPolicy.getApplicationNumber().equals(existingPolicy.getApplicationNumber())) {
            logChange(policyId, "Application Number", existingPolicy.getApplicationNumber(), updatedPolicy.getApplicationNumber(),
                    agentName);
            existingPolicy.setApplicationNumber(updatedPolicy.getApplicationNumber());
        }
        if (updatedPolicy.getType() != null && !updatedPolicy.getType().equals(existingPolicy.getType())) {
            logChange(policyId, "Type", existingPolicy.getType(), updatedPolicy.getType(), agentName);
            existingPolicy.setType(updatedPolicy.getType());
        }
        if (updatedPolicy.getAmount() != null && !updatedPolicy.getAmount().equals(existingPolicy.getAmount())) {
            logChange(policyId, "Amount", String.valueOf(existingPolicy.getAmount()),
                    String.valueOf(updatedPolicy.getAmount()), agentName);
            existingPolicy.setAmount(updatedPolicy.getAmount());
        }
        if (updatedPolicy.getExpiryDate() != null
                && !updatedPolicy.getExpiryDate().equals(existingPolicy.getExpiryDate())) {
            logChange(policyId, "Expiry Date", String.valueOf(existingPolicy.getExpiryDate()),
                    String.valueOf(updatedPolicy.getExpiryDate()), agentName);
            existingPolicy.setExpiryDate(updatedPolicy.getExpiryDate());
        }
        if (updatedPolicy.getInsuranceName() != null
                && !updatedPolicy.getInsuranceName().equals(existingPolicy.getInsuranceName())) {
            logChange(policyId, "Insurance Name", existingPolicy.getInsuranceName(), updatedPolicy.getInsuranceName(),
                    agentName);
            existingPolicy.setInsuranceName(updatedPolicy.getInsuranceName());
        }
        if (updatedPolicy.getPolicyStartDate() != null
                && !updatedPolicy.getPolicyStartDate().equals(existingPolicy.getPolicyStartDate())) {
            logChange(policyId, "Start Date", String.valueOf(existingPolicy.getPolicyStartDate()),
                    String.valueOf(updatedPolicy.getPolicyStartDate()), agentName);
            existingPolicy.setPolicyStartDate(updatedPolicy.getPolicyStartDate());
        }
        if (updatedPolicy.getPolicyEndDate() != null
                && !updatedPolicy.getPolicyEndDate().equals(existingPolicy.getPolicyEndDate())) {
            logChange(policyId, "End Date", String.valueOf(existingPolicy.getPolicyEndDate()),
                    String.valueOf(updatedPolicy.getPolicyEndDate()), agentName);
            existingPolicy.setPolicyEndDate(updatedPolicy.getPolicyEndDate());

            // Sync Expiry Date when End Date changes
            if (!updatedPolicy.getPolicyEndDate().equals(existingPolicy.getExpiryDate())) {
                logChange(policyId, "Expiry Date (Synced)", String.valueOf(existingPolicy.getExpiryDate()),
                        String.valueOf(updatedPolicy.getPolicyEndDate()), agentName);
                existingPolicy.setExpiryDate(updatedPolicy.getPolicyEndDate());
            }
        }
        if (updatedPolicy.getPolicyIssueDate() != null
                && !updatedPolicy.getPolicyIssueDate().equals(existingPolicy.getPolicyIssueDate())) {
            logChange(policyId, "Issue Date", String.valueOf(existingPolicy.getPolicyIssueDate()),
                    String.valueOf(updatedPolicy.getPolicyIssueDate()), agentName);
            existingPolicy.setPolicyIssueDate(updatedPolicy.getPolicyIssueDate());
        }
        if (updatedPolicy.getProductName() != null
                && !updatedPolicy.getProductName().equals(existingPolicy.getProductName())) {
            logChange(policyId, "Product Name", existingPolicy.getProductName(), updatedPolicy.getProductName(),
                    agentName);
            existingPolicy.setProductName(updatedPolicy.getProductName());
        }
        if (updatedPolicy.getDuePremium() != null
                && !updatedPolicy.getDuePremium().equals(existingPolicy.getDuePremium())) {
            logChange(policyId, "Due Premium", String.valueOf(existingPolicy.getDuePremium()),
                    String.valueOf(updatedPolicy.getDuePremium()), agentName);
            existingPolicy.setDuePremium(updatedPolicy.getDuePremium());
        }
        if (updatedPolicy.getRmName() != null && !updatedPolicy.getRmName().equals(existingPolicy.getRmName())) {
            logChange(policyId, "RM Name", existingPolicy.getRmName(), updatedPolicy.getRmName(), agentName);
            existingPolicy.setRmName(updatedPolicy.getRmName());
        }
        if (updatedPolicy.getRmEmail() != null && !updatedPolicy.getRmEmail().equals(existingPolicy.getRmEmail())) {
            logChange(policyId, "RM Email", existingPolicy.getRmEmail(), updatedPolicy.getRmEmail(), agentName);
            existingPolicy.setRmEmail(updatedPolicy.getRmEmail());
        }
        if (updatedPolicy.getAssociateName() != null
                && !updatedPolicy.getAssociateName().equals(existingPolicy.getAssociateName())) {
            logChange(policyId, "Associate Name", existingPolicy.getAssociateName(), updatedPolicy.getAssociateName(),
                    agentName);
            existingPolicy.setAssociateName(updatedPolicy.getAssociateName());
        }
        if (updatedPolicy.getAssociateCode() != null
                && !updatedPolicy.getAssociateCode().equals(existingPolicy.getAssociateCode())) {
            logChange(policyId, "Associate Code", existingPolicy.getAssociateCode(), updatedPolicy.getAssociateCode(),
                    agentName);
            existingPolicy.setAssociateCode(updatedPolicy.getAssociateCode());
        }
        if (updatedPolicy.getPospName() != null
                && !updatedPolicy.getPospName().equals(existingPolicy.getPospName())) {
            logChange(policyId, "POSP Name", existingPolicy.getPospName(), updatedPolicy.getPospName(), agentName);
            existingPolicy.setPospName(updatedPolicy.getPospName());
            if (existingPolicy.getAssociateName() == null || existingPolicy.getAssociateName().trim().isEmpty()) {
                existingPolicy.setAssociateName(updatedPolicy.getPospName());
            }
        }
        if (updatedPolicy.getVehicleRegNo() != null
                && !updatedPolicy.getVehicleRegNo().equals(existingPolicy.getVehicleRegNo())) {
            logChange(policyId, "Vehicle No", existingPolicy.getVehicleRegNo(), updatedPolicy.getVehicleRegNo(),
                    agentName);
            existingPolicy.setVehicleRegNo(updatedPolicy.getVehicleRegNo());
        }
        if (updatedPolicy.getVehicleModel() != null
                && !updatedPolicy.getVehicleModel().equals(existingPolicy.getVehicleModel())) {
            logChange(policyId, "Vehicle Model", existingPolicy.getVehicleModel(), updatedPolicy.getVehicleModel(),
                    agentName);
            existingPolicy.setVehicleModel(updatedPolicy.getVehicleModel());
        }
        if (updatedPolicy.getMfgYear() != null
                && !updatedPolicy.getMfgYear().equals(existingPolicy.getMfgYear())) {
            logChange(policyId, "Mfg Year", existingPolicy.getMfgYear(), updatedPolicy.getMfgYear(), agentName);
            existingPolicy.setMfgYear(updatedPolicy.getMfgYear());
        }
        if (updatedPolicy.getVehicleType() != null
                && !updatedPolicy.getVehicleType().equals(existingPolicy.getVehicleType())) {
            logChange(policyId, "Vehicle Type", existingPolicy.getVehicleType(), updatedPolicy.getVehicleType(), agentName);
            existingPolicy.setVehicleType(updatedPolicy.getVehicleType());
        }
        if (updatedPolicy.getOdAmount() != null
                && !updatedPolicy.getOdAmount().equals(existingPolicy.getOdAmount())) {
            logChange(policyId, "OD Amount", String.valueOf(existingPolicy.getOdAmount()), String.valueOf(updatedPolicy.getOdAmount()), agentName);
            existingPolicy.setOdAmount(updatedPolicy.getOdAmount());
        }
        if (updatedPolicy.getTpAmount() != null
                && !updatedPolicy.getTpAmount().equals(existingPolicy.getTpAmount())) {
            logChange(policyId, "TP Amount", String.valueOf(existingPolicy.getTpAmount()), String.valueOf(updatedPolicy.getTpAmount()), agentName);
            existingPolicy.setTpAmount(updatedPolicy.getTpAmount());
        }
        if (updatedPolicy.getIdv() != null
                && !updatedPolicy.getIdv().equals(existingPolicy.getIdv())) {
            logChange(policyId, "IDV", String.valueOf(existingPolicy.getIdv()), String.valueOf(updatedPolicy.getIdv()), agentName);
            existingPolicy.setIdv(updatedPolicy.getIdv());
        }
        if (updatedPolicy.getPaymentMode() != null
                && !updatedPolicy.getPaymentMode().equals(existingPolicy.getPaymentMode())) {
            logChange(policyId, "Payment Mode", existingPolicy.getPaymentMode(), updatedPolicy.getPaymentMode(), agentName);
            existingPolicy.setPaymentMode(updatedPolicy.getPaymentMode());
        }
        if (updatedPolicy.getPaymentReference() != null
                && !updatedPolicy.getPaymentReference().equals(existingPolicy.getPaymentReference())) {
            logChange(policyId, "Payment Reference", existingPolicy.getPaymentReference(), updatedPolicy.getPaymentReference(), agentName);
            existingPolicy.setPaymentReference(updatedPolicy.getPaymentReference());
        }
        if (updatedPolicy.getSumInsured() != null
                && !updatedPolicy.getSumInsured().equals(existingPolicy.getSumInsured())) {
            logChange(policyId, "Sum Insured", String.valueOf(existingPolicy.getSumInsured()), String.valueOf(updatedPolicy.getSumInsured()), agentName);
            existingPolicy.setSumInsured(updatedPolicy.getSumInsured());
        }

        // Update customer details if provided
        if (updatedPolicy.getCustomer() != null) {
            Customer ec = existingPolicy.getCustomer();
            Customer uc = updatedPolicy.getCustomer();

            if (uc.getFirstName() != null && !uc.getFirstName().equals(ec.getFirstName())) {
                logChange(policyId, "Customer First Name", ec.getFirstName(), uc.getFirstName(), agentName);
                ec.setFirstName(uc.getFirstName());
            }
            if (uc.getLastName() != null && !uc.getLastName().equals(ec.getLastName())) {
                logChange(policyId, "Customer Last Name", ec.getLastName(), uc.getLastName(), agentName);
                ec.setLastName(uc.getLastName());
            }
            if (uc.getEmail() != null && !uc.getEmail().equals(ec.getEmail())) {
                logChange(policyId, "Customer Email", ec.getEmail(), uc.getEmail(), agentName);
                ec.setEmail(uc.getEmail());
            }
            if (uc.getPhone() != null && !uc.getPhone().equals(ec.getPhone())) {
                logChange(policyId, "Customer Phone", ec.getPhone(), uc.getPhone(), agentName);
                ec.setPhone(uc.getPhone());
            }
            if (uc.getDob() != null && !uc.getDob().equals(ec.getDob())) {
                logChange(policyId, "Customer DOB", String.valueOf(ec.getDob()), String.valueOf(uc.getDob()),
                        agentName);
                ec.setDob(uc.getDob());
            }
            // ... (Other customer fields can be similar, for brevity focusing on main ones)
            if (uc.getAddress() != null && !uc.getAddress().equals(ec.getAddress())) {
                logChange(policyId, "Address", ec.getAddress(), uc.getAddress(), agentName);
                ec.setAddress(uc.getAddress());
            }
            if (uc.getCity() != null && !uc.getCity().equals(ec.getCity())) {
                logChange(policyId, "City", ec.getCity(), uc.getCity(), agentName);
                ec.setCity(uc.getCity());
            }
            if (uc.getState() != null && !uc.getState().equals(ec.getState())) {
                logChange(policyId, "State", ec.getState(), uc.getState(), agentName);
                ec.setState(uc.getState());
            }
            if (uc.getGstNumber() != null && !uc.getGstNumber().equals(ec.getGstNumber())) {
                logChange(policyId, "GST", ec.getGstNumber(), uc.getGstNumber(), agentName);
                ec.setGstNumber(uc.getGstNumber());
            }
            if (uc.getPanNumber() != null && !uc.getPanNumber().equals(ec.getPanNumber())) {
                logChange(policyId, "PAN", ec.getPanNumber(), uc.getPanNumber(), agentName);
                ec.setPanNumber(uc.getPanNumber());
            }
            if (uc.getBillingFrequency() != null && !uc.getBillingFrequency().equals(ec.getBillingFrequency())) {
                logChange(policyId, "Billing Freq", ec.getBillingFrequency(), uc.getBillingFrequency(), agentName);
                ec.setBillingFrequency(uc.getBillingFrequency());
            }
            if (uc.getGender() != null && !uc.getGender().equals(ec.getGender())) {
                logChange(policyId, "Gender", ec.getGender(), uc.getGender(), agentName);
                ec.setGender(uc.getGender());
            }
            if (uc.getPincode() != null && !uc.getPincode().equals(ec.getPincode())) {
                logChange(policyId, "Pincode", ec.getPincode(), uc.getPincode(), agentName);
                ec.setPincode(uc.getPincode());
            }
            if (uc.getCustomerCode() != null && !uc.getCustomerCode().equals(ec.getCustomerCode())) {
                ec.setCustomerCode(uc.getCustomerCode());
                if (existingPolicy.getMasterClient() == null || existingPolicy.getMasterClient().trim().isEmpty()) {
                    existingPolicy.setCustomerCode(uc.getCustomerCode());
                }
            }
        }

        // Update MIS Enrichment Fields
        if (updatedPolicy.getBusinessType() != null
                && !updatedPolicy.getBusinessType().equals(existingPolicy.getBusinessType())) {
            logChange(policyId, "Business Type", existingPolicy.getBusinessType(), updatedPolicy.getBusinessType(),
                    agentName);
            existingPolicy.setBusinessType(updatedPolicy.getBusinessType());
        }
        if (updatedPolicy.getLoginStatus() != null
                && !updatedPolicy.getLoginStatus().equals(existingPolicy.getLoginStatus())) {
            logChange(policyId, "Login Status", existingPolicy.getLoginStatus(), updatedPolicy.getLoginStatus(),
                    agentName);
            existingPolicy.setLoginStatus(updatedPolicy.getLoginStatus());
        }
        if (isAdminUser && updatedPolicy.getBranch() != null) {
            String trimmedBranch = updatedPolicy.getBranch().trim();
            String existingBranch = existingPolicy.getBranch() != null ? existingPolicy.getBranch().trim() : "";
            if (!trimmedBranch.isEmpty() && !trimmedBranch.equals(existingBranch)) {
                logChange(policyId, "Branch", existingPolicy.getBranch(), trimmedBranch, agentName);
                existingPolicy.setBranch(trimmedBranch);
            }
        }

        return policyRepository.save(existingPolicy);
    }

    public List<CallHistory> getCallHistory(Long policyId) {
        return callHistoryRepository.findByPolicyIdOrderByCallDateDesc(policyId);
    }

    @org.springframework.transaction.annotation.Transactional
    public Reminder logCall(Long policyId, String notes, String outcome, java.time.LocalDateTime nextFollowUp,
            String agentName, String contactTo, String contactName, String contactNumber) {
        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new RuntimeException("Policy not found: " + policyId));

        // Create or Update Reminder
        Reminder reminder = policy.getReminder();
        if (reminder == null) {
            reminder = new Reminder();
            reminder.setPolicy(policy);
        }

        reminder.setLastCallOutcome(outcome);
        reminder.setNotes(notes);
        reminder.setFollowUpDate(nextFollowUp);
        reminder.setFollowUpRequired(nextFollowUp != null);
        reminder.setLastUpdatedBy(agentName);
        reminder.setLastReminderSentAt(java.time.LocalDateTime.now());

        if (nextFollowUp != null) {
            reminder.setReminderStatus("SCHEDULED");
        }

        policy.setReminder(reminder);
        policyRepository.save(policy);

        // Log to Call History
        CallHistory history = new CallHistory();
        history.setPolicy(policy);
        history.setCallDate(java.time.LocalDateTime.now());
        history.setCallOutcome(outcome);
        history.setNotes(notes);
        history.setFollowUpDate(nextFollowUp);
        history.setAgentName(agentName);
        history.setContactTo(contactTo);
        history.setContactName(contactName);
        history.setContactNumber(contactNumber);
        callHistoryRepository.save(history);

        return reminder;
    }

    @org.springframework.transaction.annotation.Transactional
    public void deletePolicy(Long policyId) {
        // 1. Delete Call History and Endorsements first
        callHistoryRepository.deleteByPolicyId(policyId);
        policyEndorsementRepository.deleteByPolicyId(policyId);

        // 2. Delete Policy (Reminder will be deleted automatically due to
        // CascadeType.ALL)
        policyRepository.deleteById(policyId);
    }

    public List<AuditLog> getAuditLogs(Long policyId) {
        return auditLogRepository.findByPolicyIdOrderByUpdatedAtDesc(policyId);
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public Map<String, Object> getPolicyEndorsements(Long policyId) {
        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new IllegalArgumentException("Policy not found: " + policyId));

        List<PolicyEndorsement> endorsements = policyEndorsementRepository.findByPolicyIdOrderByCreatedAtDescIdDesc(policyId);

        java.math.BigDecimal basePremium = policy.getDuePremium();
        java.math.BigDecimal baseAmount = policy.getAmount();
        if (endorsements != null && !endorsements.isEmpty()) {
            PolicyEndorsement firstEndorsement = endorsements.get(endorsements.size() - 1);
            basePremium = firstEndorsement.getPreviousPremium();
            baseAmount = firstEndorsement.getPreviousAmount();
        }

        Map<String, Object> response = new java.util.LinkedHashMap<>();
        response.put("policy", policy);
        response.put("basePremium", basePremium != null ? basePremium : java.math.BigDecimal.ZERO);
        response.put("baseAmount", baseAmount != null ? baseAmount : java.math.BigDecimal.ZERO);
        response.put("currentPremium", policy.getDuePremium() != null ? policy.getDuePremium() : java.math.BigDecimal.ZERO);
        response.put("currentAmount", policy.getAmount() != null ? policy.getAmount() : java.math.BigDecimal.ZERO);
        response.put("endorsementCount", endorsements != null ? endorsements.size() : 0);
        response.put("endorsements", endorsements != null ? endorsements : java.util.Collections.emptyList());
        return response;
    }

    @org.springframework.transaction.annotation.Transactional
    public Map<String, Object> createEndorsement(Long policyId, Map<String, Object> payload, String authenticatedUsername) {
        Policy policy = policyRepository.findById(policyId)
                .orElseThrow(() -> new IllegalArgumentException("Policy not found: " + policyId));

        if (payload == null) {
            throw new IllegalArgumentException("Endorsement details are required.");
        }

        Object dateObj = payload.get("endorsementDate");
        if (dateObj == null || dateObj.toString().trim().isEmpty()) {
            throw new IllegalArgumentException("Endorsement date is required.");
        }
        LocalDate endorsementDate;
        try {
            endorsementDate = LocalDate.parse(dateObj.toString().trim());
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid endorsement date format. Expected YYYY-MM-DD.");
        }

        java.math.BigDecimal newPremium = parseBigDecimalField(payload.get("newPremium"), "Updated Premium");
        java.math.BigDecimal newAmount = parseBigDecimalField(payload.get("newAmount"), "Updated Amount");

        if (newPremium.compareTo(java.math.BigDecimal.ZERO) < 0 || newAmount.compareTo(java.math.BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Premium and Amount cannot be negative.");
        }

        String remarks = payload.get("remarks") != null ? payload.get("remarks").toString().trim() : null;
        if (remarks != null && remarks.isEmpty()) {
            remarks = null;
        }

        String actor = authenticatedUsername;
        if (actor == null || actor.trim().isEmpty() || "anonymousUser".equalsIgnoreCase(actor.trim())) {
            Object fallbackUser = payload.get("username");
            actor = (fallbackUser != null && !fallbackUser.toString().trim().isEmpty())
                    ? fallbackUser.toString().trim()
                    : "System";
        } else {
            actor = actor.trim();
        }

        java.math.BigDecimal oldPremium = policy.getDuePremium();
        java.math.BigDecimal oldAmount = policy.getAmount();

        PolicyEndorsement endorsement = new PolicyEndorsement();
        endorsement.setPolicyId(policy.getId());
        endorsement.setEndorsementDate(endorsementDate);
        endorsement.setPreviousPremium(oldPremium);
        endorsement.setNewPremium(newPremium);
        endorsement.setPreviousAmount(oldAmount);
        endorsement.setNewAmount(newAmount);
        endorsement.setRemarks(remarks);
        endorsement.setCreatedBy(actor);
        endorsement.setCreatedAt(java.time.LocalDateTime.now());
        PolicyEndorsement savedEndorsement = policyEndorsementRepository.save(endorsement);

        // Update Policy with latest endorsed Premium & Amount so it reflects across the entire system
        policy.setDuePremium(newPremium);
        policy.setAmount(newAmount);
        if (policy.getNetPremium() != null) {
            policy.setNetPremium(newPremium);
        }
        policyRepository.save(policy);

        // Record in Audit History with username
        String formattedDate = endorsementDate.format(java.time.format.DateTimeFormatter.ofPattern("dd-MM-yyyy"));
        String oldSummary = "Premium: " + formatCurrencyValue(oldPremium) + " | Amount: " + formatCurrencyValue(oldAmount);
        String newSummary = "Premium: " + formatCurrencyValue(newPremium) + " | Amount: " + formatCurrencyValue(newAmount)
                + " | Date: " + formattedDate
                + (remarks != null ? " | Note: " + remarks : "");
        logChange(policy.getId(), "Endorsement", oldSummary, newSummary, actor);

        Map<String, Object> result = getPolicyEndorsements(policy.getId());
        result.put("latestEndorsement", savedEndorsement);
        return result;
    }

    private java.math.BigDecimal parseBigDecimalField(Object raw, String fieldLabel) {
        if (raw == null || raw.toString().trim().isEmpty()) {
            throw new IllegalArgumentException(fieldLabel + " is required.");
        }
        try {
            return new java.math.BigDecimal(raw.toString().trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid numeric value for " + fieldLabel + ".");
        }
    }

    private String formatCurrencyValue(java.math.BigDecimal value) {
        if (value == null) {
            return "Rs. 0.00";
        }
        return "Rs. " + value.setScale(2, java.math.RoundingMode.HALF_UP).toPlainString();
    }

    private void logChange(Long policyId, String fieldName, String oldValue, String newValue, String updatedBy) {
        AuditLog log = new AuditLog();
        log.setPolicyId(policyId);
        log.setFieldName(fieldName);
        log.setOldValue(oldValue);
        log.setNewValue(newValue);
        log.setUpdatedBy(updatedBy);
        log.setUpdatedAt(java.time.LocalDateTime.now());
        auditLogRepository.save(log);
    }

    public List<Policy> getTodaysWork(String branch, String sourceTeam) {
        return getTodaysWork(LocalDate.now(), true, branch, sourceTeam);
    }

    public List<com.insurance.renewal.dto.MonthlyActivityDTO> getMonthlyActivityReport(int year, int month, String branch) {
        LocalDate startDate = LocalDate.of(year, month, 1);
        LocalDate endDate = startDate.withDayOfMonth(startDate.lengthOfMonth());

        String cleanBranch = null;
        if (branch != null) {
            String trimmed = branch.trim();
            if (!trimmed.isEmpty() && !"All Branches Globally".equalsIgnoreCase(trimmed) && !"All Branches".equalsIgnoreCase(trimmed) && !"null".equalsIgnoreCase(trimmed)) {
                cleanBranch = trimmed;
            }
        }

        List<Policy> policies = policyRepository.findMonthlyReportPolicies(startDate, endDate, cleanBranch);
        if (policies == null || policies.isEmpty()) {
            return new java.util.ArrayList<>();
        }

        // Sort chronologically by policy end date (fallback to expiry date)
        policies.sort(java.util.Comparator.comparing(
            (Policy p) -> p.getPolicyEndDate() != null ? p.getPolicyEndDate() : (p.getExpiryDate() != null ? p.getExpiryDate() : LocalDate.MIN)
        ).thenComparing(Policy::getId));

        List<Long> policyIds = policies.stream().map(Policy::getId).collect(java.util.stream.Collectors.toList());

        // Batch fetch CallHistory to prevent IN clause parameter overflow
        List<CallHistory> calls = new java.util.ArrayList<>();
        for (int i = 0; i < policyIds.size(); i += 1000) {
            List<Long> batch = policyIds.subList(i, Math.min(i + 1000, policyIds.size()));
            calls.addAll(callHistoryRepository.findByPolicyIdIn(batch));
        }

        // Batch fetch AuditLog to capture team routing, status, and assignment updates
        List<AuditLog> audits = new java.util.ArrayList<>();
        for (int i = 0; i < policyIds.size(); i += 1000) {
            List<Long> batch = policyIds.subList(i, Math.min(i + 1000, policyIds.size()));
            audits.addAll(auditLogRepository.findByPolicyIdIn(batch));
        }

        // Group calls by policy ID
        java.util.Map<Long, java.util.List<CallHistory>> callsByPolicy = calls.stream()
                .filter(c -> c.getPolicy() != null && c.getPolicy().getId() != null)
                .collect(java.util.stream.Collectors.groupingBy(c -> c.getPolicy().getId()));

        // Group audits by policy ID
        java.util.Map<Long, java.util.List<AuditLog>> auditsByPolicy = audits.stream()
                .filter(a -> a.getPolicyId() != null)
                .collect(java.util.stream.Collectors.groupingBy(AuditLog::getPolicyId));

        List<com.insurance.renewal.dto.MonthlyActivityDTO> reportRows = new java.util.ArrayList<>();

        for (Policy p : policies) {
            com.insurance.renewal.dto.MonthlyActivityDTO dto = new com.insurance.renewal.dto.MonthlyActivityDTO();
            dto.setPolicy(p);

            // 1. Check latest CallHistory for this policy
            java.util.List<CallHistory> pCalls = callsByPolicy.get(p.getId());
            CallHistory latestCall = null;
            if (pCalls != null && !pCalls.isEmpty()) {
                latestCall = pCalls.stream()
                        .max(java.util.Comparator.comparing(c -> c.getCallDate() != null ? c.getCallDate() : java.time.LocalDateTime.MIN))
                        .orElse(null);
            }

            // 2. Check Reminder on this policy
            Reminder r = p.getReminder();
            boolean reminderWorked = r != null
                    && r.getLastReminderSentAt() != null
                    && r.getLastUpdatedBy() != null
                    && !"System".equalsIgnoreCase(r.getLastUpdatedBy().trim())
                    && r.getLastCallOutcome() != null
                    && !"Pending".equalsIgnoreCase(r.getLastCallOutcome().trim());

            // 3. Check latest AuditLog for this policy
            java.util.List<AuditLog> pAudits = auditsByPolicy.get(p.getId());
            AuditLog latestAudit = null;
            if (pAudits != null && !pAudits.isEmpty()) {
                latestAudit = pAudits.stream()
                        .filter(a -> a.getUpdatedBy() != null
                                && !"System".equalsIgnoreCase(a.getUpdatedBy().trim())
                                && ("targetTeam".equals(a.getFieldName()) || "status".equals(a.getFieldName())
                                || "renewalStatus".equals(a.getFieldName()) || "currentAssignee".equals(a.getFieldName())
                                || "RM Update".equals(a.getFieldName())))
                        .max(java.util.Comparator.comparing(a -> a.getUpdatedAt() != null ? a.getUpdatedAt() : java.time.LocalDateTime.MIN))
                        .orElse(null);
            }

            // Determine latest work event among CallHistory, Reminder, and AuditLog
            java.time.LocalDateTime callTime = (latestCall != null) ? latestCall.getCallDate() : null;
            java.time.LocalDateTime reminderTime = reminderWorked ? r.getLastReminderSentAt() : null;
            java.time.LocalDateTime auditTime = (latestAudit != null) ? latestAudit.getUpdatedAt() : null;

            java.time.LocalDateTime latestTime = null;
            String bestSource = "NONE";

            if (callTime != null) {
                latestTime = callTime;
                bestSource = "CALL";
            }
            if (reminderTime != null && (latestTime == null || reminderTime.isAfter(latestTime))) {
                latestTime = reminderTime;
                bestSource = "REMINDER";
            }
            if (auditTime != null && (latestTime == null || auditTime.isAfter(latestTime))) {
                latestTime = auditTime;
                bestSource = "AUDIT";
            }

            if ("CALL".equals(bestSource) && latestCall != null) {
                dto.setAgent(latestCall.getAgentName() != null ? latestCall.getAgentName() : "");
                dto.setOutcome(latestCall.getCallOutcome() != null ? latestCall.getCallOutcome() : "");
                dto.setNotes(latestCall.getNotes() != null ? latestCall.getNotes() : "");
                dto.setActivityDate(latestCall.getCallDate() != null ? latestCall.getCallDate().toString() : "");
                dto.setRawDate(latestCall.getCallDate());
                String outcomeStr = latestCall.getCallOutcome() != null ? latestCall.getCallOutcome() : "";
                String notesStr = latestCall.getNotes() != null && !latestCall.getNotes().isEmpty() ? " - " + latestCall.getNotes() : "";
                String fup = latestCall.getFollowUpDate() != null ? " (Follow up: " + latestCall.getFollowUpDate().toLocalDate() + ")" : "";
                dto.setDetails(outcomeStr + notesStr + fup);
                dto.setActivityType("Call Logged");
            } else if ("REMINDER".equals(bestSource) && r != null) {
                dto.setAgent(r.getLastUpdatedBy() != null ? r.getLastUpdatedBy() : "");
                dto.setOutcome(r.getLastCallOutcome() != null ? r.getLastCallOutcome() : "");
                dto.setNotes(r.getNotes() != null ? r.getNotes() : "");
                dto.setActivityDate(r.getLastReminderSentAt() != null ? r.getLastReminderSentAt().toString() : "");
                dto.setRawDate(r.getLastReminderSentAt());
                String outcomeStr = r.getLastCallOutcome() != null ? r.getLastCallOutcome() : "";
                String notesStr = r.getNotes() != null && !r.getNotes().isEmpty() ? " - " + r.getNotes() : "";
                String fup = r.getFollowUpDate() != null ? " (Follow up: " + r.getFollowUpDate().toLocalDate() + ")" : "";
                dto.setDetails(outcomeStr + notesStr + fup);
                dto.setActivityType("Reminder Updated");
            } else if ("AUDIT".equals(bestSource) && latestAudit != null) {
                dto.setAgent(latestAudit.getUpdatedBy() != null ? latestAudit.getUpdatedBy() : "");
                String newVal = latestAudit.getNewValue() != null ? latestAudit.getNewValue() : "None";
                String oldVal = latestAudit.getOldValue() != null ? latestAudit.getOldValue() : "None";
                if ("targetTeam".equals(latestAudit.getFieldName())) {
                    dto.setActivityType("Routed to Team");
                    dto.setOutcome("Routed to " + newVal);
                    dto.setDetails("Routed from " + oldVal + " to " + newVal);
                } else if ("currentAssignee".equals(latestAudit.getFieldName())) {
                    dto.setActivityType("Assigned");
                    dto.setOutcome("Assigned to " + newVal);
                    dto.setDetails("Assigned to " + newVal);
                } else {
                    dto.setActivityType("Status Update");
                    dto.setOutcome(newVal);
                    dto.setDetails("Changed " + latestAudit.getFieldName() + " from '" + oldVal + "' to '" + newVal + "'");
                }
                dto.setNotes(dto.getDetails());
                dto.setActivityDate(latestAudit.getUpdatedAt() != null ? latestAudit.getUpdatedAt().toString() : "");
                dto.setRawDate(latestAudit.getUpdatedAt());
            } else {
                // Not worked - Leave work status fields blank as requested
                dto.setAgent("");
                dto.setOutcome("");
                dto.setNotes("");
                dto.setActivityDate("");
                dto.setRawDate(null);
                dto.setDetails("");
                dto.setActivityType("");
            }

            reportRows.add(dto);
        }

        return reportRows;
    }

    public Map<String, List<Policy>> getTodaysReport(String branch, String sourceTeam) {
        Map<String, List<Policy>> result = new HashMap<>();
        LocalDate today = LocalDate.now();
        
        // 1. Get policies assigned for today (Expiring + Pending follow-ups up to today)
        List<Policy> allTodaysWork = getTodaysWork(today, false, branch, sourceTeam);
        
        // 2. Get policies that were UPDATED today (in case they were scheduled for future but touched today)
        java.time.LocalDateTime startOfDay = today.atStartOfDay();
        java.time.LocalDateTime endOfDay = today.plusDays(1).atStartOfDay();
        List<Reminder> updatedReminders = reminderRepository.findByLastReminderSentAtBetweenWithValidPolicy(startOfDay, endOfDay, branch);
        updatedReminders = applyRenewerFiltersToReminders(updatedReminders);
        
        java.util.Set<Long> processedPolicyIds = new java.util.HashSet<>();
        java.util.List<Policy> mergedPolicies = new java.util.ArrayList<>();
        
        for (Policy p : allTodaysWork) {
            if (processedPolicyIds.add(p.getId())) {
                mergedPolicies.add(p);
            }
        }
        
        for (Reminder r : updatedReminders) {
            Policy p = r.getPolicy();
            if (p != null) {
                p.setReminder(r);
                if (processedPolicyIds.add(p.getId())) {
                    mergedPolicies.add(p);
                }
            }
        }
        
        java.util.List<Policy> expiring = new java.util.ArrayList<>();
        java.util.List<Policy> followups = new java.util.ArrayList<>();
        
        for (Policy p : mergedPolicies) {
            boolean isFollowUp = false;
            if (p.getReminder() != null && p.getReminder().getFollowUpDate() != null) {
                if (!p.getReminder().getFollowUpDate().toLocalDate().isAfter(today)) {
                    isFollowUp = true;
                }
            }
            if (isFollowUp) {
                followups.add(p);
            } else {
                expiring.add(p);
            }
        }
        
        result.put("expiringPolicies", expiring);
        result.put("scheduledFollowUps", followups);
        return result;
    }

    private List<Policy> getTodaysWork(LocalDate today, boolean filterCompleted, String branch, String sourceTeam) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        String role = null;
        if (auth != null && auth.isAuthenticated()) {
            com.insurance.renewal.entity.User user = userRepository.findByUsername(auth.getName()).orElse(null);
            com.insurance.renewal.entity.User effectiveUser = getEffectiveUser(user);
            role = effectiveUser != null ? effectiveUser.getRole() : null;
        }
            
        boolean isTeam = role != null && (role.contains("CLAIMS") || role.contains("SALES") || role.contains("UNDERWRITING"));
        boolean isReturnsView = sourceTeam != null && !sourceTeam.trim().isEmpty() && !sourceTeam.equals("null");

        List<Integer> buckets = (isTeam || isReturnsView) ? 
            Arrays.asList(0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14) :
            Arrays.asList(
                75, 60, 45, 30, 15, 7, 3, 2, 1, 0, // Pre-expiry & Today
                -1, -2, -3, -7, -15, -30, -45, -60, -75 // Post-expiry
            );

        List<LocalDate> targetDates = buckets.stream()
                .map(days -> today.plusDays((long) days))
                .collect(java.util.stream.Collectors.toList());

        // Fetch policies
        List<Policy> expiring;
        if (isTeam || isReturnsView) {
            List<Policy> routedPolicies = policyRepository.findPoliciesByRoutedAtIn(targetDates);
            routedPolicies = routedPolicies.stream().filter(p -> {
                if (p.getStatus() != null && "PENDING_ISSUANCE".equalsIgnoreCase(p.getStatus())) return false;
                if (p.getReminder() != null) {
                    String outcome = p.getReminder().getLastCallOutcome();
                    if (outcome != null) {
                        outcome = outcome.toLowerCase();
                        if (outcome.equals("pending issuance") || outcome.equals("renewed") || outcome.equals("externally renewed")) return false;
                    }
                }
                return true;
            }).collect(java.util.stream.Collectors.toList());
            if (isReturnsView) {
                routedPolicies = routedPolicies.stream()
                        .filter(p -> ("RENEWER".equalsIgnoreCase(p.getTargetTeam()) || p.getTargetTeam() == null))
                        .filter(p -> sourceTeam.equalsIgnoreCase(p.getLastRoutedFrom()))
                        .collect(java.util.stream.Collectors.toList());
            }
            expiring = routedPolicies;
        } else {
            expiring = policyRepository.findPoliciesForTodaysWork(targetDates, branch);
        }

        // Fetch reminders
        java.time.LocalDateTime endOfToday = today.plusDays(1).atStartOfDay();
        List<Reminder> reminders = reminderRepository.findPendingFollowUpsUpTo(endOfToday, branch);
        
        if (isReturnsView) {
            reminders = reminders.stream()
                    .filter(r -> r.getPolicy() != null 
                            && ("RENEWER".equalsIgnoreCase(r.getPolicy().getTargetTeam()) || r.getPolicy().getTargetTeam() == null) 
                            && sourceTeam.equalsIgnoreCase(r.getPolicy().getLastRoutedFrom()))
                    .collect(java.util.stream.Collectors.toList());
        }

        java.util.Set<Long> processedPolicyIds = new java.util.HashSet<>();
        List<Policy> todaysWork = new java.util.ArrayList<>();

        // Filter out policies that have ALREADY been worked on today
        java.time.LocalDateTime startOfDay = today.atStartOfDay();

        LocalDate maxExpiryPast = (isTeam || isReturnsView) ? today.minusDays(14) : today.minusDays(75);

        // Add policies from reminders (Always include if it has an active follow-up for
        // today/overdue)
        for (Reminder r : reminders) {
            Policy p = r.getPolicy();
            if (p != null) {
                if (p.getExpiryDate() != null && p.getExpiryDate().isBefore(maxExpiryPast)) {
                    continue;
                }
                p.setReminder(r); // ensure reminder is attached

                boolean workedOnToday = false;
                if (r.getLastReminderSentAt() != null && !r.getLastReminderSentAt().isBefore(startOfDay)) {
                    workedOnToday = true;
                }

                if (!filterCompleted || !workedOnToday) {
                    if (processedPolicyIds.add(p.getId())) {
                        todaysWork.add(p);
                    }
                }
            }
        }

        // Add policies from expiring
        for (Policy p : expiring) {
            Reminder r = p.getReminder();
            boolean workedOnToday = false;
            if (r != null && r.getLastReminderSentAt() != null && !r.getLastReminderSentAt().isBefore(startOfDay)) {
                workedOnToday = true;
            }

            if (!filterCompleted || !workedOnToday) {
                if (processedPolicyIds.add(p.getId())) {
                    todaysWork.add(p);
                }
            }
        }

        // Sort them
        todaysWork.sort((p1, p2) -> {
            int score1 = getPriorityScore(p1, today);
            int score2 = getPriorityScore(p2, today);
            return Integer.compare(score1, score2);
        });

        if (isReturnsView) {
            return applyReturnsRenewerFilters(todaysWork);
        }
        return applyRenewerFilters(todaysWork);
    }

    private int getPriorityScore(Policy p, LocalDate today) {
        LocalDate targetDate = p.getExpiryDate();
        if (p.getReminder() != null && p.getReminder().getFollowUpDate() != null) {
            targetDate = p.getReminder().getFollowUpDate().toLocalDate();
        }

        if (targetDate == null)
            return Integer.MAX_VALUE; // Fallback

        long diff = java.time.temporal.ChronoUnit.DAYS.between(today, targetDate);

        // Today (0) = 0, +1 = 1... +75 = 75, -1 = 76, -2 = 77... -75 = 150
        if (diff >= 0) {
            return (int) diff;
        } else {
            return 75 + Math.abs((int) diff);
        }
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public Map<String, Integer> getTodaysWorkProgress(String branch, String sourceTeam) {
        if ("null".equals(branch)) branch = null;
        LocalDate today = LocalDate.now();

        // 1. Get the remaining tasks for today (excludes anything already completed today)
        List<Policy> remainingTodaysWork = getTodaysWork(today, true, branch, sourceTeam);

        // 2. Count everything that was completed today
        java.time.LocalDateTime startOfDay = today.atStartOfDay();
        java.time.LocalDateTime endOfDay = today.plusDays(1).atStartOfDay();

        List<Reminder> completedRemindersToday = reminderRepository
                .findByLastReminderSentAtBetweenWithValidPolicy(startOfDay, endOfDay, branch);
        completedRemindersToday = applyRenewerFiltersToReminders(completedRemindersToday);

        if (sourceTeam != null && !sourceTeam.trim().isEmpty() && !sourceTeam.equals("null")) {
            completedRemindersToday = completedRemindersToday.stream().filter(r -> r.getPolicy() != null && sourceTeam.equalsIgnoreCase(r.getPolicy().getLastRoutedFrom())).collect(java.util.stream.Collectors.toList());
        }

        List<Integer> buckets = java.util.Arrays.asList(
                75, 60, 45, 30, 15, 7, 3, 2, 1, 0,
                -1, -2, -3, -7, -15, -30, -45, -60, -75
        );

        long displayedCompleted = completedRemindersToday.stream()
                .filter(r -> r.getPolicy() != null)
                .map(r -> r.getPolicy().getId())
                .distinct()
                .count();

        long coreCompleted = completedRemindersToday.stream()
                .filter(r -> r.getPolicy() != null)
                .map(r -> r.getPolicy())
                .distinct()
                .filter(p -> {
                    // Was this policy part of today's CORE workload?
                    // We check the last CallHistory before today
                    com.insurance.renewal.entity.CallHistory priorCall = callHistoryRepository
                            .findFirstByPolicyIdAndCallDateBeforeOrderByCallDateDesc(p.getId(), startOfDay);
                    
                    java.time.LocalDateTime priorFollowUp = (priorCall != null) ? priorCall.getFollowUpDate() : null;

                    if (priorFollowUp != null) {
                        return !priorFollowUp.isAfter(endOfDay);
                    } else {
                        if (p.getExpiryDate() == null) return false;
                        long diff = java.time.temporal.ChronoUnit.DAYS.between(today, p.getExpiryDate());
                        return buckets.contains((int) diff);
                    }
                })
                .count();

        // By adding coreCompleted, the total remains exactly matching the original day target!
        int total = remainingTodaysWork.size() + (int) coreCompleted;

        Map<String, Integer> progress = new HashMap<>();
        progress.put("total", total);
        progress.put("completed", (int) coreCompleted); progress.put("remaining", remainingTodaysWork.size());
        return progress;
    }
}
