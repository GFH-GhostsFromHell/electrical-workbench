package com.example.remoteportal.web;

import com.example.remoteportal.service.MailDeliveryService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailSendException;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class SupportRequestResourceTest {
  private final MailDeliveryService mail=mock(MailDeliveryService.class);
  private final SupportRequestResource resource=new SupportRequestResource(mail);
  private final Principal account=()->"test-account";
  private SupportRequestResource.Request request(String kind,Integer rating,String provider,String message) {
    return new SupportRequestResource.Request(kind,"ios",rating,provider,"0.4.0","test@example.com",message);
  }
  @Test void validFeatureRequestProducesReferenceAndSendsMail() {
    when(mail.configured()).thenReturn(true);
    var result=resource.submit(account,request("feature",null,"","Add a worksheet"));
    assertEquals(true,result.get("sent"));
    String reference=(String)result.get("reference");
    assertNotNull(reference);
    verify(mail).sendSupportRequest(eq(reference),contains("Add a worksheet"));
  }
  @Test void ratingRequiresOneToFive() {
    assertEquals(HttpStatus.BAD_REQUEST,assertThrows(ResponseStatusException.class,
        ()->resource.submit(account,request("rating",6,"",""))).getStatusCode());
    verifyNoInteractions(mail);
  }
  @Test void refundRequiresProviderAndNeverProcessesPayment() {
    when(mail.configured()).thenReturn(true);
    assertEquals(HttpStatus.BAD_REQUEST,assertThrows(ResponseStatusException.class,
        ()->resource.submit(account,request("refund",null,"","Refund please"))).getStatusCode());
    resource.submit(account,request("refund",null,"apple","Refund please"));
    verify(mail).sendSupportRequest(anyString(),contains("No refund, cancellation or entitlement change"));
  }
  @Test void rejectsAnonymousAndOversizedRequests() {
    assertEquals(HttpStatus.UNAUTHORIZED,assertThrows(ResponseStatusException.class,
        ()->resource.submit(null,request("feedback",null,"","Hello"))).getStatusCode());
    assertEquals(HttpStatus.BAD_REQUEST,assertThrows(ResponseStatusException.class,
        ()->resource.submit(account,request("bug",null,"","a".repeat(4001)))).getStatusCode());
    verifyNoInteractions(mail);
  }
  @Test void mailFailureDoesNotReportSuccess() {
    when(mail.configured()).thenReturn(true);
    doThrow(new MailSendException("test failure")).when(mail).sendSupportRequest(anyString(),anyString());
    assertEquals(HttpStatus.BAD_GATEWAY,assertThrows(ResponseStatusException.class,
        ()->resource.submit(account,request("feedback",null,"","Hello"))).getStatusCode());
  }
}
