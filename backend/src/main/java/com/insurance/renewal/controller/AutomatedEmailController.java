package com.insurance.renewal.controller;

import com.insurance.renewal.entity.AutomatedEmailLog;
import com.insurance.renewal.repository.AutomatedEmailLogRepository;
import com.insurance.renewal.service.PendingActionEmailSchedulerService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/automated-emails")
@CrossOrigin(origins = { "http://localhost:4200", "http://localhost", "https://renewal.shareindiainsurance.com" })
public class AutomatedEmailController {

    private static final ZoneId IST_ZONE = ZoneId.of("Asia/Kolkata");

    @Autowired
    private PendingActionEmailSchedulerService schedulerService;

    @Autowired
    private AutomatedEmailLogRepository automatedEmailLogRepository;

    @GetMapping("/logs")
    @PreAuthorize("hasAuthority('ADMIN') or hasRole('ADMIN')")
    public ResponseEntity<List<AutomatedEmailLog>> getRecentLogs() {
        return ResponseEntity.ok(automatedEmailLogRepository.findTop200ByOrderBySentAtDesc());
    }

    @PostMapping("/run")
    @PreAuthorize("hasAuthority('ADMIN') or hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> triggerNow(@RequestParam(value = "date", required = false) String dateStr) {
        LocalDate targetDate = (dateStr != null && !dateStr.trim().isEmpty())
                ? LocalDate.parse(dateStr.trim())
                : LocalDate.now(IST_ZONE);
        return ResponseEntity.ok(schedulerService.runPendingActionEmailCheck(targetDate));
    }
}
