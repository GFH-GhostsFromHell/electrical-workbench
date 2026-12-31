package com.example.remoteportal.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import java.util.Map;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class GoogleAccountIdentityTest {
  private JdbcTemplate db;
  private ClientAccountStore accounts;

  @BeforeEach
  void setup(){
    String url="jdbc:h2:mem:gacct_"+UUID.randomUUID().toString().replace("-","")+";DB_CLOSE_DELAY=-1";
    db=new JdbcTemplate(new DriverManagerDataSource(url,"sa",""));
    accounts=new ClientAccountStore(db,new BCryptPasswordEncoder(),"seedUser","local-password-123","Seed");
    accounts.init();
  }

  @Test void verifiedGoogleNewSignupGetsTierOneAndStableSubject(){
    String username=accounts.ensureGoogleAccount(" NewUser@Example.com ","New User","google-sub-001");
    assertEquals("newuser@example.com",username);
    Map<String,Object> profile=accounts.get(username);
    assertEquals("TIER_1",profile.get("subscriptionTier"));
    assertEquals("GOOGLE",profile.get("authProvider"));
    assertEquals(true,db.queryForObject("select email_verified from client_account where username=?",Boolean.class,username));
    assertEquals("google-sub-001",db.queryForObject("select google_subject from client_account where username=?",String.class,username));
    assertEquals(username,accounts.ensureGoogleAccount("NEWUSER@example.com","Updated","google-sub-001"));
    assertEquals("Updated",accounts.get(username).get("displayName"));
  }

  @Test void GoogleIdentityChangeEmailPreservesOriginalUsernameAndSubscription(){
    String username=accounts.ensureGoogleAccount("worker@example.com","Worker","immutable-sub");
    db.update("update client_account set subscription_tier='TIER_3' where username=?",username);
    assertEquals(username,accounts.ensureGoogleAccount("newaddress@example.com","Worker","immutable-sub"));
    assertEquals("TIER_3",accounts.tier(username));
    assertEquals("newaddress@example.com",accounts.get(username).get("email"));
    assertEquals(username,accounts.get(username).get("username"));
  }

  @Test void anUnprovenMatchingEmailNeverTakesOverAPasswordAccount(){
    accounts.upsert("licensedworker","Worker","worker@example.com","existing-pass-123",true,"TIER_2");
    assertThrows(IllegalStateException.class,
        ()->accounts.ensureGoogleAccount("worker@example.com","Wrong identity","attacker-google-sub"));
    assertEquals("PASSWORD",accounts.get("licensedworker").get("authProvider"));
    assertEquals("TIER_2",accounts.tier("licensedworker"));
    assertNull(db.queryForObject("select google_subject from client_account where username='licensedworker'",String.class));
  }

  @Test void disabledAccountsStayDisabledOnGoogleLogin(){
    String username=accounts.ensureGoogleAccount("worker@example.com","Worker","worker-sub");
    db.update("update client_account set enabled=false where username=?",username);
    assertThrows(IllegalStateException.class,
        ()->accounts.ensureGoogleAccount("worker@example.com","Worker","worker-sub"));
    assertEquals(false,accounts.get(username).get("enabled"));
  }

  @Test void explicitPasswordConfirmedLinkPreservesUsernamePasswordTierAndHistory(){
    accounts.upsert("fieldtech","Field Tech","fieldtech@example.com","correct-pass-123",true,"TIER_3");
    assertThrows(IllegalArgumentException.class,
        ()->accounts.requirePasswordForGoogleLink("fieldtech","wrong-pass"));
    assertDoesNotThrow(()->accounts.requirePasswordForGoogleLink("fieldtech","correct-pass-123"));
    assertThrows(IllegalStateException.class,
        ()->accounts.linkGoogleAccount("fieldtech","other@example.com","subject-123"));
    assertEquals("fieldtech",accounts.linkGoogleAccount("fieldtech","fieldtech@example.com","subject-123"));
    assertEquals("PASSWORD_GOOGLE",accounts.get("fieldtech").get("authProvider"));
    assertEquals("TIER_3",accounts.tier("fieldtech"));
    assertEquals("fieldtech",accounts.ensureGoogleAccount("fieldtech@example.com","Field Tech","subject-123"));
    assertEquals("fieldtech",accounts.loadUserByUsername("fieldtech").getUsername());
    assertTrue(new BCryptPasswordEncoder().matches("correct-pass-123",
        db.queryForObject("select password_hash from client_account where username='fieldtech'",String.class)));
  }

  @Test void GoogleIdentityCannotBeReusedAcrossTwoAccounts(){
    accounts.upsert("account1","One","one@example.com","password1-123",true,"TIER_1");
    accounts.upsert("account2","Two","two@example.com","password2-123",true,"TIER_1");
    assertEquals("account1",accounts.linkGoogleAccount("account1","one@example.com","same-sub"));
    assertThrows(IllegalStateException.class,
        ()->accounts.linkGoogleAccount("account2","two@example.com","same-sub"));
  }

  @Test void GoogleOnlyAccountsDoNotAcceptPasswordLinkOrChange(){
    String google=accounts.ensureGoogleAccount("only@example.com","Only","subject-456");
    assertThrows(IllegalArgumentException.class,
        ()->accounts.requirePasswordForGoogleLink(google,"password123"));
    assertThrows(IllegalArgumentException.class,
        ()->accounts.changePassword(google,"password123","different-password123"));
  }

  @Test void anEmailSharedWithAnotherAccountIsRefusedBeforeItLocksGoogleOut(){
    accounts.upsert("older","Older","shared@example.com","older-pass-123",true,"TIER_1");
    accounts.upsert("main","Main",null,"main-pass-1234",true,"TIER_4");
    assertThrows(IllegalArgumentException.class,()->accounts.updateProfile("main","Main"," Shared@Example.com ",null));
    assertNull(accounts.get("main").get("email"));
    // Saved before the check existed.
    db.update("update client_account set email='shared@example.com' where username='main'");
    assertDoesNotThrow(()->accounts.updateProfile("main","New name","shared@example.com",null));
    assertEquals("New name",accounts.get("main").get("displayName"));
    assertTrue(assertThrows(IllegalArgumentException.class,()->accounts.requirePasswordForGoogleLink("main","wrong")).getMessage().contains("password is incorrect"));
    assertTrue(assertThrows(IllegalArgumentException.class,()->accounts.requirePasswordForGoogleLink("main","main-pass-1234")).getMessage().contains("already uses this email"));
    assertEquals(GoogleAccountException.Reason.TAKEN,assertThrows(GoogleAccountException.class,()->accounts.linkGoogleAccount("main","shared@example.com","sub-main")).reason());
    assertEquals("PASSWORD",accounts.get("main").get("authProvider"));
    accounts.updateProfile("main","Main"," own@example.com ",null);
    assertEquals("own@example.com",accounts.get("main").get("email"));
    accounts.linkGoogleAccount("main","own@example.com","sub-main");
    assertEquals("main",accounts.ensureGoogleAccount("own@example.com","Main","sub-main"));
  }

  @Test void aRefusalSaysWhy(){
    accounts.upsert("worker","Worker","worker@example.com","existing-pass-123",true,"TIER_2");
    assertEquals(GoogleAccountException.Reason.CONFIRM,refusal("worker@example.com","sub-w"));
    assertEquals(GoogleAccountException.Reason.MISMATCH,assertThrows(GoogleAccountException.class,()->accounts.linkGoogleAccount("worker","other@example.com","sub-w")).reason());
  }

  private GoogleAccountException.Reason refusal(String email,String subject){
    return assertThrows(GoogleAccountException.class,()->accounts.ensureGoogleAccount(email,"Google Name",subject)).reason();
  }
  private void provedAccount(String username,String email){
    accounts.upsert(username,"Chosen Name",email,"existing-pass-123",true,"TIER_3");
    db.update("update client_account set email_verified=true,verified_email=lower(email) where username=?",username);
  }

  @Test void aProvedGmailAccountIsConnectedByItself(){
    provedAccount("fieldtech","FieldTech@gmail.com");
    assertEquals("fieldtech",accounts.ensureGoogleAccount("fieldtech@gmail.com","Google Name","sub-1"));
    assertEquals("fieldtech",accounts.ensureGoogleAccount("fieldtech@gmail.com","Google Name","sub-1"));
    assertEquals("PASSWORD_GOOGLE",accounts.get("fieldtech").get("authProvider"));
    assertEquals("TIER_3",accounts.tier("fieldtech"));
    assertEquals("Chosen Name",accounts.get("fieldtech").get("displayName"));
    assertDoesNotThrow(()->accounts.requirePasswordForGoogleLink("fieldtech","existing-pass-123"));
    assertEquals(1,db.queryForObject("select count(*) from client_account where lower(email)='fieldtech@gmail.com'",Integer.class));
    assertEquals(GoogleAccountException.Reason.TAKEN,refusal("fieldtech@gmail.com","sub-2"));
  }

  @Test void changingTheProfileEmailToSomebodyElsesDoesNotProveIt(){
    provedAccount("attacker","attacker@gmail.com");
    accounts.updateProfile("attacker","A","victim@gmail.com",null);
    assertEquals(GoogleAccountException.Reason.CONFIRM,refusal("victim@gmail.com","victim-sub"));
    assertEquals("PASSWORD",accounts.get("attacker").get("authProvider"));
  }

  @Test void anAddressGoogleDoesNotRunNeedsThePasswordUnlessItIsWorkspace(){
    provedAccount("crew","crew@company.ca");
    assertEquals(GoogleAccountException.Reason.CONFIRM,refusal("crew@company.ca","sub-c"));
    assertEquals("crew",accounts.ensureGoogleAccount("crew@company.ca","Crew","sub-c","company.ca"));
  }

  @Test void disabledAndUnfinishedAccountsAreNotConnected(){
    provedAccount("off","off@gmail.com");
    db.update("update client_account set enabled=false where username='off'");
    assertEquals(GoogleAccountException.Reason.DISABLED,refusal("off@gmail.com","sub-o"));
    accounts.upsert("half","Half","half@gmail.com","existing-pass-123",false,"TIER_1");
    assertEquals(GoogleAccountException.Reason.PENDING,refusal("half@gmail.com","sub-h"));
    assertEquals(false,accounts.get("half").get("enabled"));
  }

  @Test void anEmailedCodeProvesTheAddressItWasSentToAndNoOther(){
    var mail=org.mockito.Mockito.mock(MailDeliveryService.class);
    org.mockito.Mockito.when(mail.configured()).thenReturn(true);
    var code=org.mockito.ArgumentCaptor.forClass(String.class);
    var lifecycle=new AccountLifecycleService(db,new BCryptPasswordEncoder(),mail,accounts);
    lifecycle.init();
    lifecycle.beginRegistration("newtech","New","NewTech@gmail.com","existing-pass-123","TIER_1");
    assertEquals(GoogleAccountException.Reason.PENDING,refusal("newtech@gmail.com","sub-n"));
    org.mockito.Mockito.verify(mail).sendVerificationCode(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyString(),code.capture());
    lifecycle.verifyRegistration("newtech",code.getValue());
    // A reset code sent to the old address, used after the profile address was changed.
    lifecycle.beginPasswordReset("newtech");
    org.mockito.Mockito.verify(mail).sendPasswordResetCode(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyString(),code.capture());
    accounts.updateProfile("newtech","New","victim@gmail.com",null);
    lifecycle.completePasswordReset("newtech",code.getValue(),"another-pass-123");
    assertEquals(GoogleAccountException.Reason.CONFIRM,refusal("victim@gmail.com","victim-sub"));
    accounts.updateProfile("newtech","New","newtech@gmail.com",null);
    assertEquals("newtech",accounts.ensureGoogleAccount("newtech@gmail.com","New","sub-n"));
  }

  @Test void missingGoogleIdentityIsRejected(){
    assertThrows(IllegalArgumentException.class,
        ()->accounts.ensureGoogleAccount("someone@example.com","Name"," "));
    assertThrows(IllegalArgumentException.class,
        ()->accounts.ensureGoogleAccount("not-an-email","Name","sub-987"));
  }
}
