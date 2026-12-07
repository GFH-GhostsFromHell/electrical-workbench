package com.example.remoteportal.service;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Explicitly sandbox-only orchestration. No production purchase enablement.
 * Use a dedicated PostgreSQL sandbox and Google license-test purchases.
 */
@Service
@ConditionalOnProperty(name="app.play.billing.sandbox-enabled",havingValue="true")
public class PlayBillingSandboxService {
    private final JdbcTemplate db;
    private final ClientAccountStore accounts;
    private final TierCheckoutService stripeSchemaDependency;
    private final TransactionTemplate tx;
    private final PlayBillingAccountStore bindings;
    private final PlaySubscriptionLedger ledger;
    private final PlayPurchaseCoordinator coordinator;
    private final String origin,serviceId;
    private PlayPublisherVerifier publisher;
    public PlayBillingSandboxService(JdbcTemplate db,ClientAccountStore accounts,TierCheckoutService stripeSchemaDependency,
        PlatformTransactionManager manager,@Value("${PLAY_TOKEN_KEY_BASE64:}") String key,
        @Value("${APP_BASE_URL:}") String origin,@Value("${RENDER_SERVICE_ID:}") String serviceId) {
        this.db=db;this.accounts=accounts;this.stripeSchemaDependency=stripeSchemaDependency;
        this.origin=origin;this.serviceId=serviceId;
        this.tx=new TransactionTemplate(manager);
        byte[] raw=Base64.getDecoder().decode(key);
        this.bindings=new PlayBillingAccountStore(db,manager);
        this.ledger=new PlaySubscriptionLedger(db,manager,raw,true);
        Arrays.fill(raw,(byte)0);
        this.coordinator=new PlayPurchaseCoordinator(ledger,true);
    }
    @PostConstruct void init() throws Exception {
        if(!sandboxAllowed(origin,serviceId,db.queryForObject("select current_schema",String.class)))
            throw new IllegalStateException("Play billing requires a dedicated non-production sandbox");
        bindings.initialize();ledger.initialize();
        db.execute("create table if not exists play_rtdn_receipt (message_id varchar(160) primary key, processed_at timestamp not null)");
        publisher=PlayPublisherVerifier.fromApplicationDefaultCredentials();
    }
    static boolean sandboxAllowed(String origin,String serviceId,String schema){
        try{
            var uri=java.net.URI.create(origin);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getRawUserInfo()==null
              && !uri.getHost().endsWith(".") && !"remote-javafx-portal.onrender.com".equalsIgnoreCase(uri.getHost())
              && serviceId!=null && !serviceId.isBlank() && !"srv-dbj3eoc9v7es73916h1g".equals(serviceId)
              && "electrical_workbench_sandbox".equals(schema);
        }catch(RuntimeException invalid){return false;}
    }
    public Map<String,Object> options(String user){
        String canonical=canonical(user);
        boolean reserved=Boolean.TRUE.equals(db.queryForObject("select play_purchase_reserved from client_account where username=?",Boolean.class,canonical));
        return Map.of("enabled",true,"testOnly",true,"currentTier",accounts.tier(canonical),"reserved",reserved,
            "productIds",List.of("ewb_tier2_monthly","ewb_tier3_monthly"));
    }
    public Map<String,Object> reserve(String user,UUID attempt){
        String canonical=canonical(user);
        return tx.execute(status->{
            lock(canonical);
            if(Boolean.TRUE.equals(db.queryForObject("select apple_purchase_reserved from client_account where username=?",Boolean.class,canonical)))
                throw new IllegalStateException("Apple billing requires reconciliation");
            Integer pending=db.queryForObject("select count(*) from account_deletion_request where username=?",Integer.class,canonical);
            if(pending!=null&&pending>0)throw new IllegalStateException("Account deletion is pending");
            var reservation=bindings.reserveNewPurchase(canonical,PlayBillingAccountStore.Provider.PLAY,attempt);
            db.update("update client_account set play_purchase_reserved=true where username=?",canonical);
            return Map.of("accountId",reservation.accountId(),"testOnly",true,"attemptId",reservation.attemptId().toString());
        });
    }
    public Map<String,Object> verify(String user,String token){
        String canonical=canonical(user);
        String accountId=bindings.accountId(canonical);
        // Restore is permitted only for an already reserved account. A client
        // cannot create a new billing relationship by claiming someone else's token.
        if(!Boolean.TRUE.equals(db.queryForObject("select play_purchase_reserved from client_account where username=?",Boolean.class,canonical)))
            throw new IllegalStateException("No Play billing reservation exists");
        var outcome=reconcile(accountId,token);
        return Map.of("outcome",outcome.name(),"currentTier",accounts.tier(canonical),"testOnly",true);
    }
    private String canonical(String user){
        var account=accounts.get(user);
        if(!Boolean.TRUE.equals(account.get("enabled")))throw new IllegalStateException("Account disabled");
        return (String)account.get("username");
    }
    private void lock(String username){
        var rows=db.query("select username from client_account where username=? and enabled=true for update",(rs,n)->rs.getString(1),username);
        if(rows.size()!=1)throw new IllegalStateException("Account unavailable");
    }
    private PlayPurchaseCoordinator.Outcome reconcile(String accountId,String token){
        var outcome=coordinator.process(accountId,token,publisher::verify,(id,t,s)->recompute(id,true),publisher::acknowledgeVerified);
        recompute(accountId,outcome==PlayPurchaseCoordinator.Outcome.ACKNOWLEDGEMENT_PENDING);
        return outcome;
    }
    /**
     * Keep Stripe/admin base tier untouched. Recompute from fresh provider rows
     * in a separate committed transaction before acknowledging. Short lease
     * prevents indefinite access on provider outage.
     */
    private boolean recompute(String accountId,boolean permitPendingAck){
        return Boolean.TRUE.equals(tx.execute(status->{
            var users=db.query("select username from billing_account_binding where account_id=?",(rs,n)->rs.getString(1),accountId);
            if(users.size()!=1)return false;
            String user=users.getFirst();
            lock(user);
            db.query("select account_id from billing_account_binding where account_id=? for update",(rs,n)->rs.getString(1),accountId);
            Instant now=Instant.now(),oldest=now.minus(24,ChronoUnit.HOURS);
            var rows=db.query("select product_id,expires_at,verified_at from play_subscription_ledger p where account_id=? and test_purchase=true and subscription_state in ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED') and expires_at>? and verified_at>? and (acknowledged=true or ?=true) and not exists (select 1 from play_token_replacement r where r.old_fingerprint=p.token_fingerprint)",
                (rs,n)->new Grant(PlayPurchasePolicy.TIERS.get(rs.getString(1)),rs.getTimestamp(2).toInstant(),rs.getTimestamp(3).toInstant()),accountId,Timestamp.from(now),Timestamp.from(oldest),permitPendingAck);
            Grant selected=rows.stream().filter(g->g.tier()!=null)
                .max(Comparator.comparingInt(g->ClientAccountStore.TIERS.indexOf(g.tier()))).orElse(null);
            Instant until=selected==null?null:min(selected.expiry(),selected.checked().plus(24,ChronoUnit.HOURS));
            db.update("update client_account set play_granted_tier=?,play_grant_until=? where username=?",selected==null?null:selected.tier(),until==null?null:Timestamp.from(until),user);
            return selected!=null;
        }));
    }
    /** Triggered by the separately authenticated Pub/Sub receiver. Never trust event state as an entitlement. */
    public void notification(String messageId,PlayNotification notice){
        if(Boolean.TRUE.equals(db.queryForObject("select count(*)>0 from play_rtdn_receipt where message_id=?",Boolean.class,messageId)))return;
        if(notice.kind()!=PlayNotification.Kind.TEST && notice.kind()!=PlayNotification.Kind.IGNORED){
            String account=ledger.knownAccount(notice.token());
            // The sandbox processes only purchases already registered to a verified test account.
            // An unseen purchase is recovered through the Android restore flow.
            if(account!=null){
                if(notice.kind()==PlayNotification.Kind.FULL_VOID){
                    ledger.recordFullVoid(account,notice.token(),notice.orderId());
                    recompute(account,false);
                }
                if(!ledger.superseded(notice.token()))reconcile(account,notice.token());
            }
        }
        try{db.update("insert into play_rtdn_receipt(message_id,processed_at) values(?,?)",messageId,Timestamp.from(Instant.now()));}
        catch(org.springframework.dao.DuplicateKeyException replay){/* Concurrent retry was already recorded. */}
    }

    private record Grant(String tier,Instant expiry,Instant checked){}
    private static Instant min(Instant a,Instant b){return a.isBefore(b)?a:b;}
    @Scheduled(fixedDelay=21600000,initialDelay=180000)
    public void refundBackfill(){
        try{
            publisher.scanVoidedOrders((token,order)->{
                String account=ledger.knownAccount(token);
                if(account!=null){
                    ledger.recordFullVoid(account,token,order);
                    recompute(account,false);
                }
            });
        }catch(InterruptedException interrupted){Thread.currentThread().interrupt();}
        catch(Exception failed){
            // Do not log exception details (they could contain provider identifiers).
            org.slf4j.LoggerFactory.getLogger(PlayBillingSandboxService.class).warn("Sandbox Play voided-order backfill did not complete; next scheduled scan will retry.");
        }
    }
    @Scheduled(fixedDelayString="${PLAY_BILLING_POLL_MS:300000}",initialDelay=60000)
    public void poll(){
        // A bounded poll covers renewal/expiry/hold/revocation for known tokens.
        // RTDN and voided purchase reconciliation still required before live enablement.
        for(var entry:ledger.due(Instant.now().minus(5,ChronoUnit.MINUTES),20)){
            try{reconcile(entry.accountId(),entry.token());}
            catch(RuntimeException failed){ /* No token/error details in logs. Existing lease expires. */ }
        }
    }
}
