package com.example.remoteportal.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

/** Sandbox Apple subscription persistence. Called only with a trusted Apple API verifier. */
public final class AppleBillingLedger {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final PlayBillingAccountStore bindings;
    public AppleBillingLedger(JdbcTemplate db,PlatformTransactionManager manager){
        this.db=db;tx=new TransactionTemplate(manager);bindings=new PlayBillingAccountStore(db,manager);
    }
    public void initialize(){
        bindings.initialize();
        db.execute("create table if not exists apple_subscription_ledger (original_id varchar(40) primary key,username varchar(255) not null references billing_account_binding(username) on delete cascade,transaction_id varchar(40) not null,tier varchar(20) not null,expires_at timestamp not null,eligible boolean not null,verified_at timestamp not null)");
        db.execute("alter table apple_subscription_ledger add column if not exists provider_state varchar(40) not null default 'UNCLASSIFIED'");
        db.execute("create index if not exists apple_ledger_owner on apple_subscription_ledger(username)");
    }
    public UUID accountToken(String username){
        return UUID.nameUUIDFromBytes(("ewb:apple:sandbox:v1:"+bindings.accountId(username)).getBytes(java.nio.charset.StandardCharsets.US_ASCII));
    }
    private void lock(String username){
        if(db.query("select username from client_account where username=? and enabled=true for update",(rs,n)->rs.getString(1),username).size()!=1)
            throw new IllegalStateException("Account unavailable");
    }
    public UUID reserve(String username,UUID attempt){
        return tx.execute(status->{
            lock(username);
            if(Boolean.TRUE.equals(db.queryForObject("select play_purchase_reserved from client_account where username=?",Boolean.class,username)))
                throw new IllegalStateException("Google Play billing requires reconciliation");
            if(Boolean.TRUE.equals(db.queryForObject("select count(*)>0 from account_deletion_request where username=?",Boolean.class,username)))
                throw new IllegalStateException("Account deletion pending");
            bindings.reserveNewPurchase(username,PlayBillingAccountStore.Provider.APPLE,attempt);
            db.update("update client_account set apple_purchase_reserved=true where username=?",username);
            return accountToken(username);
        });
    }
    @FunctionalInterface public interface TrustedCheck { ApplePurchasePolicy.Verified check(UUID account) throws Exception; }
    public boolean reconcile(String username,TrustedCheck verifier){
        return Boolean.TRUE.equals(tx.execute(status->{
            lock(username);
            if(!Boolean.TRUE.equals(db.queryForObject("select apple_purchase_reserved from client_account where username=?",Boolean.class,username)))
                throw new IllegalStateException("No Apple reservation");
            if(!Boolean.TRUE.equals(db.queryForObject("select count(*)>0 from billing_purchase_reservation where username=? and provider='APPLE'",Boolean.class,username)))
                throw new IllegalStateException("Apple provider reservation missing");
            ApplePurchasePolicy.Verified verified;
            try{verified=verifier.check(accountToken(username));}
            catch(Exception rejected){throw new IllegalStateException("Apple provider verification failed");}
            if(verified==null||!ApplePurchasePolicy.validId(verified.originalTransactionId())||
                !ApplePurchasePolicy.validId(verified.transactionId())||verified.expiresAt()==null||
                !List.of("TIER_2","TIER_3").contains(verified.tier()))throw new IllegalStateException("Invalid verified transaction");
            var owners=db.query("select username from apple_subscription_ledger where original_id=?",(rs,n)->rs.getString(1),verified.originalTransactionId());
            if(!owners.isEmpty()&&!username.equals(owners.getFirst()))throw new IllegalStateException("Subscription belongs to another account");
            Instant now=Instant.now();
            boolean eligible=verified.entitled()&&verified.expiresAt().isAfter(now);
            if(owners.isEmpty())db.update("insert into apple_subscription_ledger(original_id,username,transaction_id,tier,expires_at,eligible,verified_at,provider_state) values(?,?,?,?,?,?,?,?)",
                verified.originalTransactionId(),username,verified.transactionId(),verified.tier(),Timestamp.from(verified.expiresAt()),eligible,Timestamp.from(now),verified.providerState());
            else db.update("update apple_subscription_ledger set transaction_id=?,tier=?,expires_at=?,eligible=?,verified_at=?,provider_state=? where original_id=? and username=?",
                verified.transactionId(),verified.tier(),Timestamp.from(verified.expiresAt()),eligible,Timestamp.from(now),verified.providerState(),verified.originalTransactionId(),username);
            var grants=db.query("select tier,expires_at,verified_at from apple_subscription_ledger where username=? and eligible=true and expires_at>? and verified_at>?",
                (rs,n)->new Grant(rs.getString(1),rs.getTimestamp(2).toInstant(),rs.getTimestamp(3).toInstant()),username,Timestamp.from(now),Timestamp.from(now.minus(24,ChronoUnit.HOURS)));
            Grant best=grants.stream().max(Comparator.comparingInt((Grant g)->ClientAccountStore.TIERS.indexOf(g.tier())).thenComparing(Grant::until)).orElse(null);
            db.update("update client_account set apple_granted_tier=?,apple_grant_until=? where username=?",best==null?null:best.tier(),best==null?null:Timestamp.from(best.until()),username);
            return eligible;
        }));
    }
    private record Grant(String tier,Instant expiry,Instant checked){
        Instant until(){Instant lease=checked.plus(24,ChronoUnit.HOURS);return expiry.isBefore(lease)?expiry:lease;}
    }
    public String owner(String originalId){
        var users=db.query("select username from apple_subscription_ledger where original_id=?",(rs,n)->rs.getString(1),originalId);
        return users.isEmpty()?null:users.getFirst();
    }
    public record Due(String username,String originalId){}
    public List<Due> due(Instant before){
        return db.query("select username,original_id from apple_subscription_ledger where verified_at<=? order by verified_at limit 20",
            (rs,n)->new Due(rs.getString(1),rs.getString(2)),Timestamp.from(before));
    }
}
