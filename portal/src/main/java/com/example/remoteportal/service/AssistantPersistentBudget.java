package com.example.remoteportal.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import javax.sql.DataSource;
import java.time.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Objects;

/**
 * Unwired reservation ledger, for a future approved live provider.
 * Amounts are integer USD microdollars of conservative reserved cost, not measured spend.
 * All instances must use the same DB, limits, UTC clock and verified price envelope.
 * A reservation is committed before the provider call, never refunded on failure.
 * Initialization is an explicit deployment/migration step, not request-path DDL.
 */
public final class AssistantPersistentBudget {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final long monthlyMicros,attemptMicros;
    private final int dailyGlobal,dailyUser;

    public AssistantPersistentBudget(DataSource source,Clock clock,long monthlyMicros,long attemptMicros,int dailyGlobal,int dailyUser){
        Objects.requireNonNull(source);this.clock=Objects.requireNonNull(clock);
        if(monthlyMicros<0||attemptMicros<=0||dailyGlobal<0||dailyGlobal>10000||dailyUser<0||dailyUser>dailyGlobal)
            throw new IllegalArgumentException("Invalid assistant budget.");
        this.monthlyMicros=monthlyMicros;this.attemptMicros=attemptMicros;this.dailyGlobal=dailyGlobal;this.dailyUser=dailyUser;
        db=new JdbcTemplate(source);tx=new TransactionTemplate(new DataSourceTransactionManager(source));
        tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        tx.setTimeout(5);
    }
    /** Run once by a serialized migration before enabling any worker. No deletes or resets. */
    public void initializeSchema(){
        db.execute("create table if not exists ewb_ai_budget_lock (lock_id integer primary key, last_day varchar(10) not null)");
        db.execute("create table if not exists ewb_ai_budget_day (day_key varchar(10) not null, account_key varchar(64) not null, attempts integer not null, reserved_micros bigint not null, primary key(day_key,account_key))");
        db.update("insert into ewb_ai_budget_lock(lock_id,last_day) select 1,'0000-00-00' where not exists (select 1 from ewb_ai_budget_lock where lock_id=1)");
    }
    public boolean reserve(String account){
        if(account==null||account.isBlank()||account.length()>255||dailyGlobal==0||dailyUser==0||monthlyMicros<attemptMicros)return false;
        try{
            String accountKey=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(account.getBytes(StandardCharsets.UTF_8)));
            return Boolean.TRUE.equals(tx.execute(status->{
                String day=LocalDate.now(clock.withZone(ZoneOffset.UTC)).toString();
                String last=db.queryForObject("select last_day from ewb_ai_budget_lock where lock_id=1 for update",String.class);
                if(last==null||day.compareTo(last)<0)return false;
                long month=Objects.requireNonNull(db.queryForObject("select coalesce(sum(reserved_micros),0) from ewb_ai_budget_day where account_key='GLOBAL' and day_key like ?",Long.class,day.substring(0,7)+"%"));
                int global=count(day,"GLOBAL"),user=count(day,accountKey);
                if(global>=dailyGlobal||user>=dailyUser||month>monthlyMicros-attemptMicros)return false;
                increment(day,"GLOBAL",attemptMicros);increment(day,accountKey,0);
                db.update("update ewb_ai_budget_lock set last_day=? where lock_id=1",day);
                return true;
            }));
        }catch(Exception unavailable){return false;} // Fail closed, never call provider on DB failure.
    }
    private int count(String day,String key){
        return Objects.requireNonNull(db.queryForObject("select coalesce(sum(attempts),0) from ewb_ai_budget_day where day_key=? and account_key=?",Integer.class,day,key));
    }
    private void increment(String day,String key,long amount){
        int updated=db.update("update ewb_ai_budget_day set attempts=attempts+1,reserved_micros=reserved_micros+? where day_key=? and account_key=?",amount,day,key);
        if(updated==0)db.update("insert into ewb_ai_budget_day(day_key,account_key,attempts,reserved_micros) values(?,?,1,?)",day,key,amount);
    }
}
