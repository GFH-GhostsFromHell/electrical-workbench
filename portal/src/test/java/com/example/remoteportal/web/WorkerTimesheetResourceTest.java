package com.example.remoteportal.web;
import com.example.remoteportal.service.CredentialVault;
import com.example.remoteportal.service.CredentialStepUp;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.mock.web.MockMultipartFile;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import java.io.ByteArrayOutputStream;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class WorkerTimesheetResourceTest {
 JdbcTemplate db,admin;String schema;CredentialVault vault;CredentialStepUp step;
 WorkerTimesheetResource r;ObjectMapper json=new ObjectMapper();
 Timestamp joined=Timestamp.from(Instant.parse("2026-11-01T12:00:00Z"));
 @Test void cloudControllersRequireExplicitOptIn(){
   for(Class<?> c:List.of(WorkerTimesheetResource.class,WorkerClockResource.class)){
     var gate=c.getAnnotation(org.springframework.boot.autoconfigure.condition.ConditionalOnProperty.class);
     assertNotNull(gate);
     assertArrayEquals(new String[]{"ewb.worker-timesheets.cloud.enabled"},gate.name());
     assertEquals("true",gate.havingValue());
     assertFalse(gate.matchIfMissing());
   }
 }
 @BeforeEach void setup(){
   String pg=System.getenv("EWB_CREDENTIAL_TEST_POSTGRES");
   if(pg==null||pg.isBlank())db=new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:ts_"+UUID.randomUUID()+";DB_CLOSE_DELAY=-1","sa",""));
   else{if(!pg.startsWith("jdbc:postgresql://127.0.0.1:"))throw new IllegalStateException("Disposable loopback PostgreSQL required");admin=new JdbcTemplate(new DriverManagerDataSource(pg,"credential_test","credential_test"));schema="ts_"+UUID.randomUUID().toString().replace("-","");admin.execute("create schema "+schema);db=new JdbcTemplate(new DriverManagerDataSource(pg+(pg.contains("?")?"&":"?")+"currentSchema="+schema,"credential_test","credential_test"));}
   db.execute("create table client_account(username varchar(255) primary key,enabled boolean not null,subscription_tier varchar(20))");
   db.execute("create table enterprise_account(owner_username varchar(255) primary key,business_name varchar(255))");
   db.execute("create table enterprise_member(member_username varchar(255) primary key,owner_username varchar(255),added_at timestamp not null)");
   for(String u:List.of("worker","peer","boss","otherboss"))db.update("insert into client_account values(?,true,?)",u,u.endsWith("boss")?"TIER_4":"TIER_1");
   db.update("insert into enterprise_account values('boss','Team')");
   db.update("insert into enterprise_account values('otherboss','Other Team')");
   db.update("insert into enterprise_member values('worker','boss',?)",joined);
   vault=spy(new CredentialVault(true,"test","test:"+Base64.getEncoder().encodeToString(new byte[32]),3310,true,"","",false));doNothing().when(vault).scan(any(byte[].class));step=mock(CredentialStepUp.class);
   r=new WorkerTimesheetResource(db,json,vault,step);r.init();
 }
 @AfterEach void cleanup(){if(admin!=null&&schema!=null)admin.execute("drop schema "+schema+" cascade");}
 ObjectNode summary(){
   ObjectNode s=json.createObjectNode();s.put("employer","Team");s.put("project","Site");s.put("week","2026-12-01");s.put("notes","private-note");s.put("corrects","");s.put("reviewed",true);s.put("weeklyThresholdMinutes",2640);s.put("dailyThresholdMinutes",0);s.put("rateCents",4000);s.put("multiplierHundredths",150);s.put("paidRegularMinutes",-1);s.put("paidOvertimeMinutes",-1);s.put("paidBaseCents",-1);
   var rows=s.putArray("days");for(int i=0;i<7;i++){var d=rows.addObject();d.put("date",LocalDate.of(2026,12,1).plusDays(i).toString());d.put("workedMinutes",i<5?600:0);d.put("apprenticeMinutes",i<5?480:0);}return s;
 }
 byte[] png()throws Exception{var b=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(10,10,BufferedImage.TYPE_INT_RGB),"png",b);return b.toByteArray();}
 String save(ObjectNode s,MockMultipartFile f)throws Exception{return (String)((Map<?,?>)r.save(()->"worker",s.toString(),f).getBody()).get("id");}
 WorkerTimesheetResource.Grant grant(){return new WorkerTimesheetResource.Grant(true,"boss",joined.toInstant().toString());}
 List<?> team(String owner)throws Exception{return (List<?>)r.team(()->owner,"worker").getBody();}
 void denied(HttpStatus status,org.junit.jupiter.api.function.Executable action){assertEquals(status,assertThrows(ResponseStatusException.class,action).getStatusCode());}
 @Test void ownerRetainsPhotoAndEmployerOnlySeesExplicitSummary()throws Exception{
   byte[] b=png();String id=save(summary(),new MockMultipartFile("file","sheet.png","image/png",b));assertArrayEquals(b,r.original(()->"worker",id).getBody());assertEquals("no-store",r.original(()->"worker",id).getHeaders().getCacheControl());
   assertFalse(db.queryForObject("select summary_cipher from worker_timesheet where id=?",String.class,id).contains("private-note"));
   denied(HttpStatus.NOT_FOUND,()->r.original(()->"boss",id));denied(HttpStatus.NOT_FOUND,()->r.original(()->"peer",id));assertTrue(team("boss").isEmpty());assertTrue(team("otherboss").isEmpty());
   r.share(()->"worker",id,grant());String visible=team("boss").toString();assertTrue(visible.contains("workedMinutes"));assertFalse(visible.contains("rateCents"));assertFalse(visible.contains("private-note"));assertFalse(visible.contains("photoSha256"));assertTrue(team("otherboss").isEmpty());denied(HttpStatus.FORBIDDEN,()->team("peer"));denied(HttpStatus.NOT_FOUND,()->r.delete(()->"boss",id));
   verify(step,atLeastOnce()).require("boss");r.share(()->"worker",id,new WorkerTimesheetResource.Grant(false,null,null));assertTrue(team("boss").isEmpty());assertEquals(1,((List<?>)r.list(()->"worker").getBody()).size());assertTrue(r.auditList(()->"worker").getBody().toString().contains("REVOKE"));
 }
 @Test void membershipRemovalAndRejoinInvalidateGrantWithoutDeletingRecord()throws Exception{
   String id=save(summary(),null);r.share(()->"worker",id,grant());assertEquals(1,team("boss").size());
   db.update("delete from enterprise_member where member_username='worker'");assertTrue(team("boss").isEmpty());assertEquals(1,((List<?>)r.list(()->"worker").getBody()).size());
   db.update("insert into enterprise_member values('worker','boss',?)",Timestamp.from(joined.toInstant().plusSeconds(1)));assertTrue(team("boss").isEmpty());denied(HttpStatus.CONFLICT,()->r.share(()->"worker",id,grant()));
 }
 @Test void rejectsUnreviewedInvalidDaysAndInvalidPhoto()throws Exception{
   ObjectNode s=summary();s.put("reviewed",false);denied(HttpStatus.BAD_REQUEST,()->save(s,null));
   ObjectNode d=summary();((ObjectNode)d.path("days").get(0)).put("apprenticeMinutes",1000);denied(HttpStatus.BAD_REQUEST,()->save(d,null));
   denied(HttpStatus.BAD_REQUEST,()->save(summary(),new MockMultipartFile("file","x.png","image/png",new byte[]{1,2,3})));
   ObjectNode c=summary();c.put("corrects",UUID.randomUUID().toString());denied(HttpStatus.BAD_REQUEST,()->save(c,null));assertTrue(((List<?>)r.list(()->"worker").getBody()).isEmpty());
 }
}