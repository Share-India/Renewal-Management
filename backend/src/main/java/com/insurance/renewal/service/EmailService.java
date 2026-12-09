package com.insurance.renewal.service;

import com.insurance.renewal.entity.Policy;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

@Service
public class EmailService {

    @Autowired
    private JavaMailSender mailSender;

    @Value("${spring.mail.username}")
    private String fromEmail;

    public void sendCustomerRenewalEmail(Policy policy, String agentName) {
        if (policy.getCustomer() == null || policy.getCustomer().getEmail() == null || policy.getCustomer().getEmail().isEmpty()) {
            throw new RuntimeException("Customer email address is missing.");
        }

        String customerName = policy.getCustomer().getFirstName() + " " + policy.getCustomer().getLastName();
        String policyType = policy.getType() != null ? policy.getType() : "Insurance";
        String policyEndDate = policy.getExpiryDate() != null ? policy.getExpiryDate().format(DateTimeFormatter.ofPattern("dd-MM-yyyy")) : "N/A";
        String policyNumber = policy.getPolicyNumber() != null ? policy.getPolicyNumber() : "N/A";
        String productName = policy.getProductName() != null ? policy.getProductName() : "N/A";
        
        String[] ccArray = {
            "pranav.mandal@shareindia.co.in",
            "shubham.shejul@shareindia.co.in"
        };

        String subject = "Intimation for " + policyType + " Policy Renewal Due on " + policyEndDate;
        
        String body = "Dear " + customerName + ",\n\n" +
                "Greetings from Share India Insurance Brokers Pvt. Ltd.\n\n" +
                "This is " + agentName + " from the Renewal Department.\n\n" +
                "We would like to inform you that your " + policyType + " Policy is due for renewal on " + policyEndDate + ". " +
                "To ensure continuity of coverage and uninterrupted policy benefits, we request you to kindly review the policy details mentioned below and plan the renewal accordingly.\n\n" +
                "Policy Details:\n\n" +
                "• Policy No.: " + policyNumber + "\n" +
                "• Insurance Type: " + policyType + "\n" +
                "• Product: " + productName + "\n" +
                "• Renewal Due Date: " + policyEndDate + "\n\n" +
                "In case you require any assistance regarding the renewal process, premium details, or policy benefits, please feel free to contact us. We will be glad to assist you.\n\n" +
                "Thank you for choosing Share India Insurance Brokers Pvt. Ltd. We look forward to serving you.\n\n" +
                "Warm Regards,\n\n" +
                agentName + "\n" +
                "Renewal Department\n" +
                "Share India Insurance Brokers Pvt. Ltd.";

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromEmail);
        message.setTo(policy.getCustomer().getEmail().toLowerCase());
        message.setCc(ccArray);
        message.setSubject(subject);
        message.setText(body);

        mailSender.send(message);
    }

    public void sendRmEmail(Policy policy, String agentName) {
        if (policy.getRmEmail() == null || policy.getRmEmail().trim().isEmpty()) {
            throw new RuntimeException("RM email address is missing or not configured for this policy.");
        }

        String customerName = policy.getCustomer() != null ? policy.getCustomer().getFirstName() + " " + policy.getCustomer().getLastName() : "Customer";
        String policyType = policy.getType() != null ? policy.getType() : "Insurance";
        String policyEndDate = policy.getExpiryDate() != null ? policy.getExpiryDate().format(DateTimeFormatter.ofPattern("dd-MM-yyyy")) : "N/A";
        String premium = policy.getDuePremium() != null ? policy.getDuePremium().toString() : "N/A";
        String associateName = policy.getAssociateName() != null ? policy.getAssociateName() : "N/A";
        String rmName = policy.getRmName() != null ? policy.getRmName() : "RM";

        String subject = "Insurance Policy Renewal – " + customerName + " – " + policyEndDate;
        
        String body = "Dear Sir/Madam,\n" +
                rmName + "\n\n" +
                "This is to bring to your notice that the below-mentioned insurance policy is due for renewal " + policyEndDate + ".\n\n" +
                "We request you to review the policy details and confirm if any changes or amendments are required at the time of renewal. This will enable us to complete the renewal process without any delay or lapse in coverage.\n\n" +
                "Policy Details:\n" +
                "• Insured Name: " + customerName + "\n" +
                "• Type of Policy: " + policyType + "\n" +
                "• Renewal Date: " + policyEndDate + "\n" +
                "• Premium: " + premium + "\n" +
                "• Associate Name: " + associateName + "\n\n" +
                "We look forward to your prompt response and confirmation regarding the renewal, along with details of any changes required.\n\n" +
                "Regards,\n" +
                agentName + "\n" +
                "Renewal Department\n" +
                "Share India Insurance Brokers Pvt Ltd";

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromEmail);
        message.setTo(policy.getRmEmail().toLowerCase().trim());
        message.setSubject(subject);
        message.setText(body);

        mailSender.send(message);
    }

    public void sendPendingActionHtmlEmail(String[] toEmails, String subject, String htmlBody) throws Exception {
        if (toEmails == null || toEmails.length == 0) {
            throw new IllegalArgumentException("At least one recipient email is required.");
        }
        MimeMessage mimeMessage = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, false, "UTF-8");
        helper.setFrom(fromEmail);
        helper.setTo(toEmails);
        helper.setSubject(subject);
        helper.setText(htmlBody, true);
        mailSender.send(mimeMessage);
    }

    public String buildPendingActionHtmlEmail(
            Policy policy,
            String alertBadge,
            String accentColor,
            String heading,
            String recipientGreeting,
            String introParagraph,
            String actionRequiredText,
            String milestoneInfo) {

        DateTimeFormatter df = DateTimeFormatter.ofPattern("dd-MM-yyyy");
        String customerName = "N/A";
        String customerPhone = "N/A";
        String customerEmail = "N/A";
        if (policy.getCustomer() != null) {
            String fn = policy.getCustomer().getFirstName() != null ? policy.getCustomer().getFirstName().trim() : "";
            String ln = policy.getCustomer().getLastName() != null ? policy.getCustomer().getLastName().trim() : "";
            String combined = (fn + " " + ln).trim();
            if (!combined.isEmpty()) customerName = combined;
            if (policy.getCustomer().getPhone() != null && !policy.getCustomer().getPhone().trim().isEmpty()) {
                customerPhone = policy.getCustomer().getPhone().trim();
            }
            if (policy.getCustomer().getEmail() != null && !policy.getCustomer().getEmail().trim().isEmpty()) {
                customerEmail = policy.getCustomer().getEmail().trim();
            }
        }

        String custCode = firstNonBlank(
                policy.getCustomerCode(),
                policy.getCustomer() != null ? policy.getCustomer().getCustomerCode() : null,
                "N/A"
        );
        String policyNumber = firstNonBlank(policy.getPolicyNumber(), "N/A");
        String policyType = firstNonBlank(policy.getType(), "N/A");
        String productName = firstNonBlank(policy.getProductName(), "N/A");
        String insurerName = firstNonBlank(policy.getInsuranceName(), "N/A");
        String branch = firstNonBlank(policy.getBranch(), "N/A");
        String startDate = formatDate(policy.getPolicyStartDate(), df);
        LocalDate endDt = policy.getExpiryDate() != null ? policy.getExpiryDate() : policy.getPolicyEndDate();
        String endDate = formatDate(endDt, df);
        BigDecimal premVal = policy.getDuePremium() != null ? policy.getDuePremium() : policy.getAmount();
        String premiumFormatted = formatCurrency(premVal);
        String rmName = firstNonBlank(policy.getRmName(), "N/A");
        String pospName = firstNonBlank(policy.getAssociateName(), policy.getPospName(), "N/A");
        String currentTeam = firstNonBlank(policy.getTargetTeam(), "RENEWER");
        String currentAssignee = firstNonBlank(policy.getCurrentAssignee(), "Unassigned");
        String routedDate = formatDate(policy.getRoutedAt(), df);
        String status = firstNonBlank(policy.getStatus(), "ACTIVE");

        StringBuilder rows = new StringBuilder();
        appendRow(rows, "Customer Code", custCode);
        appendRow(rows, "Policy Number", policyNumber);
        appendRow(rows, "Insured / Customer Name", customerName);
        appendRow(rows, "Customer Contact", customerPhone + (customerEmail.equals("N/A") ? "" : " | " + customerEmail));
        appendRow(rows, "Insurance Type", policyType);
        appendRow(rows, "Product Name", productName);
        appendRow(rows, "Insurance Company", insurerName);
        appendRow(rows, "Branch", branch);
        appendRow(rows, "Policy Start Date", startDate);
        appendRow(rows, "Policy End / Expiry Date", endDate);
        appendRow(rows, "Renewal Premium / Amount", premiumFormatted);
        appendRow(rows, "Relationship Manager (RM)", rmName);
        appendRow(rows, "Associate / POSP", pospName);
        appendRow(rows, "Current Team / Handler", currentTeam + " (" + currentAssignee + ")");
        if (!"N/A".equals(routedDate)) {
            appendRow(rows, "Routed On Date", routedDate);
        }
        appendRow(rows, "Policy Status", status);

        String safeAccent = accentColor != null ? accentColor : "#1e40af";

        return "<!DOCTYPE html>" +
                "<html><head><meta charset=\"UTF-8\"></head>" +
                "<body style=\"margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Arial,Helvetica,sans-serif;color:#1f2937;\">" +
                "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background-color:#f4f6f9;padding:24px 12px;\">" +
                "<tr><td align=\"center\">" +
                "<table role=\"presentation\" width=\"640\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:640px;width:100%;background-color:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 4px 12px rgba(0,0,0,0.06);\">" +

                // Header
                "<tr><td style=\"background:linear-gradient(135deg,#0f172a 0%," + safeAccent + " 100%);padding:24px 28px;color:#ffffff;\">" +
                "<div style=\"font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;opacity:0.9;margin-bottom:6px;\">Share India Insurance Brokers Pvt. Ltd.</div>" +
                "<div style=\"display:inline-block;background-color:rgba(255,255,255,0.18);color:#ffffff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;letter-spacing:0.6px;text-transform:uppercase;margin-bottom:10px;\">" + escapeHtml(alertBadge) + "</div>" +
                "<h1 style=\"margin:0;font-size:20px;line-height:1.35;font-weight:700;color:#ffffff;\">" + escapeHtml(heading) + "</h1>" +
                (milestoneInfo != null && !milestoneInfo.isEmpty()
                        ? "<div style=\"margin-top:6px;font-size:13px;color:rgba(255,255,255,0.9);\">" + escapeHtml(milestoneInfo) + "</div>"
                        : "") +
                "</td></tr>" +

                // Body
                "<tr><td style=\"padding:26px 28px 18px 28px;\">" +
                "<p style=\"margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#111827;\">Dear <strong>" + escapeHtml(recipientGreeting) + "</strong>,</p>" +
                "<p style=\"margin:0 0 18px 0;font-size:14px;line-height:1.65;color:#374151;\">" + escapeHtml(introParagraph) + "</p>" +

                // Action Required Callout
                "<div style=\"background-color:#fefce8;border-left:4px solid " + safeAccent + ";border-radius:6px;padding:14px 16px;margin:0 0 22px 0;\">" +
                "<div style=\"font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:" + safeAccent + ";margin-bottom:4px;\">Action Required</div>" +
                "<div style=\"font-size:13.5px;line-height:1.55;color:#1f2937;\">" + escapeHtml(actionRequiredText) + "</div>" +
                "</div>" +

                // Policy Details Table
                "<div style=\"font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#374151;margin-bottom:10px;\">Policy Details</div>" +
                "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse;border:1px solid #e5e7eb;border-radius:6px;overflow:hidden;font-size:13px;\">" +
                rows +
                "</table>" +

                // Closing
                "<p style=\"margin:22px 0 6px 0;font-size:13.5px;line-height:1.6;color:#374151;\">Kindly log in to the Policy Renewal Management System and take the necessary action at the earliest to ensure smooth and timely policy renewal.</p>" +
                "<p style=\"margin:16px 0 0 0;font-size:13.5px;line-height:1.6;color:#111827;\">Warm Regards,<br><strong>Renewal Management System</strong><br>Share India Insurance Brokers Pvt. Ltd.</p>" +
                "</td></tr>" +

                // Disclaimer Footer
                "<tr><td style=\"background-color:#f8fafc;border-top:1px solid #e5e7eb;padding:16px 28px;\">" +
                "<p style=\"margin:0;font-size:11.5px;line-height:1.55;color:#64748b;\">" +
                "<strong>Disclaimer:</strong> This is an automated system-generated email sent from the Share India Policy Renewal Management System (" + escapeHtml(fromEmail) + "). " +
                "Please do not reply directly to this email. If the required action has already been completed, kindly disregard this notification or contact your System Administrator for any discrepancy." +
                "</p>" +
                "</td></tr>" +

                "</table>" +
                "</td></tr></table></body></html>";
    }

    private void appendRow(StringBuilder sb, String label, String value) {
        sb.append("<tr>")
          .append("<td style=\"padding:9px 12px;width:40%;background-color:#f9fafb;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;\">")
          .append(escapeHtml(label))
          .append("</td>")
          .append("<td style=\"padding:9px 12px;width:60%;background-color:#ffffff;border-bottom:1px solid #e5e7eb;color:#111827;font-weight:500;\">")
          .append(escapeHtml(value))
          .append("</td>")
          .append("</tr>");
    }

    private String formatDate(LocalDate date, DateTimeFormatter df) {
        return date != null ? date.format(df) : "N/A";
    }

    private String formatCurrency(BigDecimal value) {
        if (value == null) return "N/A";
        NumberFormat nf = NumberFormat.getNumberInstance(new Locale("en", "IN"));
        nf.setMinimumFractionDigits(2);
        nf.setMaximumFractionDigits(2);
        return "Rs. " + nf.format(value);
    }

    private String firstNonBlank(String... values) {
        if (values == null) return "N/A";
        for (String v : values) {
            if (v != null && !v.trim().isEmpty()) {
                return v.trim();
            }
        }
        return "N/A";
    }

    private String escapeHtml(String input) {
        if (input == null) return "";
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
