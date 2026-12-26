package com.example.remoteportal.web;
import com.example.remoteportal.service.FieldOperationsService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.util.Map;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;
class EnterpriseFieldBetaGateTest {
 @Test void defaultsToClosedAndRequiresExactOwner(){
  assertFalse(FieldOperationsResource.allowedBetaOwner("owner",""));
  assertFalse(FieldOperationsResource.allowedBetaOwner("owner","owner2,*"));
  assertTrue(FieldOperationsResource.allowedBetaOwner("owner"," owner2, OWNER "));
  assertFalse(FieldOperationsResource.allowedBetaOwner("",""));
 }
 @Test void designerNeedsAManagerButNotTheBetaList(){
  var service=mock(FieldOperationsService.class);
  var owner=new FieldOperationsService.Actor("owner","owner",true,true);
  when(service.actor("owner")).thenReturn(owner);
  when(service.actor("worker")).thenReturn(new FieldOperationsService.Actor("worker","owner",false,false));
  when(service.designRevisions(owner,"QA","")).thenReturn(java.util.List.of());
  var resource=new FieldOperationsResource(service);
  assertEquals(HttpStatus.OK,resource.designer(()->"owner").getStatusCode());
  assertEquals(Map.of("designer",true,"owner",true,"fieldOperations",false),resource.designerAccess(()->"owner"));
  assertTrue(resource.designRevisions(()->"owner","QA","").isEmpty());
  for(org.junit.jupiter.api.function.Executable closed:new org.junit.jupiter.api.function.Executable[]{()->resource.context(()->"owner"),()->resource.tasks(()->"owner"),()->resource.exchange(()->"owner","QA"),()->resource.page(()->"owner"),
    ()->resource.designer(()->"worker"),()->resource.designerAccess(()->"worker"),()->resource.designRevisions(()->"worker","QA",""),()->resource.saveDesign(()->"worker",null),()->resource.deleteDesign(()->"worker",null),()->resource.csrf(()->"worker",null)})
   assertEquals(HttpStatus.FORBIDDEN,assertThrows(ResponseStatusException.class,closed).getStatusCode());
  ReflectionTestUtils.setField(resource,"betaOwners","owner");
  assertEquals(true,resource.designerAccess(()->"owner").get("fieldOperations"));
 }
 @Test void managedSeatCannotBypassTenantAllowlist(){
  var service=mock(FieldOperationsService.class);
  var actor=new FieldOperationsService.Actor("worker","owner",false,false);
  when(service.actor("worker")).thenReturn(actor);
  when(service.context(actor)).thenReturn(Map.of("username","worker"));
  var resource=new FieldOperationsResource(service);
  assertEquals(HttpStatus.FORBIDDEN,assertThrows(ResponseStatusException.class,()->resource.context(()->"worker")).getStatusCode());
  ReflectionTestUtils.setField(resource,"betaOwners","worker");
  assertThrows(ResponseStatusException.class,()->resource.context(()->"worker"));
  ReflectionTestUtils.setField(resource,"betaOwners","owner");
  assertEquals("worker",resource.context(()->"worker").get("username"));
 }
}
