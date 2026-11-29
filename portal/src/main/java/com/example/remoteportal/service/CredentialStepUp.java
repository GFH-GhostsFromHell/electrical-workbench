package com.example.remoteportal.service;

import jakarta.annotation.PostConstruct;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.DependsOn;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

/** Enterprise credential step-up using operator-provisioned authenticator secrets.
 * No self-enrollment or password-reset bypass; provision through a verified out-of-band channel.
 */
@Service
@DependsOn("clientAccountStore")
public class CredentialStepUp {
  private static final String SESSION="ewbCredentialStepUp";
  private static final long WINDOW=300, MAX_ATTEMPTS=5;
  private final JdbcTemplate db;
  private final TransactionTemplate tx;
  private final Map<String,byte[]> secrets;
  public CredentialStepUp(JdbcTemplate db,PlatformTransactionManager manager,
      @Value("${app.credentials.totp-secrets:}") String config){
    this.db=db;this.tx=new TransactionTemplate(manager);
    Map<String,byte[]> parsed=new HashMap<>();
    if(!config.isBlank())for(String entry:config.split(",")){
      String[] parts=entry.split(":",2);
      if(parts.length!=2||parts[0].isBlank())throw new IllegalStateException("Invalid credential MFA configuration.");
      byte[] key;
      try{key=Base64.getDecoder().decode(parts[1]);}catch(IllegalArgumentException e){throw new IllegalStateException("Invalid credential MFA key encoding.");}
      if(key.length<20||key.length>64||parsed.putIfAbsent(parts[0],key)!=null)throw new IllegalStateException("Invalid credential MFA key or duplicate account.");
    }
    secrets=Map.copyOf(parsed);
  }
  @PostConstruct void init(){
    db.execute("""
      create table if not exists credential_mfa_state (
        username varchar(255) primary key references client_account(username) on delete cascade,
        window_start bigint not null, attempts integer not null, last_counter bigint not null
      )
      """);
  }
  private static ResponseStatusException denied(String message){return new ResponseStatusException(HttpStatus.FORBIDDEN,message);}
  private static HttpServletRequest request(){
    if(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs)return attrs.getRequest();
    throw denied("Enterprise credential access requires a browser session.");
  }
  private record Grant(String username,String keyFingerprint,long expiresAt){}
  private String fingerprint(byte[] key){
    try{return Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(key));}
    catch(Exception e){throw new IllegalStateException("Authenticator unavailable.");}
  }
  public boolean enrolled(String user){return secrets.containsKey(user);}
  public boolean verified(String user){
    byte[] secret=secrets.get(user);if(secret==null)return false;
    HttpSession session=request().getSession(false);
    if(session==null)return false;
    Object grant=session.getAttribute(SESSION);
    return grant instanceof Grant g&&g.username().equals(user)&&g.keyFingerprint().equals(fingerprint(secret))&&g.expiresAt()>Instant.now().getEpochSecond();
  }
  public void require(String user){if(!verified(user))throw denied("Verify your Enterprise authenticator before accessing employee credentials.");}
  public void clear(){HttpSession session=request().getSession(false);if(session!=null)session.removeAttribute(SESSION);}
  public long verify(String user,String code){
    byte[] key=secrets.get(user);if(key==null)throw denied("Enterprise authenticator enrollment is required. Contact the platform administrator.");
    HttpServletRequest request=request();HttpSession session=request.getSession(false);
    if(session==null)throw denied("Sign in through the web portal before verifying.");
    session.removeAttribute(SESSION);
    long now=Instant.now().getEpochSecond();
    Boolean accepted=tx.execute(status->{
      // The account row serializes first-time initialization and all attempts across instances.
      db.queryForObject("select username from client_account where username=? for update",String.class,user);
      var rows=db.query("select window_start,attempts,last_counter from credential_mfa_state where username=?",(rs,i)->new long[]{rs.getLong(1),rs.getInt(2),rs.getLong(3)},user);
      long start=now,last=-1,attempts=0;
      if(!rows.isEmpty()){
        long[] state=rows.getFirst();start=state[0];attempts=state[1];last=state[2];
        if(now-start>=WINDOW){start=now;attempts=0;}
      }
      if(attempts>=MAX_ATTEMPTS)return false;
      attempts++;
      long matched=matchingCounter(key,code,now,last);
      if(matched>=0)last=matched;
      if(rows.isEmpty())db.update("insert into credential_mfa_state(username,window_start,attempts,last_counter) values(?,?,?,?)",user,start,attempts,last);
      else db.update("update credential_mfa_state set window_start=?,attempts=?,last_counter=? where username=?",start,attempts,last,user);
      return matched>=0;
    });
    if(!Boolean.TRUE.equals(accepted))throw denied("Invalid, expired, reused or rate-limited authenticator code.");
    // Rotate the browser session identifier at privilege elevation.
    request.changeSessionId();
    long expiry=now+WINDOW;
    session.setAttribute(SESSION,new Grant(user,fingerprint(key),expiry));
    return expiry;
  }
  static long matchingCounter(byte[] secret,String code,long seconds,long last){
    if(code==null||!code.matches("[0-9]{6}"))return -1;
    long counter=seconds/30,matched=-1;
    for(long c=counter-1;c<=counter+1;c++){
      if(c>=0&&c>last&&MessageDigest.isEqual(totp(secret,c).getBytes(StandardCharsets.US_ASCII),code.getBytes(StandardCharsets.US_ASCII)))matched=c;
    }
    return matched;
  }
  static String totp(byte[] secret,long counter){
    try{
      Mac mac=Mac.getInstance("HmacSHA1");mac.init(new SecretKeySpec(secret,"HmacSHA1"));
      byte[] hash=mac.doFinal(ByteBuffer.allocate(8).putLong(counter).array());int offset=hash[hash.length-1]&15;
      int number=((hash[offset]&127)<<24)|((hash[offset+1]&255)<<16)|((hash[offset+2]&255)<<8)|(hash[offset+3]&255);
      return String.format(Locale.ROOT,"%06d",number%1000000);
    }catch(Exception e){throw new IllegalStateException("Authenticator unavailable.");}
  }
}
