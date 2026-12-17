package com.example.remoteportal.service;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.*;
import java.time.Instant;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class AppleBillingLedgerTest {
    private EmbeddedDatabase source;
    private JdbcTemplate db;
    private AppleBillingLedger ledger;
    private PlayBillingAccountStore shared;
    @BeforeEach void setup(){
        source=new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
        db=new JdbcTemplate(source);
        db.execute("create table client_account(username varchar(255) primary key,enabled boolean not null,subscription_tier varchar(20),stripe_subscription_id varchar(255),stripe_subscription_status varchar(40),stripe_checkout_session_id varchar(255),play_purchase_reserved boolean default false,apple_purchase_reserved boolean default false,apple_granted_tier varchar(20),apple_grant_until timestamp)");
        db.execute("create table account_deletion_request(username varchar(255) primary key)");
        db.update("insert into client_account(username,enabled,subscription_tier) values('alice',true,'TIER_1'),('bob',true,'TIER_1'),('enterprise',true,'TIER_4')");
        var manager=new DataSourceTransactionManager(source);
        ledger=new AppleBillingLedger(db,manager);ledger.initialize();
        shared=new PlayBillingAccountStore(db,manager);
    }
    @AfterEach void close(){source.shutdown();}
    private ApplePurchasePolicy.Verified fixture(boolean eligible,String tier){
        return new ApplePurchasePolicy.Verified("123456789","123456790",tier,Instant.now().plusSeconds(3600),eligible);
    }
    @Test void reservationsPreventCrossStorePurchaseAndDeletionPending(){
        UUID attempt=UUID.randomUUID(),token=ledger.reserve("alice",attempt);
        assertEquals(token,ledger.reserve("alice",attempt));
        assertThrows(IllegalStateException.class,()->shared.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.PLAY,UUID.randomUUID()));
        shared.reserveNewPurchase("bob",PlayBillingAccountStore.Provider.PLAY,UUID.randomUUID());
        assertThrows(IllegalStateException.class,()->ledger.reserve("bob",UUID.randomUUID()));
        assertThrows(IllegalStateException.class,()->ledger.reserve("enterprise",UUID.randomUUID()));
    }
    @Test void verifiedAppleGrantCannotBeClaimedByAnotherAccountOrOverwriteBaseTier(){
        UUID account=ledger.reserve("alice",UUID.randomUUID());ledger.reserve("bob",UUID.randomUUID());
        assertTrue(ledger.reconcile("alice",id->{assertEquals(account,id);return fixture(true,"TIER_3");}));
        assertEquals("TIER_3",db.queryForObject("select apple_granted_tier from client_account where username='alice'",String.class));
        assertThrows(IllegalStateException.class,()->ledger.reconcile("bob",id->fixture(true,"TIER_3")));
        assertFalse(ledger.reconcile("alice",id->fixture(false,"TIER_3")));
        assertNull(db.queryForObject("select apple_granted_tier from client_account where username='alice'",String.class));
        assertEquals("TIER_1",db.queryForObject("select subscription_tier from client_account where username='alice'",String.class));
        db.update("insert into account_deletion_request values('enterprise')");
        assertThrows(IllegalStateException.class,()->ledger.reserve("enterprise",UUID.randomUUID()));
    }
}
