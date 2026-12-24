package com.example.remoteportal.web;
import com.example.remoteportal.service.CredentialVault;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class WorkerClockResourceTest {
 JdbcTemplate db,admin;String schema;WorkerClockResource r;CredentialVault vault;
 @BeforeEach void setup(){
  String pg=System.getenv("EWB_CREDENTIAL_TEST_POSTGRES");if(pg==null||pg.isBlank())db=new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:clock_"+UUID.randomUUID()+";DB_CLOSE_DELAY=-1","sa",""));
  else{if(!pg.startsWith("jdbc:postgresql://127.0.0.1:"))throw new IllegalStateException("Disposable PostgreSQL required");admin=new JdbcTemplate(new DriverManagerDataSource(pg,"credential_test","credential_test"));schema="clock_"+UUID.randomUUID().toString().replace("-","");admin.execute("create schema "+schema);db=new JdbcTemplate(new DriverManagerDataSource(pg+(pg.contains("?")?"&":"?")+"currentSchema="+schema,"credential_test","credential_test"));}
  db.execute("create table client_account(username varchar(255) primary key,enabled boolean not null)");db.update("insert into client_account values('worker',true)");db.update("insert into client_account values('boss',true)");
  vault=spy(new CredentialVault(true,"test","test:"+Base64.getEncoder().encodeToString(new byte[32]),3310,true,"","",false));r=new WorkerClockResource(db,new ObjectMapper(),vault);r.init();
 }
 @AfterEach void clean(){if(admin!=null&&schema!=null)admin.execute("drop schema "+schema+" cascade");}
 WorkerClockResource.Action a(String req,String action,String id,int version){return new WorkerClockResource.Action(req,action,id,version,"Company","Site","America/Toronto",true);}
 Map<?,?> punch(String user,WorkerClockResource.Action a)throws Exception{return (Map<?,?>)r.punch(()->user,a).getBody();}
 @Test void ownershipStateAndReplay()throws Exception{
  String request=UUID.randomUUID().toString();var in=a(request,"IN",null,0);Map<?,?> state=punch("worker",in);var active=(Map<?,?>)state.get("active");String id=(String)active.get("id");assertEquals("WORK",active.get("state"));
  assertEquals(1,((Map<?,?>)punch("worker",in).get("active")).get("version"));
  assertThrows(ResponseStatusException.class,()->punch("worker",a(UUID.randomUUID().toString(),"IN",null,0)));
  assertNull(((Map<?,?>)r.status(()->"boss").getBody()).get("active"));
  assertThrows(ResponseStatusException.class,()->punch("boss",a(UUID.randomUUID().toString(),"OUT",id,1)));
  assertEquals("UNPAID",((Map<?,?>)punch("worker",a(UUID.randomUUID().toString(),"UNPAID_BREAK",id,1)).get("active")).get("state"));
  assertThrows(ResponseStatusException.class,()->punch("worker",a(UUID.randomUUID().toString(),"OUT",id,1)));
  assertEquals("WORK",((Map<?,?>)punch("worker",a(UUID.randomUUID().toString(),"RESUME",id,2)).get("active")).get("state"));
  assertNull(punch("worker",a(UUID.randomUUID().toString(),"OUT",id,3)).get("active"));
  assertNull(punch("worker",in).get("active"));assertEquals(4,db.queryForObject("select count(*) from worker_clock_punch",Integer.class));
  assertFalse(db.queryForObject("select meta_cipher from worker_clock_shift where id=?",String.class,id).contains("Company"));
 }
}
