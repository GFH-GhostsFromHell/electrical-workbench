package com.example.remoteportal.service;

import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.*;
import java.time.Instant;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class PlaySubscriptionLedgerTest {
    private EmbeddedDatabase dbSource;
    private JdbcTemplate db;
    private PlaySubscriptionLedger ledger;
    private String alice,bob;
    private final String token="test-purchase-token-123456789";
    @BeforeEach void init(){
        dbSource=new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
        db=new JdbcTemplate(dbSource);
        db.execute("create table client_account(username varchar(255) primary key,enabled boolean not null,subscription_tier varchar(20),stripe_subscription_id varchar(255),stripe_subscription_status varchar(40),stripe_checkout_session_id varchar(255))");
        db.update("insert into client_account(username,enabled,subscription_tier) values('alice',true,'TIER_1'),('bob',true,'TIER_1')");
        var manager=new DataSourceTransactionManager(dbSource);
        var accounts=new PlayBillingAccountStore(db,manager);accounts.initialize();
        alice=accounts.accountId("alice");bob=accounts.accountId("bob");
        byte[] key=new byte[32];new java.security.SecureRandom().nextBytes(key);
        ledger=new PlaySubscriptionLedger(db,manager,key,true);ledger.initialize();
    }
    @AfterEach void close(){dbSource.shutdown();}
    private PlayPurchasePolicy.Verified state(String state,boolean ack,boolean test){
        return new PlayPurchasePolicy.Verified("ewb_tier2_monthly","TIER_2","SUBSCRIPTION_STATE_"+state,Instant.now().plusSeconds(3600),true,ack,test);
    }
    @Test void fullVoidAppliesToSpecificRenewalOrderOnly(){
        String old="GPA.1234-5678-9012-34567",next="GPA.1234-5678-9012-34567..1";
        PlaySubscriptionLedger.TrustedVerifier first=(t,a,test)->new PlayPurchasePolicy.Verified("ewb_tier2_monthly","TIER_2","SUBSCRIPTION_STATE_ACTIVE",Instant.now().plusSeconds(3600),true,true,true,"",old);
        PlaySubscriptionLedger.TrustedVerifier renewed=(t,a,test)->new PlayPurchasePolicy.Verified("ewb_tier2_monthly","TIER_2","SUBSCRIPTION_STATE_ACTIVE",Instant.now().plusSeconds(3600),true,true,true,"",next);
        assertTrue(ledger.reconcile(alice,token,first).currentlyEligible());
        ledger.recordFullVoid(alice,token,old);
        ledger.recordFullVoid(alice,token,old);
        assertFalse(ledger.reconcile(alice,token,first).currentlyEligible());
        assertTrue(ledger.reconcile(alice,token,renewed).currentlyEligible());
        ledger.recordFullVoid(alice,token,old);
        assertTrue(ledger.snapshots(alice,Instant.now()).getFirst().currentlyEligible());
        assertThrows(IllegalStateException.class,()->ledger.recordFullVoid(bob,token,next));
    }
    @Test void encryptsTokensRejectsSecondOwnerAndTracksLifecycle(){
        var initial=ledger.reconcile(alice,token,(t,a,test)->state("ACTIVE",false,true));
        assertFalse(initial.currentlyEligible());
        assertFalse(db.queryForObject("select token_envelope from play_subscription_ledger",String.class).contains(token));
        assertTrue(ledger.reconcile(alice,token,(t,a,test)->state("ACTIVE",true,true)).currentlyEligible());
        assertThrows(IllegalStateException.class,()->ledger.reconcile(bob,token,(t,a,test)->state("ACTIVE",true,true)));
        assertFalse(ledger.reconcile(alice,token,(t,a,test)->state("ON_HOLD",true,true)).currentlyEligible());
        assertEquals(1,ledger.snapshots(alice,Instant.now()).size());
        assertTrue(ledger.snapshots(bob,Instant.now()).isEmpty());
        assertThrows(IllegalStateException.class,()->ledger.reconcile(alice,token,(t,a,test)->state("ACTIVE",true,false)));
        assertFalse(ledger.snapshots(alice,Instant.now()).getFirst().currentlyEligible());
        db.update("delete from client_account where username='alice'");
        assertTrue(ledger.snapshots(alice,Instant.now()).isEmpty());
    }
}
