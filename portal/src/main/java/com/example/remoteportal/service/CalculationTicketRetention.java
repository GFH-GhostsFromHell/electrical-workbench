package com.example.remoteportal.service;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneOffset;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Removes calculation tickets six months after they were closed (owner's decision, 2026-12-28), and the tickets of an account that
 * no longer exists. An open ticket of an existing account is never removed, whatever its age. Reopening a ticket clears its clock.
 */
@Service
public class CalculationTicketRetention {
  public static final int MONTHS = 6;
  private static final Logger LOG = LoggerFactory.getLogger(CalculationTicketRetention.class);
  private final JdbcTemplate db;
  private final String adminUser;

  public CalculationTicketRetention(JdbcTemplate db, @Value("${app.admin.username:admin}") String adminUser) {
    this.db = db; this.adminUser = adminUser;
  }

  @Scheduled(cron = "0 15 4 * * *", zone = "UTC") public void daily() { run(Instant.now()); }

  /** Returns how many tickets were removed. */
  public int run(Instant now) {
    Timestamp limit = Timestamp.from(now.atZone(ZoneOffset.UTC).minusMonths(MONTHS).toInstant());
    int expired = db.update("delete from calculation_ticket where status in ('FIXED','NOT_A_DEFECT') and closed_at is not null and closed_at<=?", limit);
    // The administrator is not a customer account. With no accounts at all something is wrong, so nothing is treated as deleted.
    int orphaned = db.update("""
        delete from calculation_ticket where lower(username)<>lower(?) and exists (select 1 from client_account)
          and not exists (select 1 from client_account a where lower(a.username)=lower(calculation_ticket.username))
        """, adminUser);
    if (expired + orphaned > 0) LOG.info("Calculation ticket cleanup removed {} closed for six months and {} of deleted accounts", expired, orphaned);
    return expired + orphaned;
  }
}
