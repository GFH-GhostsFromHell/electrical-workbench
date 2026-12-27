package com.example.remoteportal.web;

import com.example.remoteportal.service.ChatGptWebService;
import com.example.remoteportal.service.PortalStore;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ChatGptWebResourceTest {
  private final ChatGptWebService chat=mock(ChatGptWebService.class);
  private final PortalStore portal=mock(PortalStore.class);
  private final ChatGptWebResource resource=new ChatGptWebResource(chat,portal);
  private final Principal user=()->"synthetic";
  private void feature(Boolean on){when(portal.effective("synthetic")).thenReturn(on==null?Map.of():Map.of("ASK_CHATGPT",on));
    when(chat.status("synthetic")).thenReturn(new ChatGptWebService.WebStatus(true,true,true,true,"Test","t@example.invalid","ok","https://chatgpt.com/settings/usage"));}

  @Test void turnedOffAccountCannotReachTheProvider() throws Exception {
    for(Boolean state:new Boolean[]{false,null}){feature(state);
      var request=new ChatGptWebResource.RespondRequest("m",List.of(new ChatGptWebService.ChatLine("user","hi")));
      assertEquals(403,assertThrows(ResponseStatusException.class,()->resource.respond(user,request)).getStatusCode().value());
      assertEquals(403,assertThrows(ResponseStatusException.class,()->resource.models(user)).getStatusCode().value());
      assertTrue(resource.connect(user,new MockHttpSession()).getUrl().contains("error="));
      assertTrue(resource.callback(user,new MockHttpSession(),"s","c",null).getUrl().contains("error="));
      var status=resource.status(user);assertFalse(status.sharingEnabled());assertTrue(status.connected());
    }
    verify(chat,never()).respond(any(),any(),any());verify(chat,never()).models(any());
    verify(chat,never()).begin(any(),any());verify(chat,never()).complete(any(),any(),any(),any(),any());
  }
  @Test void turnedOffAccountCanStillDisconnect(){feature(false);resource.disconnect(user);verify(chat).disconnect("synthetic");}
  @Test void enabledAccountIsUnchanged() throws Exception {
    feature(true);when(chat.respond(eq("synthetic"),eq("m"),any())).thenReturn("answer");
    assertEquals("answer",resource.respond(user,new ChatGptWebResource.RespondRequest("m",List.of())).get("text"));
    assertTrue(resource.status(user).sharingEnabled());
  }
  @Test void providerFailureIsReportedAndNotHidden() throws Exception {
    feature(true);when(chat.models("synthetic")).thenThrow(new IllegalStateException("Connect a ChatGPT account first."));
    var ex=assertThrows(ResponseStatusException.class,()->resource.models(user));
    assertEquals(400,ex.getStatusCode().value());assertEquals("Connect a ChatGPT account first.",ex.getReason());
  }
}
