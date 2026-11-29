package com.example.remoteportal.service;

import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class CredentialStepUpTest {
  static final byte[] SECRET="12345678901234567890".getBytes(StandardCharsets.US_ASCII);
  CredentialStepUp step;
  JdbcTemplate db;
  MockHttpServletRequest req;
  @BeforeEach void setup(){
    var ds=new DriverManagerDataSource("jdbc:h2:mem:mfa_"+UUID.randomUUID()+";DB_CLOSE_DELAY=-1","sa","");
    db=new JdbcTemplate(ds);
    db.execute("create table client_account(username varchar(255) primary key)");
    db.update("insert into client_account values('boss'),('other')");
    step=new CredentialStepUp(db,new DataSourceTransactionManager(ds),"boss:"+Base64.getEncoder().encodeToString(SECRET));step.init();
    req=new MockHttpServletRequest();req.getSession();RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(req));
  }
  @AfterEach void cleanup(){RequestContextHolder.resetRequestAttributes();}
  @Test void knownTotpVectorAndReplay(){
    assertEquals("287082",CredentialStepUp.totp(SECRET,1));
    assertEquals(1,CredentialStepUp.matchingCounter(SECRET,"287082",59,-1));
    assertEquals(-1,CredentialStepUp.matchingCounter(SECRET,"287082",59,1));
  }
  @Test void verificationRequiresEnrolledUserAndSameSession(){
    assertFalse(step.enrolled("other"));assertFalse(step.verified("boss"));
    assertThrows(ResponseStatusException.class,()->step.require("boss"));
    String code=CredentialStepUp.totp(SECRET,Instant.now().getEpochSecond()/30);
    step.verify("boss",code);assertTrue(step.verified("boss"));assertFalse(step.verified("other"));
    var second=new MockHttpServletRequest();second.getSession();RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(second));
    assertFalse(step.verified("boss"));
    assertThrows(ResponseStatusException.class,()->step.verify("boss",code));
    RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(req));step.clear();assertFalse(step.verified("boss"));
  }
  @Test void attemptsPersistAcrossSessions(){
    for(int i=0;i<5;i++)assertThrows(ResponseStatusException.class,()->step.verify("boss","wrong"));
    assertEquals(5,db.queryForObject("select attempts from credential_mfa_state where username='boss'",Integer.class));
    var second=new MockHttpServletRequest();second.getSession();RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(second));
    String code=CredentialStepUp.totp(SECRET,Instant.now().getEpochSecond()/30);
    assertThrows(ResponseStatusException.class,()->step.verify("boss",code));assertFalse(step.verified("boss"));
  }
}
