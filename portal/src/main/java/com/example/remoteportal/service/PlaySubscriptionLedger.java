package com.example.remoteportal.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

/**
 * Inactive ledger for server-verified subscriptions, not the live entitlement source.
 * Serialize verification and writes under the binding row lock; never accept
 * a Verified object or observation timestamp from a client.
 */
public final class PlaySubscriptionLedger {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final PlayTokenCipher cipher;
    private final boolean testDomain;
    public PlaySubscriptionLedger(JdbcTemplate db, PlatformTransactionManager manager, byte[] masterKey, boolean testDomain) {
        this.db=db; this.tx=new TransactionTemplate(manager); this.testDomain=testDomain;
        this.cipher=new PlayTokenCipher(masterKey,testDomain?"test":"live");
    }
    public void initialize() {
        db.execute("create table if not exists play_subscription_ledger (token_fingerprint varchar(64) primary key, account_id varchar(64) not null references billing_account_binding(account_id) on delete cascade, token_envelope text not null, product_id varchar(80) not null, subscription_state varchar(80) not null, expires_at timestamp not null, acknowledged boolean not null, test_purchase boolean not null, verified_at timestamp not null)");
        db.execute("alter table play_subscription_ledger add column if not exists order_fingerprint varchar(64)");
        db.execute("create table if not exists play_voided_order (token_fingerprint varchar(64) not null, order_fingerprint varchar(64) not null, account_id varchar(64) not null references billing_account_binding(account_id) on delete cascade, primary key(token_fingerprint,order_fingerprint))");
        db.execute("create index if not exists play_ledger_account on play_subscription_ledger(account_id)");
        db.execute("create table if not exists play_token_replacement (old_fingerprint varchar(64) primary key, account_id varchar(64) not null references billing_account_binding(account_id) on delete cascade, new_fingerprint varchar(64) not null)");
    }
    @FunctionalInterface public interface TrustedVerifier {
        PlayPurchasePolicy.Verified verify(String token,String accountId,boolean allowTest) throws Exception;
    }
    public record Snapshot(String productId,String state,Instant expiresAt,boolean acknowledged,boolean testPurchase,boolean currentlyEligible) {}
    /** Use only with a server-side Publisher verifier. No controller exposes this. */
    public Snapshot reconcile(String accountId,String token,TrustedVerifier verifier) {
        if(verifier==null) throw new IllegalArgumentException("Missing trusted verifier");
        var sealed=cipher.seal(accountId,token);
        return tx.execute(status -> {
            var bindings=db.query("select account_id from billing_account_binding where account_id=? for update",(rs,n)->rs.getString(1),accountId);
            if(bindings.size()!=1) throw new IllegalArgumentException("Unknown billing account");
            var replaced=db.query("select account_id from play_token_replacement where old_fingerprint=?",(rs,n)->rs.getString(1),sealed.fingerprint());
            if(!replaced.isEmpty())throw new IllegalStateException("Purchase token was superseded");
            var owners=db.query("select account_id from play_subscription_ledger where token_fingerprint=?",(rs,n)->rs.getString(1),sealed.fingerprint());
            if(!owners.isEmpty() && !accountId.equals(owners.getFirst())) throw new IllegalStateException("Purchase belongs to a different account");
            PlayPurchasePolicy.Verified observed;
            try { observed=verifier.verify(token,accountId,testDomain); }
            catch(InterruptedException ex){Thread.currentThread().interrupt();throw new IllegalStateException("Verification interrupted");}
            catch(Exception ex){throw new IllegalStateException("Provider verification failed");}
            if(observed==null || observed.testPurchase()!=testDomain || observed.expiry()==null ||
               !PlayPurchasePolicy.TIERS.containsKey(observed.productId()))
                throw new IllegalStateException("Unexpected provider response");
            Instant now=Instant.now();
            if(observed.entitled() && observed.expiry().isAfter(now) && observed.linkedToken()!=null && !observed.linkedToken().isBlank()){
                String old=cipher.fingerprint(observed.linkedToken());
                if(old.equals(sealed.fingerprint()))throw new IllegalStateException("Invalid purchase replacement");
                var oldOwners=db.query("select account_id from play_subscription_ledger where token_fingerprint=?",(rs,n)->rs.getString(1),old);
                if(!oldOwners.isEmpty() && !accountId.equals(oldOwners.getFirst()))throw new IllegalStateException("Linked purchase belongs to a different account");
                var prior=db.query("select account_id,new_fingerprint from play_token_replacement where old_fingerprint=?",
                    (rs,n)->List.of(rs.getString(1),rs.getString(2)),old);
                if(prior.isEmpty())db.update("insert into play_token_replacement(old_fingerprint,account_id,new_fingerprint) values(?,?,?)",old,accountId,sealed.fingerprint());
                else if(!prior.getFirst().equals(List.of(accountId,sealed.fingerprint())))throw new IllegalStateException("Conflicting purchase replacement");
            }
            String order=observed.successfulOrderId()==null||observed.successfulOrderId().isBlank()?null:cipher.fingerprint(observed.successfulOrderId());
            boolean voided=order!=null && Boolean.TRUE.equals(db.queryForObject("select count(*)>0 from play_voided_order where token_fingerprint=? and order_fingerprint=?",Boolean.class,sealed.fingerprint(),order));
            String state=voided?"EWB_ORDER_VOIDED":observed.state();
            // Test and production must be separated by credentials, keys and database.
            if(owners.isEmpty()){
                db.update("insert into play_subscription_ledger(token_fingerprint,account_id,token_envelope,product_id,subscription_state,expires_at,acknowledged,test_purchase,verified_at,order_fingerprint) values(?,?,?,?,?,?,?,?,?,?)",
                    sealed.fingerprint(),accountId,sealed.envelope(),observed.productId(),state,Timestamp.from(observed.expiry()),observed.acknowledged(),observed.testPurchase(),Timestamp.from(now),order);
            }else{
                db.update("update play_subscription_ledger set token_envelope=?,product_id=?,subscription_state=?,expires_at=?,acknowledged=?,verified_at=?,order_fingerprint=? where token_fingerprint=? and account_id=?",
                    sealed.envelope(),observed.productId(),state,Timestamp.from(observed.expiry()),observed.acknowledged(),Timestamp.from(now),order,sealed.fingerprint(),accountId);
            }
            return snapshot(observed.productId(),state,observed.expiry(),observed.acknowledged(),observed.testPurchase(),now);
        });
    }
    public List<Snapshot> snapshots(String accountId,Instant now) {
        if(now==null)throw new IllegalArgumentException("Missing clock");
        return db.query("select product_id,subscription_state,expires_at,acknowledged,test_purchase from play_subscription_ledger p where account_id=? and test_purchase=? and not exists (select 1 from play_token_replacement r where r.old_fingerprint=p.token_fingerprint) order by verified_at desc",
            (rs,n)->snapshot(rs.getString(1),rs.getString(2),rs.getTimestamp(3).toInstant(),rs.getBoolean(4),rs.getBoolean(5),now),accountId,testDomain);
    }
    public String knownAccount(String token){
        var owners=db.query("select account_id from play_subscription_ledger where token_fingerprint=? and test_purchase=?",
            (rs,n)->rs.getString(1),cipher.fingerprint(token),testDomain);
        return owners.isEmpty()?null:owners.getFirst();
    }
    public boolean superseded(String token){
        return Boolean.TRUE.equals(db.queryForObject("select count(*)>0 from play_token_replacement where old_fingerprint=?",Boolean.class,cipher.fingerprint(token)));
    }
    /** Accept only a full void from authenticated Google push or Publisher API. */
    public void recordFullVoid(String accountId,String token,String orderId){
        String fingerprint=cipher.fingerprint(token),order=cipher.fingerprint(orderId);
        tx.executeWithoutResult(status->{
            var owner=db.query("select account_id from billing_account_binding where account_id=? for update",(rs,n)->rs.getString(1),accountId);
            if(owner.size()!=1 || !accountId.equals(knownAccount(token)))throw new IllegalStateException("Unknown purchase");
            if(!Boolean.TRUE.equals(db.queryForObject("select count(*)>0 from play_voided_order where token_fingerprint=? and order_fingerprint=?",Boolean.class,fingerprint,order)))
                db.update("insert into play_voided_order(token_fingerprint,order_fingerprint,account_id) values(?,?,?)",fingerprint,order,accountId);
            db.update("update play_subscription_ledger set subscription_state='EWB_ORDER_VOIDED' where token_fingerprint=? and order_fingerprint=? and account_id=?",fingerprint,order,accountId);
        });
    }
    /** Bounded internal polling; tokens never leave the backend or appear in logs. */
    public record Due(String accountId,String token) {}
    public List<Due> due(Instant before,int limit){
        if(limit<1 || limit>100)throw new IllegalArgumentException("Invalid batch size");
        return db.query("select account_id,token_fingerprint,token_envelope from play_subscription_ledger p where verified_at<=? and test_purchase=? and not exists (select 1 from play_token_replacement r where r.old_fingerprint=p.token_fingerprint) order by verified_at limit ?",
          (rs,n)->new Due(rs.getString(1),cipher.open(rs.getString(1),new PlayTokenCipher.Sealed(rs.getString(2),rs.getString(3)))),Timestamp.from(before),testDomain,limit);
    }
    private static Snapshot snapshot(String product,String state,Instant expiry,boolean ack,boolean test,Instant now) {
        boolean eligible=ack && expiry.isAfter(now) && List.of("SUBSCRIPTION_STATE_ACTIVE","SUBSCRIPTION_STATE_IN_GRACE_PERIOD","SUBSCRIPTION_STATE_CANCELED").contains(state);
        return new Snapshot(product,state,expiry,ack,test,eligible);
    }
}
