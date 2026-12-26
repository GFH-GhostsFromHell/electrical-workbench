package com.example.remoteportal.service;

import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class TeamInvitationTest {
  JdbcTemplate db; ClientAccountStore accounts; EnterpriseAccountService team;

  @BeforeEach void setup() {
    db=new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:"+UUID.randomUUID()+";DB_CLOSE_DELAY=-1;MODE=PostgreSQL","sa",""));
    accounts=new ClientAccountStore(db,new BCryptPasswordEncoder(4),"seed","seed-password","Seed");accounts.init();
    team=new EnterpriseAccountService(db,accounts);team.init();
    db.execute("create table if not exists ewb_project_manager (owner_name varchar(255), project_name varchar(160), member_name varchar(255))");
    for(String[] a:new String[][]{{"Owner","TIER_4"},{"rival","TIER_4"},{"Sam","TIER_2"},{"pat","TIER_1"}})accounts.upsert(a[0],a[0]+" name",null,"password1",true,a[1]);
  }
  private String only(String who){var rows=team.invitationsFor(who);assertEquals(1,rows.size());return String.valueOf(rows.getFirst().get("id"));}
  private String refused(org.junit.jupiter.api.function.Executable e){return assertThrows(IllegalArgumentException.class,e).getMessage();}

  @Test void nothingChangesUntilAcceptedAndRemovalRestoresThePlan() {
    team.addMember("Owner","sam","TIER_1","Apprentice");
    assertEquals("TIER_2",accounts.tier("sam"));assertFalse(team.isManagedMember("sam"));assertFalse(team.hasActiveMembers("owner"));
    String id=only("SAM");
    refused(()->team.acceptInvitation("pat",id));
    assertEquals(true,team.acceptInvitation("sam",id).get("managed"));
    assertEquals("TIER_1",accounts.tier("sam"));assertTrue(team.invitationsFor("sam").isEmpty());
    refused(()->team.acceptInvitation("sam",id));
    team.addMember("Owner","Sam","TIER_3","Foreman"); // already on the team: updates the seat, no new invitation
    assertEquals("TIER_3",accounts.tier("sam"));assertTrue(team.invitationsFor("sam").isEmpty());
    team.removeMember("Owner","Sam");assertEquals("TIER_2",accounts.tier("sam"));
  }

  @Test void reasonsToRefuseAreToldToThePersonNotTheOwner() {
    db.update("update client_account set stripe_subscription_status='active' where username='Sam'");
    team.addMember("Owner","sam","TIER_1","");team.addMember("Owner","rival","TIER_1","");
    assertTrue(refused(()->team.acceptInvitation("Sam",only("Sam"))).contains("paying for your own plan"));
    assertTrue(refused(()->team.acceptInvitation("rival",only("rival"))).contains("Tier 4"));
    team.addMember("rival","pat","TIER_1","");team.acceptInvitation("pat",only("pat"));
    team.addMember("Owner","pat","TIER_1","");
    assertTrue(refused(()->team.acceptInvitation("pat",only("pat"))).contains("already on a business team"));
    assertEquals("rival",team.managingOwner("pat"));
    for(var i:(List<?>)team.dashboard("Owner").get("invitations"))assertEquals(Set.of("id","username","subscriptionTier","roleLabel","state","changedAt","expiresAt"),((Map<?,?>)i).keySet());
  }

  @Test void oldWithdrawnAndLapsedInvitationsDoNotWork() {
    team.addMember("Owner","sam","TIER_1","");String id=only("sam");
    db.update("update enterprise_invitation set expires_at=?",Timestamp.from(Instant.now().minusSeconds(5)));
    refused(()->team.acceptInvitation("sam",id));
    team.addMember("Owner","sam","TIER_1","");String next=only("sam");assertNotEquals(id,next);
    accounts.upsert("Owner","Owner name",null,null,true,"TIER_3");
    assertTrue(team.invitationsFor("sam").isEmpty());refused(()->team.acceptInvitation("sam",next));
    accounts.upsert("Owner","Owner name",null,null,true,"TIER_4");
    refused(()->team.cancelInvitation("rival",next));team.cancelInvitation("Owner",next);refused(()->team.acceptInvitation("sam",next));
  }

  @Test void aPersonCanLeaveAndTheOwnerSeesIt() {
    team.addMember("Owner","sam","TIER_1","Foreman");team.acceptInvitation("sam",only("sam"));
    db.update("insert into ewb_project_manager values('owner','P','sam')");
    assertEquals("TIER_2",team.membership("Sam").get("planAfterLeaving"));
    refused(()->team.leaveTeam("sam","rival"));refused(()->team.leaveTeam("pat","Owner"));
    accounts.upsert("Owner","Owner name",null,null,true,"TIER_3"); // leaving does not depend on the business still paying
    assertEquals(false,team.leaveTeam("SAM","owner").get("managed"));
    assertEquals("TIER_2",accounts.tier("sam"));assertEquals(0,db.queryForObject("select count(*) from ewb_project_manager",Integer.class));
    refused(()->team.leaveTeam("sam","Owner"));
    accounts.upsert("Owner","Owner name",null,null,true,"TIER_4");
    var left=(Map<?,?>)((List<?>)team.dashboard("Owner").get("invitations")).getFirst();
    assertEquals("LEFT",left.get("state"));assertEquals("Sam",left.get("username"));assertTrue(team.invitationsFor("sam").isEmpty());
    refused(()->team.acceptInvitation("sam",String.valueOf(left.get("id"))));
    team.addMember("Owner","sam","TIER_1","");team.acceptInvitation("sam",only("sam")); // may be invited back
    assertTrue(team.isManagedMember("sam"));
  }

  @Test void aDeclineHoldsForThirtyDaysAndInvitationsAreLimited() {
    team.addMember("Owner","sam","TIER_1","");String id=only("sam");team.declineInvitation("sam",id);
    refused(()->team.addMember("Owner","sam","TIER_1",""));refused(()->team.cancelInvitation("Owner",id));
    team.addMember("rival","sam","TIER_1","");assertEquals("rival",team.invitationsFor("sam").getFirst().get("ownerUsername"));
    db.update("update enterprise_invitation set expires_at=? where state='DECLINED'",Timestamp.from(Instant.now().minusSeconds(5)));
    team.addMember("Owner","sam","TIER_1","");assertEquals(2,team.invitationsFor("sam").size());
    Timestamp later=Timestamp.from(Instant.now().plus(Duration.ofDays(1)));
    for(int i=1;i<EnterpriseAccountService.MAX_WAITING;i++)db.update("insert into enterprise_invitation(id,owner_username,member_username,assigned_tier,role_label,state,created_at,expires_at) values(?,?,?,?,?,?,?,?)","x"+i,"Owner","person"+i,"TIER_1","","PENDING",later,later);
    assertTrue(refused(()->team.addMember("Owner","pat","TIER_1","")).contains("Cancel some"));
    team.addMember("Owner","sam","TIER_3",""); // changing a waiting offer is still allowed
  }
}
