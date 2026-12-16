package com.example.remoteportal.service;

import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.*;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicBoolean;
import static org.junit.jupiter.api.Assertions.*;

class PlayPurchaseCoordinatorTest {
    private EmbeddedDatabase source;
    private PlaySubscriptionLedger ledger;
    private String alice,bob;
    private final String oldToken="old-purchase-token-123456";
    private final String newToken="new-purchase-token-123456";
    @BeforeEach void setup(){
        source=new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
        var db=new JdbcTemplate(source);
        db.execute("create table client_account(username varchar(255) primary key,enabled boolean not null,subscription_tier varchar(20),stripe_subscription_id varchar(255),stripe_subscription_status varchar(40),stripe_checkout_session_id varchar(255))");
        db.update("insert into client_account(username,enabled,subscription_tier) values('alice',true,'TIER_1'),('bob',true,'TIER_1')");
        var manager=new DataSourceTransactionManager(source);
        var accounts=new PlayBillingAccountStore(db,manager);accounts.initialize();
        alice=accounts.accountId("alice");bob=accounts.accountId("bob");
        byte[] key=new byte[32];new java.security.SecureRandom().nextBytes(key);
        ledger=new PlaySubscriptionLedger(db,manager,key,true);ledger.initialize();
    }
    @AfterEach void close(){source.shutdown();}
    private PlayPurchasePolicy.Verified state(boolean ack,String linked){
        return new PlayPurchasePolicy.Verified("ewb_tier2_monthly","TIER_2","SUBSCRIPTION_STATE_ACTIVE",Instant.now().plusSeconds(3600),true,ack,true,linked);
    }
    @Test void replacementCannotReactivateOldToken(){
        ledger.reconcile(alice,oldToken,(t,a,test)->state(true,""));
        ledger.reconcile(alice,newToken,(t,a,test)->state(true,oldToken));
        assertEquals(1,ledger.snapshots(alice,Instant.now()).size());
        assertThrows(IllegalStateException.class,()->ledger.reconcile(alice,oldToken,(t,a,test)->state(true,"")));
        assertThrows(IllegalStateException.class,()->ledger.reconcile(bob,"other-token-123456789",(t,a,test)->state(true,newToken)));
    }
    @Test void acknowledgementRequiresDurableGrantAndFreshProviderConfirmation(){
        var coordinator=new PlayPurchaseCoordinator(ledger,true);
        var granted=new AtomicBoolean(false);
        var acknowledged=new AtomicBoolean(false);
        PlaySubscriptionLedger.TrustedVerifier verify=(t,a,test)->state(acknowledged.get(),"");
        PlayPurchaseCoordinator.Acknowledger ack=(t,a,test)->{assertTrue(granted.get());acknowledged.set(true);};
        assertEquals(PlayPurchaseCoordinator.Outcome.GRANT_PENDING,coordinator.process(alice,newToken,verify,(a,t,s)->false,ack));
        assertFalse(acknowledged.get());
        assertEquals(PlayPurchaseCoordinator.Outcome.ACKNOWLEDGED,coordinator.process(alice,newToken,verify,(a,t,s)->{granted.set(true);return true;},ack));
        assertTrue(ledger.snapshots(alice,Instant.now()).getFirst().acknowledged());
    }
    @Test void failedAcknowledgementStaysRetryable(){
        var coordinator=new PlayPurchaseCoordinator(ledger,true);
        assertEquals(PlayPurchaseCoordinator.Outcome.ACKNOWLEDGEMENT_PENDING,coordinator.process(alice,newToken,
            (t,a,test)->state(false,""),(a,t,s)->true,(t,a,test)->{throw new java.io.IOException("offline");}));
        assertFalse(ledger.snapshots(alice,Instant.now()).getFirst().acknowledged());
    }
}
