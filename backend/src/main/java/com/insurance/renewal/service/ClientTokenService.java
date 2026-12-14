package com.insurance.renewal.service;

import com.insurance.renewal.entity.ClientAccount;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;

@Service
public class ClientTokenService {

    public static final long TOKEN_TTL_SECONDS = 86400L; // 24 hours
    private static final String HMAC_ALGO = "HmacSHA256";

    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
    private final byte[] secretKeyBytes;

    public ClientTokenService(
            @Value("${client.portal.secret:ShareIndiaInsuranceClientPortalSecretKey_2026_SIIBPL_9f8a7b6c5d4e}") String secret) {
        String envSecret = System.getenv("CLIENT_PORTAL_SECRET");
        String effective = (envSecret != null && !envSecret.isBlank()) ? envSecret.trim() : secret;
        this.secretKeyBytes = effective.getBytes(StandardCharsets.UTF_8);
    }

    public String hashPassword(String rawPassword) {
        return passwordEncoder.encode(rawPassword);
    }

    public boolean verifyPassword(String rawPassword, String storedPassword) {
        if (rawPassword == null || storedPassword == null || storedPassword.isEmpty()) {
            return false;
        }
        if (storedPassword.startsWith("$2a$") || storedPassword.startsWith("$2b$") || storedPassword.startsWith("$2y$")) {
            return passwordEncoder.matches(rawPassword, storedPassword);
        }
        return MessageDigest.isEqual(
                rawPassword.getBytes(StandardCharsets.UTF_8),
                storedPassword.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(ClientAccount account) {
        long now = Instant.now().getEpochSecond();
        long exp = now + TOKEN_TTL_SECONDS;
        String payload = account.getId() + "|" + sanitize(account.getLoginId()) + "|"
                + sanitize(account.getCustomerCode()) + "|" + now + "|" + exp;
        String payloadB64 = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        String signatureB64 = sign(payloadB64);
        return payloadB64 + "." + signatureB64;
    }

    public ClientSession parseAndVerify(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return null;
        }
        String token = rawToken.trim();
        if (token.regionMatches(true, 0, "Bearer ", 0, 7)) {
            token = token.substring(7).trim();
        }
        int dotIdx = token.indexOf('.');
        if (dotIdx <= 0 || dotIdx >= token.length() - 1) {
            return null;
        }
        String payloadB64 = token.substring(0, dotIdx);
        String providedSig = token.substring(dotIdx + 1);
        String expectedSig = sign(payloadB64);

        if (!MessageDigest.isEqual(
                providedSig.getBytes(StandardCharsets.UTF_8),
                expectedSig.getBytes(StandardCharsets.UTF_8))) {
            return null;
        }

        try {
            String payload = new String(Base64.getUrlDecoder().decode(payloadB64), StandardCharsets.UTF_8);
            String[] parts = payload.split("\\|");
            if (parts.length != 5) {
                return null;
            }
            long accountId = Long.parseLong(parts[0]);
            String loginId = parts[1];
            String customerCode = parts[2];
            long exp = Long.parseLong(parts[4]);

            if (Instant.now().getEpochSecond() > exp) {
                return null;
            }
            return new ClientSession(accountId, loginId, customerCode, exp);
        } catch (Exception e) {
            return null;
        }
    }

    private String sanitize(String s) {
        return s == null ? "" : s.replace("|", "").trim();
    }

    private String sign(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGO);
            mac.init(new SecretKeySpec(secretKeyBytes, HMAC_ALGO));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to sign client portal token", e);
        }
    }

    public static class ClientSession {
        private final long accountId;
        private final String loginId;
        private final String customerCode;
        private final long expiresAtEpochSec;

        public ClientSession(long accountId, String loginId, String customerCode, long expiresAtEpochSec) {
            this.accountId = accountId;
            this.loginId = loginId;
            this.customerCode = customerCode;
            this.expiresAtEpochSec = expiresAtEpochSec;
        }

        public long getAccountId() {
            return accountId;
        }

        public String getLoginId() {
            return loginId;
        }

        public String getCustomerCode() {
            return customerCode;
        }

        public long getExpiresAtEpochSec() {
            return expiresAtEpochSec;
        }
    }
}
