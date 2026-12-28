package com.example.remoteportal.web;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.example.remoteportal.service.MailDeliveryService;
import com.example.remoteportal.web.CalculationTicketResource.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.*;
import org.springframework.mail.MailSendException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

class CalculationTicketResourceTest {
  private EmbeddedDatabase database;
  private final MailDeliveryService mail = mock(MailDeliveryService.class);
  private CalculationTicketResource resource;
  private static final UsernamePasswordAuthenticationToken ADMIN = person("operator", "ROLE_ADMIN"), ALICE = person("alice", "ROLE_CLIENT");

  @BeforeEach void open() {
    database = new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
    resource = new CalculationTicketResource(new JdbcTemplate(database), new ObjectMapper(), mail);
    resource.initialize(); resource.initialize();
  }
  @AfterEach void close() { database.shutdown(); }
  private static UsernamePasswordAuthenticationToken person(String name, String role) {
    return new UsernamePasswordAuthenticationToken(name, "", List.of(new SimpleGrantedAuthority(role)));
  }
  private static Ticket ticket(String id, String source, String reason, List<String> findings) {
    return new Ticket(id, source, "web", "1", "calc-motors", "Motor protection", "/calculators.html", reason, "31.25 A", "Hand calculation",
        findings, List.of(new Input("Motor current (A)", "25")), List.of("Conductor ampacity 3.125 A"));
  }
  private static String id() { return UUID.randomUUID().toString(); }
  private static HttpStatus refused(org.junit.jupiter.api.function.Executable call) {
    return HttpStatus.valueOf(assertThrows(ResponseStatusException.class, call).getStatusCode().value());
  }

  @Test void aPersonsReasonInputsAndResultReachTheDevelopers() {
    when(mail.configured()).thenReturn(true);
    var saved = resource.file(ALICE, ticket(id(), "USER", "Ten times too small", null));
    verify(mail).sendCalculationTicket(eq((String) saved.get("reference")), argThat(b -> b.contains("Ten times too small")
        && b.contains("Motor current (A): 25") && b.contains("3.125 A") && b.contains("Expected: 31.25 A") && b.contains("not a confirmed defect")));
    var row = resource.all(ADMIN).getFirst();
    assertEquals("NEW", row.get("status")); assertEquals("alice", row.get("username"));
    assertEquals("Ten times too small", ((Map<?, ?>) row.get("detail")).get("reason"));
  }
  @Test void anAiFindingIsEnoughButSomeReasoningIsRequired() {
    resource.file(ALICE, ticket(id(), "AI_ASSIST", "", List.of("The result shows NaN.")));
    assertEquals(HttpStatus.BAD_REQUEST, refused(() -> resource.file(ALICE, ticket(id(), "USER", "  ", List.of(" ")))));
    assertEquals(1, resource.all(ADMIN).size());
  }
  @Test void sendingAgainGivesTheFirstTicketAndRepeatsAreCounted() {
    when(mail.configured()).thenReturn(true);
    String id = id();
    assertEquals(resource.file(ALICE, ticket(id, "USER", "Wrong", null)), resource.file(ALICE, ticket(id, "USER", "Wrong", null)));
    verify(mail, times(1)).sendCalculationTicket(anyString(), anyString());
    assertEquals(HttpStatus.CONFLICT, refused(() -> resource.file(person("bob", "ROLE_CLIENT"), ticket(id, "USER", "Wrong", null))));
    resource.file(person("bob", "ROLE_CLIENT"), ticket(id(), "USER", "Also wrong", null));
    assertTrue(resource.all(ADMIN).stream().allMatch(r -> r.get("sameCount").equals(2)));
  }
  @Test void aMailFailureDoesNotLoseTheTicket() {
    when(mail.configured()).thenReturn(true);
    doThrow(new MailSendException("test")).when(mail).sendCalculationTicket(anyString(), anyString());
    assertEquals(true, resource.file(ALICE, ticket(id(), "USER", "Wrong", null)).get("saved"));
  }
  @Test void limitsAndAccess() {
    assertEquals(HttpStatus.UNAUTHORIZED, refused(() -> resource.file(null, ticket(id(), "USER", "Wrong", null))));
    assertEquals(HttpStatus.BAD_REQUEST, refused(() -> resource.file(ALICE, ticket("not-an-id", "USER", "Wrong", null))));
    assertEquals(HttpStatus.BAD_REQUEST, refused(() -> resource.file(ALICE, ticket(id(), "ADMIN", "Wrong", null))));
    assertEquals(HttpStatus.BAD_REQUEST, refused(() -> resource.file(ALICE, ticket(id(), "USER", "a".repeat(2001), null))));
    assertEquals(HttpStatus.FORBIDDEN, refused(() -> resource.all(ALICE)));
    for (int i = 0; i < CalculationTicketResource.DAILY_LIMIT; i++) resource.file(ALICE, ticket(id(), "USER", "Wrong", null));
    assertEquals(HttpStatus.TOO_MANY_REQUESTS, refused(() -> resource.file(ALICE, ticket(id(), "USER", "Wrong", null))));
  }
  @Test void closingStartsTheClockEditingKeepsItAndReopeningClearsIt() {
    var db = new JdbcTemplate(database);
    String id = id(); resource.file(ALICE, ticket(id, "USER", "Wrong", null));
    assertNull(resource.all(ADMIN).getFirst().get("deletedOn"));
    resource.review(ADMIN, id, new Review("FIXED", ""));
    db.update("update calculation_ticket set closed_at=timestamp '2027-01-31 12:00:00'");
    assertEquals("2027-07-31", resource.review(ADMIN, id, new Review("NOT_A_DEFECT", "Checked")).get("deletedOn"));
    assertNull(resource.review(ADMIN, id, new Review("REVIEWING", "")).get("deletedOn"));
    db.update("update calculation_ticket set status='FIXED',updated_at=timestamp '2027-02-10 12:00:00'");
    resource.initialize();
    assertEquals("2027-08-10", resource.all(ADMIN).getFirst().get("deletedOn"));
  }
  @Test void onlyAnAdministratorChangesTheStatus() {
    String id = id(); resource.file(ALICE, ticket(id, "USER", "Wrong", null));
    assertEquals(HttpStatus.FORBIDDEN, refused(() -> resource.review(ALICE, id, new Review("FIXED", ""))));
    assertEquals(HttpStatus.BAD_REQUEST, refused(() -> resource.review(ADMIN, id, new Review("DELETED", ""))));
    assertEquals(HttpStatus.NOT_FOUND, refused(() -> resource.review(ADMIN, id(), new Review("FIXED", ""))));
    resource.review(ADMIN, id, new Review("CONFIRMED", "Decimal point"));
    assertEquals("Decimal point", resource.all(ADMIN).getFirst().get("note"));
  }
}
