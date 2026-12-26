package com.example.remoteportal.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.*;
import java.util.*;

/**
 * Removes a company's field records and saved designs six months after it stops being an active Tier 4 account.
 * The clock starts the first time the daily check finds the account inactive and resets if it comes back.
 * Records of an active company are never removed here, whatever their age.
 */
@Service
public class CompanyRecordRetention {
  private static final Logger LOG=LoggerFactory.getLogger(CompanyRecordRetention.class);
  private final JdbcTemplate db;
  private final ClientAccountStore accounts;
  private final TransactionTemplate transaction;
  @Value("${app.enterprise.records.retention-months:6}") private int months=6;
  // FieldOperationsService creates the record tables, so it has to start first.
  public CompanyRecordRetention(JdbcTemplate db,ClientAccountStore accounts,PlatformTransactionManager transactions,FieldOperationsService tables){
    this.db=db;this.accounts=accounts;this.transaction=new TransactionTemplate(transactions);
    db.execute("create table if not exists ewb_company_lapse (owner_name varchar(255) primary key, lapsed_at varchar(40) not null)");
  }

  @Scheduled(cron="0 45 3 * * *",zone="UTC") public void daily(){run(Instant.now());}

  /** Returns how many companies had their records removed. */
  public int run(Instant now){
    if(months<1){LOG.error("Company record cleanup skipped: the retention period must be at least one month");return 0;}
    int removed=0;
    for(String owner:db.queryForList("select owner_name from ewb_field_task union select owner_name from ewb_design_revision union select owner_name from ewb_project_manager union select owner_name from ewb_project_access_event union select owner_name from ewb_company_lapse",String.class)){
      try{if(Boolean.TRUE.equals(transaction.execute(status->check(owner,now))))removed++;}
      catch(RuntimeException e){LOG.error("Company record cleanup left one company unchanged",e);}
    }
    if(removed>0)LOG.info("Company record cleanup removed the records of {} inactive companies",removed);
    return removed;
  }

  /** The day a company's records go, for its owner's notice. Empty while the company is active or before the daily check has noticed. */
  public Optional<LocalDate> deletionDate(String username){
    if(months<1||username==null)return Optional.empty();
    var since=db.queryForList("select lapsed_at from ewb_company_lapse where lower(owner_name)=lower(?)",String.class,username);
    if(since.isEmpty()||active(username))return Optional.empty();
    return Optional.of(Instant.parse(since.getFirst()).atZone(ZoneOffset.UTC).plusMonths(months).toLocalDate());
  }

  private boolean check(String owner,Instant now){
    if(active(owner)){db.update("delete from ewb_company_lapse where owner_name=?",owner);return false;}
    var since=db.queryForList("select lapsed_at from ewb_company_lapse where owner_name=?",String.class,owner);
    if(since.isEmpty()){db.update("insert into ewb_company_lapse(owner_name,lapsed_at) values(?,?)",owner,now.toString());return false;}
    if(Instant.parse(since.getFirst()).atZone(ZoneOffset.UTC).plusMonths(months).toInstant().isAfter(now))return false;
    for(String table:List.of("ewb_field_event","ewb_field_message","ewb_field_evidence","ewb_operational_event"))
      db.update("delete from "+table+" where task_id in (select id from ewb_field_task where owner_name=?)",owner);
    for(String table:List.of("ewb_field_task","ewb_design_revision","ewb_project_manager","ewb_project_access_event","ewb_company_lapse"))
      db.update("delete from "+table+" where owner_name=?",owner);
    return true;
  }

  /** Any lookup failure other than a missing account is passed on, so a database fault never counts as a closed company. */
  private boolean active(String owner){
    try{return Boolean.TRUE.equals(accounts.get(owner).get("enabled"))&&"TIER_4".equalsIgnoreCase(accounts.tier(owner));}
    catch(UsernameNotFoundException e){return false;}
  }
}
