package com.example.remoteportal.web;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class TradeCredentialResourceTest {
  JdbcTemplate db;
  TradeCredentialResource resource;
  Timestamp joined=Timestamp.from(Instant.parse("2026-11-01T12:00:00Z"));
  byte[] pdf="%PDF-1.4\n% test certificate fixture\n%%EOF".getBytes(StandardCharsets.US_ASCII);
  @BeforeEach void setup(){
    db=new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:cred_"+UUID.randomUUID()+";DB_CLOSE_DELAY=-1","sa",""));
    db.execute("create table client_account(username varchar(255) primary key,enabled boolean not null,subscription_tier varchar(20))");
    db.execute("create table enterprise_account(owner_username varchar(255) primary key,business_name varchar(255))");
    db.execute("create table enterprise_member(member_username varchar(255) primary key,owner_username varchar(255),added_at timestamp not null)");
    for(String user:List.of("worker","peer","boss","otherboss"))db.update("insert into client_account values(?,true,?)",user,user.endsWith("boss")?"TIER_4":"TIER_1");
    db.update("insert into enterprise_account values('boss','Electrical Team')");
    db.update("insert into enterprise_account values('otherboss','Other Team')");
    db.update("insert into enterprise_member values('worker','boss',?)",joined);
    db.update("insert into enterprise_member values('peer','boss',?)",joined);
    resource=new TradeCredentialResource(db);resource.init();
  }
  MockMultipartFile file(byte[] b){return new MockMultipartFile("file","untrusted.pdf","application/pdf",b);}
  String upload()throws Exception{
    return (String)((Map<?,?>)resource.upload(()->"worker","TRADE_LICENCE","309A C of Q","Issuer","2026-01-01","",file(pdf)).getBody()).get("id");
  }
  TradeCredentialResource.Share grant(){return new TradeCredentialResource.Share(true,"boss",joined.toInstant().toString());}
  void denied(HttpStatus status,org.junit.jupiter.api.function.Executable call){
    assertEquals(status,assertThrows(ResponseStatusException.class,call).getStatusCode());
  }
  @Test void ownerOnlyUntilExplicitSharingAndNeverAnotherCompany()throws Exception{
    String id=upload();
    assertArrayEquals(pdf,resource.download(()->"worker",id).getBody());
    assertEquals("no-store",resource.download(()->"worker",id).getHeaders().getCacheControl());
    assertEquals("attachment; filename=\"trade-credential.pdf\"",resource.download(()->"worker",id).getHeaders().getFirst("Content-Disposition"));
    assertEquals(List.of(),resource.teamList(()->"boss","worker").getBody());
    denied(HttpStatus.NOT_FOUND,()->resource.teamDownload(()->"boss","worker",id));
    denied(HttpStatus.NOT_FOUND,()->resource.download(()->"peer",id));
    denied(HttpStatus.NOT_FOUND,()->resource.sharing(()->"peer",id,grant()));
    resource.sharing(()->"worker",id,grant());
    assertEquals(1,((List<?>)resource.teamList(()->"boss","worker").getBody()).size());
    assertArrayEquals(pdf,resource.teamDownload(()->"boss","worker",id).getBody());
    denied(HttpStatus.NOT_FOUND,()->resource.teamDownload(()->"otherboss","worker",id));
    denied(HttpStatus.FORBIDDEN,()->resource.teamDownload(()->"peer","worker",id));
    denied(HttpStatus.NOT_FOUND,()->resource.delete(()->"boss",id));
    resource.sharing(()->"worker",id,new TradeCredentialResource.Share(false,null,null));
    denied(HttpStatus.NOT_FOUND,()->resource.teamDownload(()->"boss","worker",id));
    resource.delete(()->"worker",id);
    denied(HttpStatus.NOT_FOUND,()->resource.download(()->"worker",id));
  }
  @Test void membershipRemovalAndRejoinRequireFreshConsent()throws Exception{
    String id=upload();resource.sharing(()->"worker",id,grant());
    db.update("delete from enterprise_member where member_username='worker'");
    denied(HttpStatus.NOT_FOUND,()->resource.teamDownload(()->"boss","worker",id));
    db.update("insert into enterprise_member values('worker','otherboss',?)",Timestamp.from(joined.toInstant().plusSeconds(1)));
    denied(HttpStatus.NOT_FOUND,()->resource.teamDownload(()->"otherboss","worker",id));
    denied(HttpStatus.CONFLICT,()->resource.sharing(()->"worker",id,grant()));
    db.update("update enterprise_member set owner_username='boss' where member_username='worker'");
    denied(HttpStatus.NOT_FOUND,()->resource.teamDownload(()->"boss","worker",id));
    resource.sharing(()->"worker",id,new TradeCredentialResource.Share(true,"boss",joined.toInstant().plusSeconds(1).toString()));
    assertArrayEquals(pdf,resource.teamDownload(()->"boss","worker",id).getBody());
    db.update("update client_account set subscription_tier='TIER_3' where username='boss'");
    denied(HttpStatus.FORBIDDEN,()->resource.teamDownload(()->"boss","worker",id));
    db.update("update client_account set enabled=false where username='worker'");
    denied(HttpStatus.FORBIDDEN,()->resource.download(()->"worker",id));
  }
  @Test void validationAndQuota()throws Exception{
    denied(HttpStatus.BAD_REQUEST,()->resource.upload(()->"worker","TRADE_LICENCE","Bad","Issuer",null,null,file("<html>".getBytes())));
    denied(HttpStatus.BAD_REQUEST,()->resource.upload(()->"worker","TRADE_LICENCE","Bad","Issuer","2026-01-01","2025-01-01",file(pdf)));
    denied(HttpStatus.BAD_REQUEST,()->resource.upload(()->"worker","TRADE_LICENCE","Bad","Issuer",null,null,file(new byte[2*1024*1024+1])));
    for(int i=0;i<10;i++)upload();
    denied(HttpStatus.CONFLICT,()->upload());
    db.update("delete from client_account where username='worker'");
    assertEquals(0,db.queryForObject("select count(*) from trade_credential",Integer.class));
  }
  @Test void mutationHeaderRequired()throws Exception{
    var mvc=MockMvcBuilders.standaloneSetup(resource).build();
    mvc.perform(multipart("/api/profile/credentials").file(file(pdf)).param("category","TRADE_LICENCE").param("title","C of Q").param("issuer","Issuer").principal(()->"worker"))
      .andExpect(status().is4xxClientError());
    mvc.perform(multipart("/api/profile/credentials").file(file(pdf)).param("category","TRADE_LICENCE").param("title","C of Q").param("issuer","Issuer").header("X-EWB-Credential-Action","1").principal(()->"worker"))
      .andExpect(status().isCreated());
  }
}
