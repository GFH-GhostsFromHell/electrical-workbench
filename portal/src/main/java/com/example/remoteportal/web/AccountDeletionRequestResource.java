package com.example.remoteportal.web;

import jakarta.annotation.PostConstruct;
import java.security.Principal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.example.remoteportal.service.ClientAccountStore;

/** Durable intake and review status. Status changes do not erase data or cancel billing. */
@RestController
public class AccountDeletionRequestResource {
  private static final Set<String> STAGES = Set.of("RECEIVED","REVIEWING","WAITING_FOR_CUSTOMER","BILLING_OR_PROVIDER_REVIEW","SHARED_RECORD_REVIEW");
  private final JdbcTemplate db;
  private final ClientAccountStore accounts;
  public AccountDeletionRequestResource(JdbcTemplate db, ClientAccountStore accounts) {
    this.db = db; this.accounts = accounts;
  }
  @PostConstruct
  void initialize() {
    db.execute("create table if not exists account_deletion_request (username varchar(255) primary key, requested_at timestamp not null)");
    db.execute("alter table account_deletion_request add column if not exists review_stage varchar(40) default 'RECEIVED' not null");
    db.execute("alter table account_deletion_request add column if not exists review_updated_at timestamp");
    db.execute("alter table account_deletion_request add column if not exists review_updated_by varchar(255)");
  }
  private String customer(Principal principal) {
    if (principal == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    try {
      Map<String,Object> account = accounts.get(principal.getName());
      if (!Boolean.TRUE.equals(account.get("enabled"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
      return (String) account.get("username");
    } catch (org.springframework.security.core.userdetails.UsernameNotFoundException missing) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This request requires a customer account.");
    }
  }
  @PostMapping(value="/api/profile/account-deletion-request", headers="X-Workbench-Deletion=1")
  public Map<String,Object> request(Principal principal) {
    String username = customer(principal);
    try {
      db.update("insert into account_deletion_request (username, requested_at) values (?, ?)", username, Timestamp.from(Instant.now()));
    } catch (org.springframework.dao.DuplicateKeyException alreadyRequested) {
      // Preserve original timestamp and review stage.
    }
    return current(username);
  }
  @GetMapping("/api/profile/account-deletion-request")
  public Map<String,Object> status(Principal principal) { return current(customer(principal)); }
  private Map<String,Object> current(String username) {
    List<Map<String,Object>> rows = db.query(
      "select requested_at,review_stage from account_deletion_request where username=?",
      (rs,n)->Map.<String,Object>of("requested",true,"requestedAt",rs.getTimestamp(1).toInstant().toString(),
          "stage",rs.getString(2),"message",message(rs.getString(2))), username);
    return rows.isEmpty()?Map.of("requested",false,"stage","NONE","message","No pending deletion request was found."):rows.getFirst();
  }
  private static String message(String stage) {
    return switch(stage) {
      case "REVIEWING" -> "Your deletion request is being reviewed. Data has not yet been deleted.";
      case "WAITING_FOR_CUSTOMER" -> "Support needs to verify additional information. Check your registered email or contact support.";
      case "BILLING_OR_PROVIDER_REVIEW" -> "Billing or linked service records require review before deletion. This status does not cancel payments.";
      case "SHARED_RECORD_REVIEW" -> "Shared or enterprise records require ownership and retention review before deletion.";
      default -> "Deletion request recorded. Account and associated data have not yet been deleted.";
    };
  }
  @GetMapping("/api/admin/account-deletion-requests")
  public List<Map<String,Object>> pending() {
    return db.queryForList("select username, requested_at, review_stage, review_updated_at, review_updated_by from account_deletion_request order by requested_at");
  }
  public record Review(String username, String stage) {}
  @PostMapping(value="/api/admin/account-deletion-requests/review", headers="X-Workbench-Deletion=1")
  public Map<String,Object> review(Authentication actor, @RequestBody Review review) {
    if (actor == null || !actor.isAuthenticated() ||
        actor.getAuthorities().stream().noneMatch(a -> "ROLE_ADMIN".equals(a.getAuthority())))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    if (review == null || review.username() == null || review.username().isBlank()
        || review.stage() == null || !STAGES.contains(review.stage()))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid review stage or account.");
    int updated = db.update("update account_deletion_request set review_stage=?, review_updated_at=?, review_updated_by=? where username=?",
      review.stage(), Timestamp.from(Instant.now()), actor.getName(), review.username());
    if (updated != 1) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No pending request for that exact account.");
    return Map.of("updated",true,"stage",review.stage());
  }
}
