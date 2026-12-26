package com.example.remoteportal.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class FieldOperationsServiceTest {
 JdbcTemplate db; CompanyRecordRetention retention; FieldOperationsService s; ClientAccountStore accounts; EnterpriseAccountService enterprise;
 @BeforeEach void setup(){
  String pg=System.getenv("EWB_FIELD_TEST_POSTGRES_URL"); 
  var ds=pg==null?new DriverManagerDataSource("jdbc:h2:mem:"+UUID.randomUUID()+";DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE","sa",""):new DriverManagerDataSource(pg,System.getenv("EWB_FIELD_TEST_POSTGRES_USER"),System.getenv("EWB_FIELD_TEST_POSTGRES_PASSWORD"));
  db=new JdbcTemplate(ds);
  if(pg!=null){ // isolated CI service only; refuse to operate on a non-test database
    if(!pg.endsWith("/ewb_field_ci"))throw new IllegalStateException("Expected dedicated ewb_field_ci test database");
    for(String table:List.of("ewb_company_lapse","ewb_operational_event","ewb_design_revision","ewb_field_event","ewb_field_evidence","ewb_field_message","ewb_field_task","ewb_project_access_event","ewb_project_manager"))db.execute("drop table if exists "+table);
  }
  accounts=mock(ClientAccountStore.class);enterprise=mock(EnterpriseAccountService.class);
  for(String user:List.of("owner","worker","other","owner2","foreman")){
    when(accounts.get(user)).thenReturn(Map.of("username",user,"enabled",true));
    when(accounts.tier(user)).thenReturn(user.startsWith("owner")?"TIER_4":"TIER_1");
  }
  when(enterprise.membership("worker")).thenReturn(Map.of("managed",true,"ownerUsername","owner","roleLabel","Apprentice"));
  when(enterprise.membership("foreman")).thenReturn(Map.of("managed",true,"ownerUsername","owner","roleLabel","Foreman"));
  when(enterprise.membership("other")).thenReturn(Map.of("managed",true,"ownerUsername","owner2","roleLabel","Electrician"));
  s=new FieldOperationsService(db,enterprise,accounts,new ObjectMapper());s.init();
  retention=new CompanyRecordRetention(db,accounts,new org.springframework.jdbc.datasource.DataSourceTransactionManager(ds),s);
 }
 private static final List<String> TABLES=List.of("ewb_field_task","ewb_field_event","ewb_field_message","ewb_field_evidence","ewb_operational_event","ewb_design_revision","ewb_project_manager","ewb_project_access_event");
 private int rows(String table){return db.queryForObject("select count(*) from "+table,Integer.class);}
 private FieldOperationsService.DesignSave design(int base,String label) throws Exception {
  return new FieldOperationsService.DesignSave("P","Main",base,"note",new ObjectMapper().readTree("{\"schema\":1,\"nodes\":[{\"id\":\"s\",\"parent\":null,\"type\":\"source\",\"label\":\""+label+"\"}]}"));
 }
 private void fillEveryTable(String name,String worker) throws Exception {
  var owner=s.actor(name);var crew=s.actor(worker);var json=new ObjectMapper();
  String id=(String)s.create(owner,new FieldOperationsService.Create("P","Wire","M1","MATERIAL_REQUEST",worker,"NORMAL","","Order")).get("id");
  s.message(crew,id,new FieldOperationsService.Message("COMMENT","Hello"));
  s.upload(crew,id,new FieldOperationsService.Upload(1,"a.png","image/png",Base64.getEncoder().encodeToString(new byte[]{(byte)137,80,78,71,13,10,26,10})));
  s.change(crew,id,new FieldOperationsService.Change(2,"SUBMIT",json.readTree("{\"itemDescription\":\"Wire\",\"quantity\":\"1\",\"unit\":\"m\",\"requiredBy\":\"2027-01-01\",\"location\":\"Shop\",\"specificationReference\":\"A\",\"evidence\":\"B\"}"),""));
  s.change(owner,id,new FieldOperationsService.Change(3,"ACCEPT",null,"ok"));
  s.operationalUpdate(owner,id,new FieldOperationsService.OperationalUpdate(0,"ORDER_RECORDED","Ordered","PO1"));
  s.saveDesign(owner,design(0,"Supply"));
 }
 @Test void recordsGoSixMonthsAfterACompanyLeavesAndNeverBefore() throws Exception {
  when(enterprise.membership("other")).thenReturn(Map.of("managed",true,"ownerUsername","owner2","roleLabel","Foreman"));
  fillEveryTable("owner","worker");s.projectAccess(s.actor("owner"),new FieldOperationsService.ProjectAccess("P","foreman",true));
  fillEveryTable("owner2","other");s.projectAccess(s.actor("owner2"),new FieldOperationsService.ProjectAccess("P","other",true));
  var before=new HashMap<String,Integer>();for(String t:TABLES){before.put(t,rows(t));assertTrue(rows(t)>=2,t+" is not covered");}
  var start=java.time.Instant.parse("2027-01-15T03:45:00Z");
  assertEquals(0,retention.run(start.plusSeconds(3L*365*86400)),"an active company keeps old records");
  when(accounts.tier("owner")).thenReturn("TIER_1");
  assertTrue(retention.deletionDate("owner").isEmpty());
  assertEquals(0,retention.run(start));assertEquals(0,retention.run(java.time.Instant.parse("2027-07-14T03:45:00Z")));
  assertEquals(java.time.LocalDate.parse("2027-07-15"),retention.deletionDate("Owner").orElseThrow());assertTrue(retention.deletionDate("owner2").isEmpty());assertTrue(retention.deletionDate("worker").isEmpty());
  when(accounts.tier("owner")).thenReturn("TIER_4");assertTrue(retention.deletionDate("owner").isEmpty());retention.run(java.time.Instant.parse("2027-07-14T12:00:00Z")); // came back in time
  when(accounts.tier("owner")).thenReturn("TIER_1");var again=java.time.Instant.parse("2027-08-01T03:45:00Z");
  assertEquals(0,retention.run(again));assertEquals(0,retention.run(java.time.Instant.parse("2028-01-31T03:45:00Z")));
  for(String t:TABLES)assertEquals(before.get(t),rows(t),t);
  doThrow(new org.springframework.dao.DataAccessResourceFailureException("down")).when(accounts).get("owner");
  assertEquals(0,retention.run(java.time.Instant.parse("2028-03-01T03:45:00Z")),"a database fault is not a closed company");
  doThrow(new org.springframework.security.core.userdetails.UsernameNotFoundException("owner")).when(accounts).get("owner");
  assertEquals(1,retention.run(java.time.Instant.parse("2028-02-01T03:45:00Z")));
  for(String t:TABLES)assertEquals(before.get(t)/2,rows(t),t+" of the other company must stay");
  assertEquals(0,rows("ewb_company_lapse"));assertEquals(1,s.list(s.actor("owner2")).size());
 }
 @Test void aFullCompanyKeepsItsRecordsAndCanMakeRoom() throws Exception {
  var owner=s.actor("owner");s.saveDesign(owner,design(0,"Supply"));
  db.update("update ewb_design_revision set change_note=?","x".repeat(999_000));
  org.springframework.test.util.ReflectionTestUtils.setField(s,"companyMb",1);
  var full=assertThrows(ResponseStatusException.class,()->s.saveDesign(owner,design(1,"Supply")));assertEquals(507,full.getStatusCode().value());
  var job=new FieldOperationsService.Create("P","Survey","M1","GENERAL","worker","NORMAL","","Collect");
  assertEquals(507,assertThrows(ResponseStatusException.class,()->s.create(owner,job)).getStatusCode().value());
  assertEquals(1,s.designRevisions(owner,"P","Main").size());
  var next=s.actor("owner2");s.saveDesign(next,design(0,"Supply")); // another company is not affected
  org.springframework.test.util.ReflectionTestUtils.setField(s,"totalMb",1);
  assertEquals(507,assertThrows(ResponseStatusException.class,()->s.saveDesign(next,design(1,"Supply"))).getStatusCode().value());
  var gone=new FieldOperationsService.DesignDelete("P","Main");
  s.projectAccess(owner,new FieldOperationsService.ProjectAccess("P","foreman",true));
  assertThrows(ResponseStatusException.class,()->s.deleteDesign(s.actor("foreman"),gone));
  assertEquals(1,s.deleteDesign(owner,gone).get("removed"));assertEquals(1,s.designRevisions(next,"P","Main").size());
  assertThrows(ResponseStatusException.class,()->s.deleteDesign(owner,gone));
  s.saveDesign(owner,design(0,"Supply"));s.create(owner,job);
 }
 @Test void onlyAnOwnerWithNoCrewReviewsTheirOwnWork() throws Exception {
  var owner=s.actor("owner");var foreman=s.actor("foreman");var data=new ObjectMapper().readTree("{\"completionNotes\":\"Done\",\"evidence\":\"Photo\"}");
  s.projectAccess(owner,new FieldOperationsService.ProjectAccess("P","foreman",true));
  String mine=(String)s.create(owner,new FieldOperationsService.Create("P","Mine","E1","GENERAL","owner","NORMAL","","Do")).get("id"),theirs=(String)s.create(owner,new FieldOperationsService.Create("P","Theirs","E2","GENERAL","foreman","NORMAL","","Do")).get("id");
  s.change(owner,mine,new FieldOperationsService.Change(1,"SUBMIT",data,""));s.change(foreman,theirs,new FieldOperationsService.Change(1,"SUBMIT",data,""));
  when(enterprise.hasActiveMembers("owner")).thenReturn(true);
  assertThrows(ResponseStatusException.class,()->s.change(owner,mine,new FieldOperationsService.Change(2,"ACCEPT",null,"ok")));
  when(enterprise.hasActiveMembers("owner")).thenReturn(false);
  assertThrows(ResponseStatusException.class,()->s.change(foreman,theirs,new FieldOperationsService.Change(2,"ACCEPT",null,"ok")));
  assertTrue(String.valueOf(s.change(owner,mine,new FieldOperationsService.Change(2,"ACCEPT",null,"ok")).get("review_note")).startsWith("Self-reviewed"));
  assertFalse(String.valueOf(s.change(owner,theirs,new FieldOperationsService.Change(2,"ACCEPT",null,"ok")).get("review_note")).startsWith("Self-reviewed"));
 }
 @Test void evidenceMessagesAndReassignment() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");var foreign=s.actor("other");var foreman=s.actor("foreman");
  var task=s.create(owner,new FieldOperationsService.Create("P2","Survey","M2","GENERAL","worker","NORMAL","","Collect"));String id=(String)task.get("id");
  s.message(worker,id,new FieldOperationsService.Message("RFI","Need drawing revision"));
  assertEquals(1,s.messages(owner,id).size());assertThrows(ResponseStatusException.class,()->s.messages(foreign,id));
  var payload=Base64.getEncoder().encodeToString(new byte[]{(byte)137,80,78,71,13,10,26,10});
  assertThrows(ResponseStatusException.class,()->s.upload(foreign,id,new FieldOperationsService.Upload(1,"plate.png","image/png",payload)));
  s.upload(worker,id,new FieldOperationsService.Upload(1,"plate.png","image/png",payload));
  String eid=(String)s.evidence(owner,id).getFirst().get("id");assertEquals(8,s.download(owner,id,eid).bytes().length);
  assertThrows(ResponseStatusException.class,()->s.download(foreign,id,eid));
  assertThrows(ResponseStatusException.class,()->s.upload(worker,id,new FieldOperationsService.Upload(1,"plate.png","image/png",payload)));
  s.change(owner,id,new FieldOperationsService.Change(2,"REASSIGN",new ObjectMapper().readTree("{\"assignee\":\"foreman\"}"),"Crew change"));
  assertTrue(s.list(worker).isEmpty());assertThrows(ResponseStatusException.class,()->s.evidence(worker,id));
  s.change(owner,id,new FieldOperationsService.Change(3,"CANCEL",null,"No longer required"));
  assertThrows(ResponseStatusException.class,()->s.message(foreman,id,new FieldOperationsService.Message("COMMENT","late")));
  assertEquals(4,s.history(owner,id).size());
 }
 @Test void acceptedEquipmentRegisterFlagsDuplicateTags() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");
  var data=new ObjectMapper().readTree("{\"voltageV\":\"600\",\"phase\":\"3\",\"busA\":\"400\",\"sccrKA\":\"25\",\"location\":\"Room A\",\"upstreamTag\":\"SW1\",\"evidence\":\"Nameplate\"}");
  for(String tag:List.of("PANEL-01","panel-01")){
    var t=s.create(owner,new FieldOperationsService.Create("P3","Survey",tag,"PANEL","worker","NORMAL","","Collect"));String id=(String)t.get("id");
    s.change(worker,id,new FieldOperationsService.Change(1,"SUBMIT",data,""));
    s.change(owner,id,new FieldOperationsService.Change(2,"ACCEPT",null,"reviewed"));
  }
  var assets=(List<?>)s.assets(owner,"P3").get("assets");
  assertEquals(1,assets.size());assertEquals("MULTIPLE_RECORDS_REVIEW_REQUIRED",((Map<?,?>)assets.getFirst()).get("status"));
  assertEquals(2,((List<?>)s.exchange(owner,"P3").get("records")).size());
  assertEquals("REVIEW_BLOCKED",s.engineeringReadiness(owner,"P3").get("status"));assertThrows(ResponseStatusException.class,()->s.engineeringReadiness(worker,"P3"));
  String assetId=(String)((Map<?,?>)assets.getFirst()).get("assetId");assertEquals(2,((List<?>)s.lookupAsset(owner,assetId).get("records")).size());assertEquals(2,((List<?>)s.lookupAsset(worker,assetId).get("records")).size());assertThrows(ResponseStatusException.class,()->s.lookupAsset(s.actor("other"),assetId));
  assertThrows(ResponseStatusException.class,()->s.assets(worker,"P3"));assertTrue(((List<?>)s.assets(s.actor("owner2"),"P3").get("assets")).isEmpty());
 }
 @Test void projectManagerGrantAndRevocation() throws Exception {
  var owner=s.actor("owner");var manager=s.actor("foreman");var worker=s.actor("worker");
  var one=s.create(owner,new FieldOperationsService.Create("A","Survey","M1","GENERAL","worker","NORMAL","","Collect"));
  var two=s.create(owner,new FieldOperationsService.Create("B","Survey","M2","GENERAL","worker","NORMAL","","Collect"));
  assertTrue(s.list(manager).isEmpty());
  assertThrows(ResponseStatusException.class,()->s.projectAccess(manager,new FieldOperationsService.ProjectAccess("A","foreman",true)));
  assertThrows(ResponseStatusException.class,()->s.projectAccess(owner,new FieldOperationsService.ProjectAccess("A","other",true)));
  s.projectAccess(owner,new FieldOperationsService.ProjectAccess("A","foreman",true));
  assertEquals(1,s.list(manager).size());
  assertThrows(ResponseStatusException.class,()->s.history(manager,(String)two.get("id")));
  assertThrows(ResponseStatusException.class,()->s.exchange(manager,"B"));
  assertThrows(ResponseStatusException.class,()->s.assets(manager,"B"));
  s.projectAccess(owner,new FieldOperationsService.ProjectAccess("A","foreman",false));
  assertTrue(s.list(manager).isEmpty());assertThrows(ResponseStatusException.class,()->s.history(manager,(String)one.get("id")));
  assertEquals(2,s.list(worker).size());
 }
 @Test void rescheduleAndActivityIsolation() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");var foreign=s.actor("other");
  var a=s.create(owner,new FieldOperationsService.Create("P4","Survey","M4","GENERAL","worker","NORMAL","2026-12-01","Collect"));
  String id=(String)a.get("id");
  var update=new ObjectMapper().readTree("{\"dueDate\":\"2026-12-03\",\"priority\":\"HIGH\"}");
  assertThrows(ResponseStatusException.class,()->s.change(worker,id,new FieldOperationsService.Change(1,"RESCHEDULE",update,"Not authorized")));
  var changed=s.change(owner,id,new FieldOperationsService.Change(1,"RESCHEDULE",update,"Shift revised"));
  assertEquals("2026-12-03",changed.get("due_date"));assertEquals("HIGH",changed.get("priority"));assertEquals("ASSIGNED",changed.get("state"));
  s.message(worker,id,new FieldOperationsService.Message("RFI","Please confirm shift"));
  assertEquals(3,s.activity(owner).size());assertEquals(3,s.activity(worker).size());assertTrue(s.activity(foreign).isEmpty());
  assertTrue(s.history(owner,id).getLast().get("snapshot").toString().contains("Shift revised"));
 }
 @Test void newTaskTypesDoNotLeakIntoEngineeringExport() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");
  var r=s.create(owner,new FieldOperationsService.Create("P5","Materials","JOB","MATERIAL_REQUEST","worker","NORMAL","","Collect"));
  String id=(String)r.get("id");
  var json=new ObjectMapper();
  var data=json.readTree("{\"itemDescription\":\"Conduit\",\"quantity\":\"0\",\"unit\":\"m\",\"requiredBy\":\"2026-12-01\",\"location\":\"Room A\",\"specificationReference\":\"Drawing A\",\"evidence\":\"Survey\"}");
  assertThrows(ResponseStatusException.class,()->s.change(worker,id,new FieldOperationsService.Change(1,"SUBMIT",data,"")));
  ((com.fasterxml.jackson.databind.node.ObjectNode)data).put("quantity","12");
  s.change(worker,id,new FieldOperationsService.Change(1,"SUBMIT",data,""));
  s.change(owner,id,new FieldOperationsService.Change(2,"ACCEPT",null,"Reviewed request only"));
  assertTrue(((List<?>)s.exchange(owner,"P5").get("records")).isEmpty());
 }
 @Test void readinessDetectsSurveyConnectivityCycle() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");var mapper=new ObjectMapper();
  for(String tag:List.of("P1","P2")){
    var a=s.create(owner,new FieldOperationsService.Create("CYCLE","Survey",tag,"PANEL","worker","NORMAL","","Collect"));
    var data=mapper.createObjectNode().put("voltageV","600").put("phase","3").put("busA","400").put("sccrKA","25").put("location","Room").put("upstreamTag",tag.equals("P1")?"P2":"P1").put("evidence","Nameplate");
    String id=(String)a.get("id");s.change(worker,id,new FieldOperationsService.Change(1,"SUBMIT",data,""));s.change(owner,id,new FieldOperationsService.Change(2,"ACCEPT",null,"Field data reviewed"));
  }
  var result=s.engineeringReadiness(owner,"CYCLE");
  assertEquals("REVIEW_BLOCKED",result.get("status"));assertEquals(2,((List<?>)result.get("candidateEdges")).size());assertTrue(result.get("findings").toString().contains("cycle"));
  assertEquals("REVIEW_BLOCKED",s.engineeringReadiness(s.actor("owner2"),"CYCLE").get("status"));
 }
 @Test void reportIsProjectScopedAndContainsNoSurveyBody(){
  var owner=s.actor("owner");var worker=s.actor("worker");s.create(owner,new FieldOperationsService.Create("REPORT","Survey","M1","GENERAL","worker","NORMAL","","Private instructions"));
  var r=s.projectReport(owner,"REPORT");assertEquals(1,((List<?>)r.get("assignments")).size());assertFalse(r.toString().contains("Private instructions"));
  assertThrows(ResponseStatusException.class,()->s.projectReport(worker,"REPORT"));assertTrue(((List<?>)s.projectReport(s.actor("owner2"),"REPORT").get("assignments")).isEmpty());
 }
 @Test void designRevisionsRequireProjectPermissionAndRejectStaleOrInvalidModels() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");var mapper=new ObjectMapper();
  var model=mapper.readTree("{\"schema\":1,\"nodes\":[{\"id\":\"s\",\"parent\":null,\"type\":\"source\",\"label\":\"Supply\",\"voltage\":600,\"phase\":3}]}");
  var draft=new FieldOperationsService.DesignSave("DESIGN","Main",0,"Initial",model);
  assertThrows(ResponseStatusException.class,()->s.saveDesign(worker,draft));
  var first=s.saveDesign(owner,draft);assertEquals(1,first.get("revision"));assertEquals("UNVERIFIED_ADVISORY",first.get("status"));
  assertThrows(ResponseStatusException.class,()->s.saveDesign(owner,draft));
  assertThrows(ResponseStatusException.class,()->s.designRevision(s.actor("other"),"DESIGN","Main",1));
  s.saveDesign(owner,new FieldOperationsService.DesignSave("DESIGN","Main",1,"Updated",model));assertEquals(2,s.designRevisions(owner,"DESIGN","Main").size());
  assertEquals("Initial",s.designRevision(owner,"DESIGN","Main",1).get("change_note"));
  var bad=mapper.readTree("{\"schema\":1,\"nodes\":[{\"id\":\"s\",\"type\":\"source\",\"label\":\"S\",\"parent\":null},{\"id\":\"a\",\"type\":\"load\",\"label\":\"A\",\"parent\":\"missing\"}]}");
  assertThrows(ResponseStatusException.class,()->s.saveDesign(owner,new FieldOperationsService.DesignSave("DESIGN","Main",2,"Bad",bad)));
 }
 @Test void engineeringHandoffExcludesDuplicateTagsAndPrivateSurveyEvidence() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");var mapper=new ObjectMapper();
  for(String tag:List.of("P1","P2","P2")){
    var a=s.create(owner,new FieldOperationsService.Create("HANDOFF","Survey",tag,"PANEL","worker","NORMAL","","Collect"));
    var data=mapper.createObjectNode().put("voltageV","600").put("phase","3").put("busA","400").put("sccrKA","25").put("location","Room").put("upstreamTag","UTILITY").put("evidence","PRIVATE_EVIDENCE_TEST");
    String id=(String)a.get("id");s.change(worker,id,new FieldOperationsService.Change(1,"SUBMIT",data,""));s.change(owner,id,new FieldOperationsService.Change(2,"ACCEPT",null,"Reviewed"));
  }
  var report=s.engineeringHandoff(owner,"HANDOFF");assertEquals(1,((List<?>)report.get("records")).size());assertEquals(List.of("P2"),report.get("excludedDuplicateTags"));assertFalse(report.toString().contains("PRIVATE_EVIDENCE_TEST"));assertTrue(report.toString().contains("numericValue=600"));
  assertThrows(ResponseStatusException.class,()->s.engineeringHandoff(worker,"HANDOFF"));
 }
 @Test void operationalRegistersAndMaterialHistory() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");var other=s.actor("other");
  var a=s.create(owner,new FieldOperationsService.Create("OPS","Conduit","JOB","MATERIAL_REQUEST","worker","NORMAL","","Collect"));
  String id=(String)a.get("id");
  var data=new ObjectMapper().createObjectNode().put("itemDescription","Conduit").put("quantity","12").put("unit","m").put("requiredBy","2026-12-01").put("location","Room A").put("specificationReference","Drawing A").put("evidence","Survey");
  s.change(worker,id,new FieldOperationsService.Change(1,"SUBMIT",data,""));s.change(owner,id,new FieldOperationsService.Change(2,"ACCEPT",null,"Reviewed"));
  var update=new FieldOperationsService.OperationalUpdate(0,"ORDER_RECORDED","Ordered externally","PO-1");
  assertThrows(ResponseStatusException.class,()->s.operationalUpdate(worker,id,update));s.operationalUpdate(owner,id,update);
  assertThrows(ResponseStatusException.class,()->s.operationalUpdate(owner,id,update));s.operationalUpdate(owner,id,new FieldOperationsService.OperationalUpdate(1,"RECEIPT_RECORDED","Received externally","RECEIPT-1"));
  assertTrue(s.operationalRegister(worker,"OPS","MATERIAL_REQUEST").toString().contains("RECEIPT_RECORDED"));
  assertTrue(((List<?>)s.operationalRegister(other,"OPS","MATERIAL_REQUEST").get("records")).isEmpty());
  assertTrue(((List<?>)s.exchange(owner,"OPS").get("records")).isEmpty());
 }
 @Test void lifecycleAndIsolation() throws Exception {
  var owner=s.actor("owner");var worker=s.actor("worker");var foreign=s.actor("other");var foreman=s.actor("foreman");
  var create=new FieldOperationsService.Create("P1","Survey","M1","GENERAL","worker","NORMAL","","Collect data");
  assertThrows(ResponseStatusException.class,()->s.create(worker,create));
  assertThrows(ResponseStatusException.class,()->s.create(foreman,create));
  s.projectAccess(owner,new FieldOperationsService.ProjectAccess("P1","foreman",true));
  var t=s.create(foreman,create);String id=(String)t.get("id");
  assertEquals(1,s.list(worker).size());assertTrue(s.list(foreign).isEmpty());
  var data=new ObjectMapper().readTree("{\"completionNotes\":\"recorded\",\"evidence\":\"photo reference\"}");
  assertThrows(ResponseStatusException.class,()->s.change(foreign,id,new FieldOperationsService.Change(1,"SUBMIT",data,"")));
  assertThrows(ResponseStatusException.class,()->s.change(owner,id,new FieldOperationsService.Change(1,"ACCEPT",data,"review")));
  s.change(worker,id,new FieldOperationsService.Change(1,"SUBMIT",data,""));
  assertThrows(ResponseStatusException.class,()->s.change(worker,id,new FieldOperationsService.Change(2,"ACCEPT",data,"review")));
  assertThrows(ResponseStatusException.class,()->s.change(owner,id,new FieldOperationsService.Change(1,"ACCEPT",data,"review")));
  s.change(owner,id,new FieldOperationsService.Change(2,"RETURN",data,"verify"));
  s.change(worker,id,new FieldOperationsService.Change(3,"SUBMIT",data,""));
  s.change(owner,id,new FieldOperationsService.Change(4,"ACCEPT",data,"reviewed"));
  assertEquals(5,s.history(owner,id).size());assertEquals(0,((List<?>)s.exchange(owner,"P1").get("records")).size());
  assertThrows(ResponseStatusException.class,()->s.exchange(worker,"P1"));
  when(accounts.tier("owner")).thenReturn("TIER_1");
  assertThrows(ResponseStatusException.class,()->s.actor("worker"));
 }
}
