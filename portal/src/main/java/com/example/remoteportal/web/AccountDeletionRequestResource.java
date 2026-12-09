package com.example.remoteportal.web;

import jakarta.annotation.PostConstruct;
import java.security.Principal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.example.remoteportal.service.ClientAccountStore;

/** Durable request intake only. An authorized human must verify and process deletion. */
@RestController
public class AccountDeletionRequestResource {
  private final JdbcTemplate db;
  private final ClientAccountStore accounts;

  public AccountDeletionRequestResource(JdbcTemplate db, ClientAccountStore accounts) {
    this.db = db;
    this.accounts = accounts;
  }

  @PostConstruct
  void initialize() {
    db.execute("create table if not exists account_deletion_request (username varchar(255) primary key, requested_at timestamp not null)");
  }

  @PostMapping(value="/api/profile/account-deletion-request", headers="X-Workbench-Deletion=1")
  public Map<String,Object> request(Principal principal) {
    if (principal == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    String username;
    try {
      Map<String,Object> account = accounts.get(principal.getName());
      if (!Boolean.TRUE.equals(account.get("enabled"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
      username = (String) account.get("username");
    } catch (org.springframework.security.core.userdetails.UsernameNotFoundException missing) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This request requires a customer account.");
    }
    try {
      db.update("insert into account_deletion_request (username, requested_at) values (?, ?)", username, Timestamp.from(Instant.now()));
    } catch (org.springframework.dao.DuplicateKeyException alreadyRequested) {
      // Retries are idempotent. Keep the original timestamp.
    }
    return Map.of("requested", true, "message", "Deletion request recorded. Account and associated data have not yet been deleted.");
  }

  @GetMapping("/api/admin/account-deletion-requests")
  public List<Map<String,Object>> pending() {
    return db.queryForList("select username, requested_at from account_deletion_request order by requested_at");
  }
}
