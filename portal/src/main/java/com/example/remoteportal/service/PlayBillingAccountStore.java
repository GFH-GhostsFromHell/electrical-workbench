package com.example.remoteportal.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Staged purchase coordination. Deliberately not a Spring bean or public API.
 * Both providers must use the same reservation before this is activated.
 * Reservations must not expire merely because time passes: pending purchases
 * can settle later. A trusted provider reconciliation must resolve them.
 */
public final class PlayBillingAccountStore {
    public enum Provider { PLAY, STRIPE, APPLE }
    public record Reservation(String accountId, Provider provider, UUID attemptId) {}
    private record Account(String username, boolean enabled, String tier, String stripeSubscription,
                           String stripeStatus, String stripeCheckout) {}
    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate db;
    private final TransactionTemplate transaction;

    public PlayBillingAccountStore(JdbcTemplate db, PlatformTransactionManager manager) {
        this.db = db;
        this.transaction = new TransactionTemplate(manager);
    }

    /** Call only after client_account and Stripe schema have been initialized. */
    public void initialize() {
        db.execute("create table if not exists billing_account_binding (username varchar(255) primary key references client_account(username) on delete cascade, account_id varchar(64) not null unique)");
        db.execute("create table if not exists billing_purchase_reservation (username varchar(255) primary key references billing_account_binding(username) on delete cascade, provider varchar(10) not null, attempt_id varchar(36) not null unique, created_at timestamp not null)");
    }

    /** The username must come from authenticated server context, not a request body. */
    public String accountId(String authenticatedUsername) {
        return transaction.execute(status -> binding(lock(authenticatedUsername)));
    }

    public Reservation reserveNewPurchase(String authenticatedUsername, Provider provider, UUID attemptId) {
        if (provider == null || attemptId == null) throw new IllegalArgumentException("Missing purchase attempt");
        return transaction.execute(status -> {
            Account account = lock(authenticatedUsername);
            String accountId = binding(account);
            List<Reservation> existing = db.query(
                "select provider,attempt_id from billing_purchase_reservation where username=?",
                (rs,n)->new Reservation(accountId,Provider.valueOf(rs.getString(1)),UUID.fromString(rs.getString(2))),
                account.username());
            // Recheck the live account before returning even an idempotent retry.
            if (!"TIER_1".equals(account.tier()) || !account.stripeCheckout().isBlank() ||
                (!account.stripeSubscription().isBlank() &&
                  !List.of("canceled","incomplete_expired").contains(account.stripeStatus().toLowerCase(Locale.ROOT)))) {
                throw new IllegalStateException("An existing entitlement or provider checkout requires reconciliation.");
            }
            if (!existing.isEmpty()) {
                Reservation reserved = existing.getFirst();
                if (reserved.provider()==provider && reserved.attemptId().equals(attemptId)) return reserved;
                throw new IllegalStateException("A different purchase attempt requires provider reconciliation.");
            }
            db.update("insert into billing_purchase_reservation(username,provider,attempt_id,created_at) values(?,?,?,?)",
                account.username(),provider.name(),attemptId.toString(),Timestamp.from(Instant.now()));
            return new Reservation(accountId,provider,attemptId);
        });
    }

    private Account lock(String username) {
        if (username == null || username.isBlank()) throw new IllegalArgumentException("Missing authenticated account");
        List<Account> rows = db.query(
            "select username,enabled,subscription_tier,coalesce(stripe_subscription_id,''),coalesce(stripe_subscription_status,''),coalesce(stripe_checkout_session_id,'') from client_account where username=? for update",
            (rs,n)->new Account(rs.getString(1),rs.getBoolean(2),rs.getString(3),rs.getString(4),rs.getString(5),rs.getString(6)),
            username);
        if (rows.size()!=1 || !rows.getFirst().enabled()) throw new IllegalStateException("Enabled canonical customer account required");
        return rows.getFirst();
    }

    private String binding(Account account) {
        List<String> existing=db.query("select account_id from billing_account_binding where username=?",
            (rs,n)->rs.getString(1),account.username());
        if (!existing.isEmpty()) return existing.getFirst();
        byte[] secret=new byte[32]; RANDOM.nextBytes(secret);
        String id=HexFormat.of().formatHex(secret);
        db.update("insert into billing_account_binding(username,account_id) values(?,?)",account.username(),id);
        return id;
    }
}
