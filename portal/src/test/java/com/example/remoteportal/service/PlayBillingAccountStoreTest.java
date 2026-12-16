package com.example.remoteportal.service;

import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import java.util.UUID;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

class PlayBillingAccountStoreTest {
    private EmbeddedDatabase database;
    private JdbcTemplate db;
    private PlayBillingAccountStore store;
    @BeforeEach void init() {
        database=new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
        db=new JdbcTemplate(database);
        db.execute("create table client_account(username varchar(255) primary key, enabled boolean not null, subscription_tier varchar(20), stripe_subscription_id varchar(255), stripe_subscription_status varchar(40), stripe_checkout_session_id varchar(255))");
        db.update("insert into client_account(username,enabled,subscription_tier) values('alice',true,'TIER_1'),('bob',true,'TIER_1'),('disabled',false,'TIER_1'),('paid',true,'TIER_3')");
        store=new PlayBillingAccountStore(db,new DataSourceTransactionManager(database));
        store.initialize();
    }
    @AfterEach void close(){database.shutdown();}
    @Test void stableOpaqueAccountIdsAndCanonicalIdentity() {
        String id=store.accountId("alice");
        assertTrue(id.matches("[a-f0-9]{64}"));
        assertEquals(id,store.accountId("alice"));
        assertNotEquals(id,store.accountId("bob"));
        assertThrows(IllegalStateException.class,()->store.accountId("disabled"));
        assertThrows(IllegalStateException.class,()->store.accountId("ALICE"));
    }
    @Test void competingAttemptsAreRejectedAndRetryIsIdempotent() {
        UUID attempt=UUID.randomUUID();
        var first=store.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.PLAY,attempt);
        assertEquals(first,store.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.PLAY,attempt));
        assertThrows(IllegalStateException.class,()->store.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.STRIPE,UUID.randomUUID()));
        assertThrows(IllegalStateException.class,()->store.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.PLAY,UUID.randomUUID()));
        assertThrows(IllegalStateException.class,()->store.reserveNewPurchase("paid",PlayBillingAccountStore.Provider.PLAY,UUID.randomUUID()));
    }
    @Test void unresolvedStripeAndChangedEntitlementsFailClosed() {
        UUID id=UUID.randomUUID();
        store.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.PLAY,id);
        db.update("update client_account set stripe_checkout_session_id='cs_pending' where username='alice'");
        assertThrows(IllegalStateException.class,()->store.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.PLAY,id));
        db.update("update client_account set stripe_subscription_id='sub_test',stripe_subscription_status='past_due' where username='bob'");
        assertThrows(IllegalStateException.class,()->store.reserveNewPurchase("bob",PlayBillingAccountStore.Provider.PLAY,UUID.randomUUID()));
    }
    @Test void concurrentProviderRequestsHaveExactlyOneWinner() throws Exception {
        ExecutorService pool=Executors.newFixedThreadPool(2);
        CountDownLatch start=new CountDownLatch(1);
        try {
            Callable<Boolean> play=()->reserve(start,PlayBillingAccountStore.Provider.PLAY);
            Callable<Boolean> stripe=()->reserve(start,PlayBillingAccountStore.Provider.STRIPE);
            Future<Boolean> a=pool.submit(play), b=pool.submit(stripe);
            start.countDown();
            assertNotEquals(a.get(10,TimeUnit.SECONDS),b.get(10,TimeUnit.SECONDS));
            assertEquals(1,db.queryForObject("select count(*) from billing_purchase_reservation",Integer.class));
        } finally {pool.shutdownNow();}
    }
    private boolean reserve(CountDownLatch start,PlayBillingAccountStore.Provider provider) throws InterruptedException {
        start.await();
        try {store.reserveNewPurchase("alice",provider,UUID.randomUUID());return true;}
        catch(IllegalStateException blocked){return false;}
    }
    @Test void customerErasureCascadesToBindingAndReservation() {
        store.reserveNewPurchase("alice",PlayBillingAccountStore.Provider.PLAY,UUID.randomUUID());
        db.update("delete from client_account where username='alice'");
        assertEquals(0,db.queryForObject("select count(*) from billing_account_binding",Integer.class));
        assertEquals(0,db.queryForObject("select count(*) from billing_purchase_reservation",Integer.class));
    }
}
