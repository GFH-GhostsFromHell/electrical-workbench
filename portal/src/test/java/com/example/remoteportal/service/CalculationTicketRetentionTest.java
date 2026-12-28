package com.example.remoteportal.service;

import static org.junit.jupiter.api.Assertions.*;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.*;

class CalculationTicketRetentionTest {
  private static final Instant NOW = Instant.parse("2027-08-31T04:15:00Z");
  private EmbeddedDatabase database;
  private JdbcTemplate db;
  private CalculationTicketRetention retention;

  @BeforeEach void open() {
    database = new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
    db = new JdbcTemplate(database);
    db.execute("create table calculation_ticket(id varchar(36) primary key,username varchar(255),status varchar(20),closed_at timestamp)");
    db.execute("create table client_account(username varchar(255) primary key)");
    db.update("insert into client_account values('alice')");
    retention = new CalculationTicketRetention(db, "operator");
  }
  @AfterEach void close() { database.shutdown(); }
  private void ticket(String id, String user, String status, String closed) {
    db.update("insert into calculation_ticket values(?,?,?,?)", id, user, status, closed == null ? null : Timestamp.from(Instant.parse(closed)));
  }
  private List<String> left() { return db.queryForList("select id from calculation_ticket order by id", String.class); }

  @Test void onlyTicketsClosedForSixMonthsAreRemoved() {
    ticket("fixed-old", "alice", "FIXED", "2027-02-28T04:15:00Z");
    ticket("fixed-recent", "alice", "FIXED", "2027-02-28T04:15:01Z");
    ticket("not-a-defect-old", "alice", "NOT_A_DEFECT", "2026-12-01T00:00:00Z");
    ticket("no-date", "alice", "FIXED", null);
    for (String open : List.of("NEW", "REVIEWING", "CONFIRMED")) ticket(open, "alice", open, null);
    ticket("reopened", "alice", "REVIEWING", "2026-01-01T00:00:00Z");
    assertEquals(2, retention.run(NOW));
    assertEquals(List.of("CONFIRMED", "NEW", "REVIEWING", "fixed-recent", "no-date", "reopened"), left());
    assertEquals(0, retention.run(NOW));
  }
  @Test void aDeletedAccountsTicketsGoButTheAdministratorsStay() {
    ticket("a", "Alice", "NEW", null); ticket("b", "gone", "NEW", null); ticket("c", "Operator", "NEW", null);
    assertEquals(1, retention.run(NOW));
    assertEquals(List.of("a", "c"), left());
  }
  @Test void anEmptyAccountTableRemovesNothing() {
    db.update("delete from client_account"); ticket("a", "alice", "NEW", null);
    assertEquals(0, retention.run(NOW));
  }
}
