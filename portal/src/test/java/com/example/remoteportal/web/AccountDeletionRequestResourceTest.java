package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccountDeletionRequestResourceTest {
  @Test void requestsAreAuthenticatedCanonicalAndIdempotent() {
    var database = new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
    try {
      var accounts = mock(ClientAccountStore.class);
      when(accounts.get("ALICE")).thenReturn(Map.of("username","alice","enabled",true));
      when(accounts.get("alice")).thenReturn(Map.of("username","alice","enabled",true));
      when(accounts.get("disabled")).thenReturn(Map.of("username","disabled","enabled",false));
      when(accounts.get("unknown")).thenThrow(new org.springframework.security.core.userdetails.UsernameNotFoundException("unknown"));
      var resource = new AccountDeletionRequestResource(new JdbcTemplate(database), accounts);
      resource.initialize();
      assertThrows(ResponseStatusException.class, () -> resource.request(null));
      assertThrows(ResponseStatusException.class, () -> resource.request(() -> "disabled"));
      assertThrows(ResponseStatusException.class, () -> resource.request(() -> "unknown"));
      assertEquals(true, resource.request(() -> "ALICE").get("requested"));
      assertEquals(true, resource.request(() -> "alice").get("requested"));
      assertEquals(1, resource.pending().size());
      assertEquals("alice", new JdbcTemplate(database).queryForObject("select username from account_deletion_request",String.class));
    } finally { database.shutdown(); }
  }
}
