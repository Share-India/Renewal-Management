package com.insurance.renewal.service;

import com.insurance.renewal.entity.AutomatedEmailLog;
import com.insurance.renewal.entity.CallHistory;
import com.insurance.renewal.entity.Policy;
import com.insurance.renewal.entity.User;
import com.insurance.renewal.repository.AutomatedEmailLogRepository;
import com.insurance.renewal.repository.CallHistoryRepository;
import com.insurance.renewal.repository.PolicyRepository;
import com.insurance.renewal.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class PendingActionEmailSchedulerService {

    private static final Logger logger = LoggerFactory.getLogger(PendingActionEmailSchedulerService.class);
    private static final ZoneId IST_ZONE = ZoneId.of("Asia/Kolkata");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    public static final String STAGE_DAY_74_CLAIMS_NOT_ROUTED = "DAY_74_CLAIMS_NOT_ROUTED";
    public static final String STAGE_DAY_70_CLAIMS_NOT_ROUTED_ADMIN = "DAY_70_CLAIMS_NOT_ROUTED_ADMIN";
    public static final String STAGE_DAY_16_CLAIMS_PENDING = "DAY_16_CLAIMS_PENDING";
    public static final String STAGE_DAY_59_SALES_NOT_ROUTED = "DAY_59_SALES_NOT_ROUTED";
    public static final String STAGE_DAY_16_SALES_PENDING = "DAY_16_SALES_PENDING";
    public static final String STAGE_DAY_44_UNDERWRITING_NOT_ROUTED = "DAY_44_UNDERWRITING_NOT_ROUTED";
    public static final String STAGE_DAY_16_UNDERWRITING_PENDING = "DAY_16_UNDERWRITING_PENDING";
    public static final String STAGE_DAY_MINUS_1_EXPIRED_NOT_RENEWED = "DAY_MINUS_1_EXPIRED_NOT_RENEWED";

    private final AtomicBoolean running = new AtomicBoolean(false);

    @Autowired
    private PolicyRepository policyRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CallHistoryRepository callHistoryRepository;

    @Autowired
    private AutomatedEmailLogRepository automatedEmailLogRepository;

    @Autowired
    private EmailService emailService;

    /**
     * Runs every day at 9:00 AM IST to send individual pending-action & escalation emails.
     */
    @Scheduled(cron = "0 0 9 * * ?", zone = "Asia/Kolkata")
    public void runDailyPendingActionEmails() {
        runPendingActionEmailCheck(LocalDate.now(IST_ZONE));
    }

    public Map<String, Object> runPendingActionEmailCheck(LocalDate today) {
        Map<String, Object> summary = new LinkedHashMap<>();
        if (!running.compareAndSet(false, true)) {
            summary.put("status", "ALREADY_RUNNING");
            summary.put("message", "Automated pending-action email job is already running.");
            return summary;
        }

        int emailsSent = 0;
        int emailsFailed = 0;
        int policiesSkippedNoEmail = 0;
        Map<String, Integer> stageSentCounts = new LinkedHashMap<>();

        try {
            logger.info("Starting automated pending-action email check for date: {} (IST)", today);
            List<User> activeUsers = userRepository.findAll().stream()
                    .filter(User::isActive)
                    .collect(Collectors.toList());

            Map<String, User> activeUserByUsername = new HashMap<>();
            for (User u : activeUsers) {
                if (u.getUsername() != null) {
                    activeUserByUsername.put(u.getUsername().trim().toLowerCase(), u);
                }
            }

            List<Recipient> adminRecipients = resolveAdmins(activeUsers);

            // 1A. 74th day before policy end date: Not routed to Claims -> Renewer
            int[] s1a = processClaimsNotRoutedDay74(today, activeUsers, activeUserByUsername);
            stageSentCounts.put(STAGE_DAY_74_CLAIMS_NOT_ROUTED, s1a[0]);
            emailsSent += s1a[0]; emailsFailed += s1a[1]; policiesSkippedNoEmail += s1a[2];

            // 1B. 70th day before policy end date: Still not routed to Claims -> Admin
            int[] s1b = processClaimsNotRoutedDay70Admin(today, adminRecipients);
            stageSentCounts.put(STAGE_DAY_70_CLAIMS_NOT_ROUTED_ADMIN, s1b[0]);
            emailsSent += s1b[0]; emailsFailed += s1b[1]; policiesSkippedNoEmail += s1b[2];

            // 2, 4, 6. 16th day (15 full days pending since routedAt) in Claims, Sales, Underwriting
            List<Policy> routed15DaysAgo = policyRepository.findPoliciesByRoutedAt(today.minusDays(15));
            int[] s2 = processClaimsPendingDay16(routed15DaysAgo, activeUsers, activeUserByUsername, adminRecipients);
            stageSentCounts.put(STAGE_DAY_16_CLAIMS_PENDING, s2[0]);
            emailsSent += s2[0]; emailsFailed += s2[1]; policiesSkippedNoEmail += s2[2];

            int[] s4 = processSalesPendingDay16(routed15DaysAgo, activeUsers, activeUserByUsername, adminRecipients);
            stageSentCounts.put(STAGE_DAY_16_SALES_PENDING, s4[0]);
            emailsSent += s4[0]; emailsFailed += s4[1]; policiesSkippedNoEmail += s4[2];

            int[] s6 = processUnderwritingPendingDay16(routed15DaysAgo, activeUsers, activeUserByUsername, adminRecipients);
            stageSentCounts.put(STAGE_DAY_16_UNDERWRITING_PENDING, s6[0]);
            emailsSent += s6[0]; emailsFailed += s6[1]; policiesSkippedNoEmail += s6[2];

            // 3. 59th day before policy end date: Not routed to Sales -> Renewer + Admin
            int[] s3 = processSalesNotRoutedDay59(today, activeUsers, activeUserByUsername, adminRecipients);
            stageSentCounts.put(STAGE_DAY_59_SALES_NOT_ROUTED, s3[0]);
            emailsSent += s3[0]; emailsFailed += s3[1]; policiesSkippedNoEmail += s3[2];

            // 5. 44th day before policy end date: Not routed to Underwriting -> Renewer + Admin
            int[] s5 = processUnderwritingNotRoutedDay44(today, activeUsers, activeUserByUsername, adminRecipients);
            stageSentCounts.put(STAGE_DAY_44_UNDERWRITING_NOT_ROUTED, s5[0]);
            emailsSent += s5[0]; emailsFailed += s5[1]; policiesSkippedNoEmail += s5[2];

            // 7. -1 day (expired yesterday) and still not renewed -> Renewer + Admin
            int[] s7 = processExpiredNotRenewedDayMinus1(today, activeUsers, activeUserByUsername, adminRecipients);
            stageSentCounts.put(STAGE_DAY_MINUS_1_EXPIRED_NOT_RENEWED, s7[0]);
            emailsSent += s7[0]; emailsFailed += s7[1]; policiesSkippedNoEmail += s7[2];

            summary.put("status", "COMPLETED");
            summary.put("runDate", today.toString());
            summary.put("emailsSent", emailsSent);
            summary.put("emailsFailed", emailsFailed);
            summary.put("policiesSkippedNoRecipientEmail", policiesSkippedNoEmail);
            summary.put("stageSentCounts", stageSentCounts);
            logger.info("Completed automated pending-action email check for {}: sent={}, failed={}, skippedNoEmail={}",
                    today, emailsSent, emailsFailed, policiesSkippedNoEmail);
        } catch (Exception e) {
            logger.error("Error running automated pending-action email check: {}", e.getMessage(), e);
            summary.put("status", "ERROR");
            summary.put("error", e.getMessage());
        } finally {
            running.set(false);
        }
        return summary;
    }

    // -------------------------------------------------------------------------
    // Stage Processors (1 Policy = 1 Individual Email)
    // -------------------------------------------------------------------------

    private int[] processClaimsNotRoutedDay74(LocalDate today, List<User> activeUsers, Map<String, User> userByUsername) {
        int sent = 0, failed = 0, skipped = 0;
        LocalDate targetExpiry = today.plusDays(74);
        List<Policy> policies = policyRepository.findPoliciesWithDetailsByExpiryDate(targetExpiry);

        for (Policy policy : policies) {
            if (isPolicyCompletedOrRenewed(policy)) continue;
            if (hasBeenRoutedToTeam(policy, "CLAIMS", targetExpiry.minusDays(120))) continue;

            List<Recipient> recipients = resolveRenewersForPolicy(policy, activeUsers, userByUsername);
            String subject = "Pending Action Reminder: Policy Not Routed to Claims Team (74 Days Left) - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Routing Reminder - Day 74",
                    "#d97706",
                    "Policy Not Routed to Claims Team",
                    buildGreeting(recipients, "Renewer"),
                    "This is a formal reminder that the below-mentioned insurance policy was scheduled to be routed to the Claims Team at 75 days prior to its policy end date, and has not yet been routed as of today (74 days remaining).",
                    "Please review this policy in the Renewal Management System and route it to the Claims Team immediately so that the Claims review can be completed within the stipulated timeline.",
                    "Timeline Milestone: 74 Days Left Before Policy End Date"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_74_CLAIMS_NOT_ROUTED, targetExpiry.toString(), recipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    private int[] processClaimsNotRoutedDay70Admin(LocalDate today, List<Recipient> adminRecipients) {
        int sent = 0, failed = 0, skipped = 0;
        LocalDate targetExpiry = today.plusDays(70);
        List<Policy> policies = policyRepository.findPoliciesWithDetailsByExpiryDate(targetExpiry);

        for (Policy policy : policies) {
            if (isPolicyCompletedOrRenewed(policy)) continue;
            if (hasBeenRoutedToTeam(policy, "CLAIMS", targetExpiry.minusDays(120))) continue;

            String subject = "Escalation Alert: Policy Still Not Routed to Claims Team (70 Days Left) - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Admin Escalation - Day 70",
                    "#dc2626",
                    "Policy Not Routed to Claims Team",
                    "Administrator",
                    "This is an automated escalation to inform you that despite the reminder issued on the 74th day, the below-mentioned policy has still not been routed to the Claims Team by the assigned renewer as of the 70th day prior to expiry.",
                    "Kindly review the pending status with the concerned renewer and ensure the policy is routed to the Claims Team without any further delay.",
                    "Escalation Milestone: 70 Days Left Before Policy End Date"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_70_CLAIMS_NOT_ROUTED_ADMIN, targetExpiry.toString(), adminRecipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    private int[] processClaimsPendingDay16(List<Policy> routed15DaysAgo, List<User> activeUsers, Map<String, User> userByUsername, List<Recipient> adminRecipients) {
        int sent = 0, failed = 0, skipped = 0;
        for (Policy policy : routed15DaysAgo) {
            if (!"CLAIMS".equalsIgnoreCase(policy.getTargetTeam())) continue;
            if (isPolicyCompletedOrRenewed(policy)) continue;

            List<Recipient> recipients = new ArrayList<>();
            recipients.addAll(resolveTeamManagersForPolicy(policy, "CLAIMS_MANAGER", activeUsers));
            recipients.addAll(resolveAssignedMemberForTeam(policy, "CLAIMS", userByUsername));
            recipients.addAll(adminRecipients);

            String cycleKey = policy.getRoutedAt() != null ? policy.getRoutedAt().toString() : LocalDate.now(IST_ZONE).minusDays(15).toString();
            String subject = "SLA Escalation (Day 16): Claims Team Work Pending - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Claims Team SLA Escalation - Day 16",
                    "#dc2626",
                    "Policy Pending with Claims Team Beyond 15 Days",
                    "Claims Team Manager, Assigned Member & Administrator",
                    "This is to notify you that the below-mentioned policy has been pending with the Claims Team for 15 days and has entered its 16th day without being completed and returned to the Renewer.",
                    "Kindly complete the Claims Team review/updates and return the policy to the Renewer immediately to avoid impacting the renewal timeline.",
                    "SLA Status: Day 16 (Exceeded 15-Day Claims Team Window)"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_16_CLAIMS_PENDING, cycleKey, recipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    private int[] processSalesNotRoutedDay59(LocalDate today, List<User> activeUsers, Map<String, User> userByUsername, List<Recipient> adminRecipients) {
        int sent = 0, failed = 0, skipped = 0;
        LocalDate targetExpiry = today.plusDays(59);
        List<Policy> policies = policyRepository.findPoliciesWithDetailsByExpiryDate(targetExpiry);

        for (Policy policy : policies) {
            if (isPolicyCompletedOrRenewed(policy)) continue;
            if (hasBeenRoutedToTeam(policy, "SALES", targetExpiry.minusDays(120))) continue;

            List<Recipient> recipients = new ArrayList<>();
            recipients.addAll(resolveRenewersForPolicy(policy, activeUsers, userByUsername));
            recipients.addAll(adminRecipients);

            String subject = "Pending Action Alert: Policy Not Routed to Sales Team (59 Days Left) - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Routing Escalation - Day 59",
                    "#dc2626",
                    "Policy Not Routed to Sales Team",
                    "Renewer & Administrator",
                    "This is to inform you that the below-mentioned insurance policy was scheduled to be routed to the Sales Team on the 60th day prior to its policy end date, and has not yet been routed as of today (59 days remaining).",
                    "Please ensure the policy is routed to the Sales Team immediately so that Sales/RM feedback and updates can be completed within their 15-day window.",
                    "Timeline Milestone: 59 Days Left Before Policy End Date"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_59_SALES_NOT_ROUTED, targetExpiry.toString(), recipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    private int[] processSalesPendingDay16(List<Policy> routed15DaysAgo, List<User> activeUsers, Map<String, User> userByUsername, List<Recipient> adminRecipients) {
        int sent = 0, failed = 0, skipped = 0;
        for (Policy policy : routed15DaysAgo) {
            if (!"SALES".equalsIgnoreCase(policy.getTargetTeam())) continue;
            if (isPolicyCompletedOrRenewed(policy)) continue;

            List<Recipient> recipients = new ArrayList<>();
            recipients.addAll(resolveSalesMembersAndRmsForPolicy(policy, activeUsers, userByUsername));
            recipients.addAll(adminRecipients);

            String cycleKey = policy.getRoutedAt() != null ? policy.getRoutedAt().toString() : LocalDate.now(IST_ZONE).minusDays(15).toString();
            String subject = "SLA Escalation (Day 16): Sales Team / RM Work Pending - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Sales Team / RM SLA Escalation - Day 16",
                    "#dc2626",
                    "Policy Pending with Sales Team Beyond 15 Days",
                    "Sales Team Member / Relationship Manager & Administrator",
                    "This is to notify you that the below-mentioned policy has been pending with the Sales Team for 15 days and has entered its 16th day without being updated and returned to the Renewer.",
                    "Kindly complete the required Sales / RM updates and return the policy to the Renewer immediately so it can proceed to Underwriting on schedule.",
                    "SLA Status: Day 16 (Exceeded 15-Day Sales Team Window)"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_16_SALES_PENDING, cycleKey, recipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    private int[] processUnderwritingNotRoutedDay44(LocalDate today, List<User> activeUsers, Map<String, User> userByUsername, List<Recipient> adminRecipients) {
        int sent = 0, failed = 0, skipped = 0;
        LocalDate targetExpiry = today.plusDays(44);
        List<Policy> policies = policyRepository.findPoliciesWithDetailsByExpiryDate(targetExpiry);

        for (Policy policy : policies) {
            if (isPolicyCompletedOrRenewed(policy)) continue;
            if (hasBeenRoutedToTeam(policy, "UNDERWRITING", targetExpiry.minusDays(120))) continue;

            List<Recipient> recipients = new ArrayList<>();
            recipients.addAll(resolveRenewersForPolicy(policy, activeUsers, userByUsername));
            recipients.addAll(adminRecipients);

            String subject = "Pending Action Alert: Policy Not Routed to Underwriting Team (44 Days Left) - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Routing Escalation - Day 44",
                    "#dc2626",
                    "Policy Not Routed to Underwriting Team",
                    "Renewer & Administrator",
                    "This is to inform you that the below-mentioned insurance policy was scheduled to be routed to the Underwriting Team on the 45th day prior to its policy end date, and has not yet been routed as of today (44 days remaining).",
                    "Please route this policy to the Underwriting Team immediately so that underwriting terms and quotations can be finalized within their 15-day window.",
                    "Timeline Milestone: 44 Days Left Before Policy End Date"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_44_UNDERWRITING_NOT_ROUTED, targetExpiry.toString(), recipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    private int[] processUnderwritingPendingDay16(List<Policy> routed15DaysAgo, List<User> activeUsers, Map<String, User> userByUsername, List<Recipient> adminRecipients) {
        int sent = 0, failed = 0, skipped = 0;
        for (Policy policy : routed15DaysAgo) {
            if (!"UNDERWRITING".equalsIgnoreCase(policy.getTargetTeam())) continue;
            if (isPolicyCompletedOrRenewed(policy)) continue;

            List<Recipient> recipients = new ArrayList<>();
            recipients.addAll(resolveTeamManagersForPolicy(policy, "UNDERWRITING_MANAGER", activeUsers));
            recipients.addAll(resolveAssignedMemberForTeam(policy, "UNDERWRITING", userByUsername));
            recipients.addAll(adminRecipients);

            String cycleKey = policy.getRoutedAt() != null ? policy.getRoutedAt().toString() : LocalDate.now(IST_ZONE).minusDays(15).toString();
            String subject = "SLA Escalation (Day 16): Underwriting Team Work Pending - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Underwriting Team SLA Escalation - Day 16",
                    "#dc2626",
                    "Policy Pending with Underwriting Team Beyond 15 Days",
                    "Underwriting Team Manager, Assigned Member & Administrator",
                    "This is to notify you that the below-mentioned policy has been pending with the Underwriting Team for 15 days and has entered its 16th day without being completed and returned to the Renewer.",
                    "Kindly complete the Underwriting review/documents and return the policy to the Renewer immediately so final customer renewal follow-up can begin.",
                    "SLA Status: Day 16 (Exceeded 15-Day Underwriting Team Window)"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_16_UNDERWRITING_PENDING, cycleKey, recipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    private int[] processExpiredNotRenewedDayMinus1(LocalDate today, List<User> activeUsers, Map<String, User> userByUsername, List<Recipient> adminRecipients) {
        int sent = 0, failed = 0, skipped = 0;
        LocalDate expiredYesterday = today.minusDays(1);
        List<Policy> policies = policyRepository.findPoliciesWithDetailsByExpiryDate(expiredYesterday);

        for (Policy policy : policies) {
            if (isPolicyCompletedOrRenewed(policy)) continue;

            List<Recipient> recipients = new ArrayList<>();
            recipients.addAll(resolveRenewersForPolicy(policy, activeUsers, userByUsername));
            recipients.addAll(adminRecipients);

            String subject = "Urgent Alert: Policy Expired Without Renewal (-1 Day) - " + safeCustomerName(policy);
            String html = emailService.buildPendingActionHtmlEmail(
                    policy,
                    "Expired Policy Alert - Day -1",
                    "#991b1b",
                    "Policy Expired and Still Not Renewed",
                    "Renewer & Administrator",
                    "This is an urgent notification that the below-mentioned insurance policy reached its expiry/end date yesterday and has still not been renewed in the system.",
                    "Please contact the client/RM immediately to confirm renewal status and update or process the renewal in the Renewal Management System without further delay.",
                    "Expiry Status: Expired 1 Day Ago (Not Renewed)"
            );

            int result = sendAndLogForPolicy(policy, STAGE_DAY_MINUS_1_EXPIRED_NOT_RENEWED, expiredYesterday.toString(), recipients, subject, html);
            if (result == 1) sent++;
            else if (result == -1) failed++;
            else if (result == 2) skipped++;
        }
        return new int[]{sent, failed, skipped};
    }

    // -------------------------------------------------------------------------
    // Core Send + Deduplication + Logging Helper
    // Return values: 1 = sent, 0 = already sent previously, 2 = skipped (no valid email), -1 = failed
    // -------------------------------------------------------------------------

    private int sendAndLogForPolicy(
            Policy policy,
            String stageCode,
            String cycleKey,
            List<Recipient> rawRecipients,
            String subject,
            String htmlBody) {

        // Deduplicate recipients by lowercase email
        Map<String, Recipient> uniqueByEmail = new LinkedHashMap<>();
        for (Recipient r : rawRecipients) {
            if (r == null || !isValidEmail(r.email)) continue;
            String normalized = r.email.trim().toLowerCase();
            uniqueByEmail.putIfAbsent(normalized, new Recipient(normalized, r.role, r.displayName));
        }

        if (uniqueByEmail.isEmpty()) {
            logger.warn("Skipping automated email [{}] for policy {} (ID {}): no recipient email addresses configured.",
                    stageCode, policy.getPolicyNumber(), policy.getId());
            return 2;
        }

        // Filter out recipients who already received this exact stage email in this cycle
        List<Recipient> toSend = new ArrayList<>();
        for (Recipient r : uniqueByEmail.values()) {
            boolean alreadySent = automatedEmailLogRepository
                    .existsByPolicyIdAndStageCodeAndCycleKeyAndRecipientEmailIgnoreCaseAndStatus(
                            policy.getId(), stageCode, cycleKey, r.email, "SENT");
            if (!alreadySent) {
                toSend.add(r);
            }
        }

        if (toSend.isEmpty()) {
            return 0; // Already sent to all applicable recipients
        }

        String[] toAddresses = toSend.stream().map(r -> r.email).toArray(String[]::new);
        LocalDateTime now = LocalDateTime.now(IST_ZONE);

        try {
            emailService.sendPendingActionHtmlEmail(toAddresses, subject, htmlBody);
            for (Recipient r : toSend) {
                saveLog(policy, stageCode, cycleKey, r, subject, "SENT", null, now);
            }
            logger.info("Sent automated email [{}] for policy {} to {}", stageCode, policy.getPolicyNumber(), Arrays.toString(toAddresses));
            return 1;
        } catch (Exception ex) {
            logger.error("Failed to send automated email [{}] for policy {} to {}: {}",
                    stageCode, policy.getPolicyNumber(), Arrays.toString(toAddresses), ex.getMessage());
            for (Recipient r : toSend) {
                saveLog(policy, stageCode, cycleKey, r, subject, "FAILED", ex.getMessage(), now);
            }
            return -1;
        }
    }

    private void saveLog(Policy policy, String stageCode, String cycleKey, Recipient r, String subject, String status, String error, LocalDateTime sentAt) {
        try {
            AutomatedEmailLog log = new AutomatedEmailLog();
            log.setPolicyId(policy.getId());
            log.setPolicyNumber(policy.getPolicyNumber());
            log.setStageCode(stageCode);
            log.setCycleKey(cycleKey);
            log.setRecipientEmail(r.email);
            log.setRecipientRole(r.role);
            log.setSubject(subject != null && subject.length() > 300 ? subject.substring(0, 300) : subject);
            log.setStatus(status);
            log.setErrorMessage(error);
            log.setSentAt(sentAt);
            automatedEmailLogRepository.save(log);
        } catch (Exception e) {
            logger.warn("Could not persist automated_email_logs entry: {}", e.getMessage());
        }
    }

    // -------------------------------------------------------------------------
    // Policy Status & Routing History Checks
    // -------------------------------------------------------------------------

    private boolean isPolicyCompletedOrRenewed(Policy policy) {
        if (policy == null) return true;
        if (policy.getStatus() != null) {
            String st = policy.getStatus().trim().toUpperCase();
            if ("RENEWED".equals(st) || "PENDING_ISSUANCE".equals(st) || "EXTERNALLY_RENEWED".equals(st) || "CANCELLED".equals(st)) {
                return true;
            }
        }
        if (policy.getReminder() != null && policy.getReminder().getLastCallOutcome() != null) {
            String outcome = policy.getReminder().getLastCallOutcome().trim().toLowerCase();
            if (outcome.equals("renewed") || outcome.equals("externally renewed")
                    || outcome.equals("late renewed") || outcome.equals("pending issuance")) {
                return true;
            }
        }
        return false;
    }

    private boolean hasBeenRoutedToTeam(Policy policy, String team, LocalDate cycleStart) {
        String target = policy.getTargetTeam() != null ? policy.getTargetTeam().trim().toUpperCase() : "";
        String lastFrom = policy.getLastRoutedFrom() != null ? policy.getLastRoutedFrom().trim().toUpperCase() : "";

        if ("CLAIMS".equalsIgnoreCase(team)) {
            if (policy.getClaimsRoutedAt() != null && !policy.getClaimsRoutedAt().isBefore(cycleStart)) return true;
            if ("CLAIMS".equals(target) || "SALES".equals(target) || "UNDERWRITING".equals(target)) return true;
            if ("CLAIMS".equals(lastFrom) || "SALES".equals(lastFrom) || "UNDERWRITING".equals(lastFrom)) return true;
        } else if ("SALES".equalsIgnoreCase(team)) {
            if (policy.getSalesRoutedAt() != null && !policy.getSalesRoutedAt().isBefore(cycleStart)) return true;
            if ("SALES".equals(target) || "UNDERWRITING".equals(target)) return true;
            if ("SALES".equals(lastFrom) || "UNDERWRITING".equals(lastFrom)) return true;
        } else if ("UNDERWRITING".equalsIgnoreCase(team)) {
            if (policy.getUnderwritingRoutedAt() != null && !policy.getUnderwritingRoutedAt().isBefore(cycleStart)) return true;
            if ("UNDERWRITING".equals(target)) return true;
            if ("UNDERWRITING".equals(lastFrom)) return true;
        }

        // Fallback check on CallHistory within this renewal cycle for policies routed prior to milestone date columns
        try {
            List<CallHistory> histories = callHistoryRepository.findByPolicyIdOrderByCallDateDesc(policy.getId());
            LocalDateTime cycleStartDt = cycleStart.atStartOfDay();
            String teamUpper = team.toUpperCase();
            for (CallHistory h : histories) {
                if (h.getCallDate() != null && h.getCallDate().isBefore(cycleStartDt)) {
                    continue;
                }
                String outcome = h.getCallOutcome() != null ? h.getCallOutcome().toUpperCase() : "";
                if (outcome.contains("ROUTED TO " + teamUpper)
                        || outcome.contains(teamUpper + " DOCUMENTS UPLOADED")
                        || ("SALES".equals(teamUpper) && outcome.contains("SALES NOTE ADDED"))) {
                    return true;
                }
            }
        } catch (Exception ex) {
            logger.warn("Could not inspect CallHistory for policy {}: {}", policy.getId(), ex.getMessage());
        }

        return false;
    }

    // -------------------------------------------------------------------------
    // Recipient Resolution Helpers (aligned with RenewalService visibility rules)
    // -------------------------------------------------------------------------

    private List<Recipient> resolveAdmins(List<User> activeUsers) {
        List<Recipient> result = new ArrayList<>();
        for (User u : activeUsers) {
            String role = normalizeRole(u.getRole());
            if ("ADMIN".equals(role) && isValidEmail(u.getEmail())) {
                result.add(new Recipient(u.getEmail(), "ADMIN", u.getUsername()));
            }
        }
        return result;
    }

    private List<Recipient> resolveRenewersForPolicy(Policy policy, List<User> activeUsers, Map<String, User> userByUsername) {
        List<Recipient> result = new ArrayList<>();

        // 1. Original renewer who previously handled/routed the policy
        if (policy.getOriginalRenewer() != null && !policy.getOriginalRenewer().trim().isEmpty()) {
            User orig = userByUsername.get(policy.getOriginalRenewer().trim().toLowerCase());
            if (orig != null) {
                if (isValidEmail(orig.getEmail())) {
                    result.add(new Recipient(orig.getEmail(), "RENEWER", orig.getUsername()));
                }
                return result;
            }
        }

        // 2. Explicit currentAssignee if they are a Renewer
        if (policy.getCurrentAssignee() != null && !policy.getCurrentAssignee().trim().isEmpty()) {
            User assignee = userByUsername.get(policy.getCurrentAssignee().trim().toLowerCase());
            if (assignee != null && normalizeRole(assignee.getRole()).contains("RENEWER")) {
                if (isValidEmail(assignee.getEmail())) {
                    result.add(new Recipient(assignee.getEmail(), "RENEWER", assignee.getUsername()));
                }
                return result;
            }
        }

        // 3. Criteria-based Renewer assignment match (exact same rules as RenewalService)
        for (User u : activeUsers) {
            if (!"RENEWER".equals(normalizeRole(u.getRole()))) continue;
            if (!matchesCommaSeparated(u.getAssignedBranch(), policy.getBranch())) continue;

            if (hasValue(u.getAssignedCustomers())) {
                String fullName = policy.getCustomer() != null
                        ? ((policy.getCustomer().getFirstName() != null ? policy.getCustomer().getFirstName() : "") + " " +
                           (policy.getCustomer().getLastName() != null ? policy.getCustomer().getLastName() : "")).trim()
                        : "";
                if (!matchesCommaSeparated(u.getAssignedCustomers(), fullName)) continue;
            } else if (hasValue(u.getAssignedProductType())) {
                if (!matchesCommaSeparated(u.getAssignedProductType(), policy.getType())) continue;
            }

            if (hasValue(u.getAssignedPremiumRange())) {
                double amount = policy.getAmount() != null ? policy.getAmount().doubleValue() : 0;
                String range = u.getAssignedPremiumRange().trim();
                boolean matchesAny = (range.contains("<50,000") && amount < 50000)
                        || (range.contains("50,000-1,00,000") && amount >= 50000 && amount <= 100000)
                        || (range.contains(">1,00,000") && amount > 100000);
                if (!matchesAny) continue;
            }

            if (isValidEmail(u.getEmail())) {
                result.add(new Recipient(u.getEmail(), "RENEWER", u.getUsername()));
            }
        }

        return result;
    }

    private List<Recipient> resolveTeamManagersForPolicy(Policy policy, String managerRole, List<User> activeUsers) {
        List<Recipient> result = new ArrayList<>();
        for (User u : activeUsers) {
            if (!managerRole.equals(normalizeRole(u.getRole()))) continue;
            if (!matchesCommaSeparated(u.getAssignedBranch(), policy.getBranch())) continue;
            if (!matchesCommaSeparated(u.getAssignedProductType(), policy.getType())) continue;
            if (isValidEmail(u.getEmail())) {
                result.add(new Recipient(u.getEmail(), managerRole, u.getUsername()));
            }
        }
        return result;
    }

    private List<Recipient> resolveAssignedMemberForTeam(Policy policy, String team, Map<String, User> userByUsername) {
        List<Recipient> result = new ArrayList<>();
        if (policy.getCurrentAssignee() == null || policy.getCurrentAssignee().trim().isEmpty()) {
            return result;
        }
        User assignee = userByUsername.get(policy.getCurrentAssignee().trim().toLowerCase());
        if (assignee != null && normalizeRole(assignee.getRole()).contains(team.toUpperCase()) && isValidEmail(assignee.getEmail())) {
            result.add(new Recipient(assignee.getEmail(), normalizeRole(assignee.getRole()), assignee.getUsername()));
        }
        return result;
    }

    /**
     * Sales team has no manager; notify assigned Sales member and/or matching RM login(s).
     */
    private List<Recipient> resolveSalesMembersAndRmsForPolicy(Policy policy, List<User> activeUsers, Map<String, User> userByUsername) {
        List<Recipient> result = new ArrayList<>();

        // 1. Assigned Sales / RM member on policy.currentAssignee
        if (policy.getCurrentAssignee() != null && !policy.getCurrentAssignee().trim().isEmpty()) {
            User assignee = userByUsername.get(policy.getCurrentAssignee().trim().toLowerCase());
            if (assignee != null) {
                String role = normalizeRole(assignee.getRole());
                if ((role.equals("SALES") || role.equals("SALES_MEMBER") || role.equals("RM")) && isValidEmail(assignee.getEmail())) {
                    result.add(new Recipient(assignee.getEmail(), role, assignee.getUsername()));
                }
            }
        }

        // 2. Active RM (or Sales with assignedRm) logins matching this policy's rmName and branch
        if (hasValue(policy.getRmName())) {
            for (User u : activeUsers) {
                String role = normalizeRole(u.getRole());
                if (!role.equals("RM") && !role.equals("SALES") && !role.equals("SALES_MEMBER")) continue;
                if (!hasValue(u.getAssignedRm())) continue;
                if (!matchesCommaSeparated(u.getAssignedBranch(), policy.getBranch())) continue;
                if (matchesCommaSeparated(u.getAssignedRm(), policy.getRmName()) && isValidEmail(u.getEmail())) {
                    result.add(new Recipient(u.getEmail(), role, u.getUsername()));
                }
            }
        }

        return result;
    }

    private boolean matchesCommaSeparated(String userConfig, String policyValue) {
        if (!hasValue(userConfig)) return true;
        if (!hasValue(policyValue)) return false;
        String[] allowed = userConfig.split("\\s*,\\s*");
        for (String item : allowed) {
            if (item.trim().equalsIgnoreCase(policyValue.trim())) {
                return true;
            }
        }
        return false;
    }

    private boolean hasValue(String val) {
        return val != null && !val.trim().isEmpty() && !"null".equalsIgnoreCase(val.trim());
    }

    private String normalizeRole(String role) {
        if (role == null) return "";
        return role.trim().toUpperCase().replace("ROLE_", "");
    }

    private boolean isValidEmail(String email) {
        return email != null && EMAIL_PATTERN.matcher(email.trim()).matches();
    }

    private String safePolicyNo(Policy policy) {
        return policy.getPolicyNumber() != null ? policy.getPolicyNumber() : ("ID #" + policy.getId());
    }

    private String safeCustomerName(Policy policy) {
        if (policy != null && policy.getCustomer() != null) {
            String fn = policy.getCustomer().getFirstName() != null ? policy.getCustomer().getFirstName().trim() : "";
            String ln = policy.getCustomer().getLastName() != null ? policy.getCustomer().getLastName().trim() : "";
            String fullName = (fn + " " + ln).trim();
            if (!fullName.isEmpty()) {
                return fullName;
            }
        }
        return safePolicyNo(policy);
    }

    private String buildGreeting(List<Recipient> recipients, String fallback) {
        if (recipients != null && recipients.size() == 1 && recipients.get(0).displayName != null && !recipients.get(0).displayName.isEmpty()) {
            return recipients.get(0).displayName;
        }
        return fallback;
    }

    private static class Recipient {
        final String email;
        final String role;
        final String displayName;

        Recipient(String email, String role, String displayName) {
            this.email = email;
            this.role = role;
            this.displayName = displayName;
        }
    }
}
