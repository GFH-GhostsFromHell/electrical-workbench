package com.example.remoteportal.web;

import jakarta.annotation.PostConstruct;
import com.example.remoteportal.service.CredentialVault;
import com.example.remoteportal.service.CredentialStepUp;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.context.annotation.DependsOn;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.security.Principal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;

@RestController
@DependsOn({"clientAccountStore","enterpriseAccountService"})
@RequestMapping("/api")
public class TradeCredentialResource {
  private static final int MAX_BYTES = 2 * 1024 * 1024, MAX_FILES = 10;
  private static final Set<String> CATEGORIES = Set.of("APPRENTICESHIP","TRADE_LICENCE","RED_SEAL","TECHNOLOGIST","SAFETY_TRAINING","EQUIPMENT_TRAINING","OTHER");
  private static final String META = "c.id,c.category,c.title,c.issuer,c.issued_on,c.expires_on,c.media_type,c.size_bytes,c.created_at";
  // The grant is tied to the membership's original added_at, not just a reusable employer name.
  private static final String LIVE_SHARE = """
    exists (select 1 from enterprise_member m
      join client_account employer on lower(employer.username)=lower(m.owner_username)
      where lower(m.member_username)=lower(c.username)
      and lower(m.owner_username)=lower(c.shared_owner)
      and m.added_at=c.shared_membership_at and employer.enabled=true
      and employer.subscription_tier='TIER_4')
    """;
  private final JdbcTemplate db;
  private final CredentialVault vault;
  private final CredentialStepUp stepUp;
  public TradeCredentialResource(JdbcTemplate db,CredentialVault vault,CredentialStepUp stepUp) {this.db=db;this.vault=vault;this.stepUp=stepUp;}
  @PostConstruct void init(){
    db.execute("""
      create table if not exists trade_credential (
        id varchar(36) primary key, username varchar(255) not null references client_account(username) on delete cascade,
        category varchar(40) not null, title varchar(150) not null, issuer varchar(150) not null,
        issued_on date, expires_on date, media_type varchar(40) not null, size_bytes integer not null,
        key_id varchar(32) not null, ciphertext text not null, created_at timestamp not null,
        shared_owner varchar(255), shared_membership_at timestamp
      )
      """);
    db.execute("alter table trade_credential add column if not exists notice_version varchar(40)");
    db.execute("create index if not exists trade_credential_owner_idx on trade_credential(username)");
    db.execute("""
      create table if not exists trade_credential_audit (
        event_id varchar(36) primary key, subject_username varchar(255) not null references client_account(username) on delete cascade,
        actor_username varchar(255) not null, credential_id varchar(36), action varchar(40) not null, occurred_at timestamp not null
      )
      """);
    db.execute("create index if not exists trade_credential_audit_subject_idx on trade_credential_audit(subject_username,occurred_at)");
    db.execute("create table if not exists trade_credential_quota (id integer primary key)");
    // Portable singleton initialization; tolerate another process winning initialization.
    try{db.update("insert into trade_credential_quota(id) values(1)");}
    catch(org.springframework.dao.DuplicateKeyException ignored){}
  }
  private void audit(String subject,String actor,String id,String action){
    db.update("insert into trade_credential_audit(event_id,subject_username,actor_username,credential_id,action,occurred_at) values(?,?,?,?,?,?)",
        UUID.randomUUID().toString(),subject,actor,id,action,Timestamp.from(Instant.now()));
  }
  @Scheduled(cron="0 15 3 * * *",zone="UTC")
  public void purgeAudit(){
    db.update("delete from trade_credential_audit where occurred_at<?",Timestamp.from(Instant.now().minusSeconds(180L*86400)));
  }
  @GetMapping("/profile/credentials/audit")
  public ResponseEntity<?> auditHistory(Principal principal){
    String user=activeAccount(principal);
    return privateResponse(db.query("select actor_username,credential_id,action,occurred_at from trade_credential_audit where subject_username=? order by occurred_at desc limit 100",(rs,i)->{
      Map<String,Object> m=new LinkedHashMap<>();m.put("actor",rs.getString(1));m.put("credentialId",rs.getString(2));m.put("action",rs.getString(3));m.put("occurredAt",rs.getTimestamp(4).toInstant().toString());return m;
    },user));
  }
  private void requireDatabaseTls(){
    if(vault.requiresDatabaseTls()){
      Boolean tls=db.queryForObject("select ssl from pg_stat_ssl where pid=pg_backend_pid()",Boolean.class);
      if(!Boolean.TRUE.equals(tls))throw error(HttpStatus.SERVICE_UNAVAILABLE,"Credential database TLS not verified.");
    }
  }
  private static ResponseStatusException error(HttpStatus s,String message){return new ResponseStatusException(s,message);}
  private String activeAccount(Principal p){
    if(p==null)throw error(HttpStatus.UNAUTHORIZED,"Sign in first.");
    var users=db.query("select username from client_account where lower(username)=lower(?) and enabled=true",(rs,i)->rs.getString(1),p.getName());
    if(users.size()!=1)throw error(HttpStatus.FORBIDDEN,"An active individual account is required.");
    return users.getFirst();
  }
  private static String required(String value,String label){
    String v=Objects.toString(value,"").trim();
    if(v.isEmpty()||v.length()>150||v.chars().anyMatch(Character::isISOControl))throw error(HttpStatus.BAD_REQUEST,label+" is required (maximum 150 characters).");
    return v;
  }
  private static LocalDate date(String value){
    if(value==null||value.isBlank())return null;
    try{return LocalDate.parse(value);}catch(DateTimeParseException ex){throw error(HttpStatus.BAD_REQUEST,"Use a valid date.");}
  }
  private static String fileType(byte[] b){
    if(b.length>=5&&b[0]=='%'&&b[1]=='P'&&b[2]=='D'&&b[3]=='F'&&b[4]=='-')return "application/pdf";
    if(b.length>=3&&(b[0]&255)==255&&(b[1]&255)==216&&(b[2]&255)==255)return "image/jpeg";
    if(b.length>=8&&Arrays.equals(Arrays.copyOf(b,8),new byte[]{(byte)137,80,78,71,13,10,26,10}))return "image/png";
    throw error(HttpStatus.BAD_REQUEST,"Only PDF, JPEG or PNG documents are accepted.");
  }
  private Map<String,Object> metadata(ResultSet rs,boolean shared)throws SQLException{
    Map<String,Object> m=new LinkedHashMap<>();
    m.put("id",rs.getString("id"));m.put("category",rs.getString("category"));m.put("title",rs.getString("title"));m.put("issuer",rs.getString("issuer"));
    m.put("issuedOn",rs.getString("issued_on"));m.put("expiresOn",rs.getString("expires_on"));m.put("mediaType",rs.getString("media_type"));m.put("sizeBytes",rs.getInt("size_bytes"));m.put("uploadedAt",rs.getTimestamp("created_at").toInstant().toString());m.put("shared",shared);
    m.put("verification","SELF_REPORTED");return m;
  }
  private record Membership(String owner,Timestamp addedAt,String business){}
  private Membership currentMembership(String username){
    var rows=db.query("""
      select m.owner_username,m.added_at,e.business_name from enterprise_member m
      join enterprise_account e on lower(e.owner_username)=lower(m.owner_username)
      join client_account a on lower(a.username)=lower(m.owner_username)
      where lower(m.member_username)=lower(?) and a.enabled=true and a.subscription_tier='TIER_4'
      """,(rs,i)->new Membership(rs.getString(1),rs.getTimestamp(2),rs.getString(3)),username);
    return rows.size()==1?rows.getFirst():null;
  }
  private static <T> ResponseEntity<T> privateResponse(T data){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(data);}
  @GetMapping("/profile/credentials")
  public ResponseEntity<?> list(Principal principal){
    String user=activeAccount(principal);
    var items=db.query("select "+META+", ("+LIVE_SHARE+") as is_shared from trade_credential c where c.username=? order by c.created_at desc",(rs,i)->metadata(rs,rs.getBoolean("is_shared")),user);
    Membership member=currentMembership(user);
    Map<String,Object> result=new LinkedHashMap<>();result.put("items",items);result.put("organization",member==null?null:member.business());result.put("organizationId",member==null?null:member.owner());result.put("membershipAddedAt",member==null?null:member.addedAt().toInstant().toString());result.put("enabled",vault.available());result.put("enterpriseEnabled",vault.enterpriseAvailable());result.put("maxFiles",MAX_FILES);result.put("maxBytes",MAX_BYTES);
    return privateResponse(result);
  }
  // A non-simple same-origin header is required on all state changes. Existing API CSRF policy
  // is unchanged; cross-origin browser forms cannot set this header.
  @PostMapping(value="/profile/credentials",consumes=MediaType.MULTIPART_FORM_DATA_VALUE,headers={"X-EWB-Credential-Action=1","X-EWB-Credential-Notice=2026-11-v1"})
  @Transactional
  public ResponseEntity<?> upload(Principal principal,@RequestParam String category,@RequestParam String title,@RequestParam String issuer,
      @RequestParam(required=false) String issuedOn,@RequestParam(required=false) String expiresOn,@RequestParam("file") MultipartFile file)throws IOException{
    String user=activeAccount(principal);
    vault.requireAvailable();requireDatabaseTls();
    if(!CATEGORIES.contains(category))throw error(HttpStatus.BAD_REQUEST,"Select a credential category.");
    String cleanTitle=required(title,"Title"),cleanIssuer=required(issuer,"Issuer");
    LocalDate issued=date(issuedOn),expires=date(expiresOn);
    if(issued!=null&&expires!=null&&expires.isBefore(issued))throw error(HttpStatus.BAD_REQUEST,"Expiry cannot precede the issue date.");
    if(file.isEmpty()||file.getSize()>MAX_BYTES)throw error(HttpStatus.BAD_REQUEST,"Maximum file size is 2 MB.");
    byte[] bytes=file.getBytes();String type=fileType(bytes);
    vault.scan(bytes);
    // Hold the shared quota lock through the insert to cap the total database document footprint.
    db.queryForObject("select id from trade_credential_quota where id=1 for update",Integer.class);
    Long used=db.queryForObject("select coalesce(sum(size_bytes),0) from trade_credential",Long.class);
    if(used==null||used+bytes.length>64L*1024*1024)throw error(HttpStatus.CONFLICT,"Credential vault capacity reached.");
    // Serialize uploads for the same account to enforce the quota.
    db.queryForObject("select username from client_account where username=? for update",String.class,user);
    Integer count=db.queryForObject("select count(*) from trade_credential where username=?",Integer.class,user);
    if(count==null||count>=MAX_FILES)throw error(HttpStatus.CONFLICT,"Credential storage limit reached (10 files).");
    String id=UUID.randomUUID().toString();
    var encrypted=vault.encrypt(id,user,type,bytes);
    db.update("insert into trade_credential(id,username,category,title,issuer,issued_on,expires_on,media_type,size_bytes,key_id,ciphertext,created_at,notice_version) values(?,?,?,?,?,?,?,?,?,?,?,?,?)",
      id,user,category,cleanTitle,cleanIssuer,issued,expires,type,bytes.length,encrypted.keyId(),encrypted.ciphertext(),Timestamp.from(Instant.now()),"2026-11-v1");
    audit(user,user,id,"UPLOAD");
    return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(Map.of("id",id));
  }
  public record Share(boolean shared,String organizationId,String membershipAddedAt){}
  @PutMapping(value="/profile/credentials/{id}/sharing",headers="X-EWB-Credential-Action=1")
  @Transactional
  public ResponseEntity<?> sharing(Principal principal,@PathVariable String id,@RequestBody Share request){
    String user=activeAccount(principal);
    if(request.shared()){vault.requireEnterprise();requireDatabaseTls();}
    Membership member=request.shared()?currentMembership(user):null;
    if(request.shared()&&(member==null||!member.owner().equals(request.organizationId())||!member.addedAt().toInstant().toString().equals(request.membershipAddedAt())))throw error(HttpStatus.CONFLICT,"Enterprise membership changed. Reload and confirm the intended organization.");
    int n=db.update("update trade_credential set shared_owner=?,shared_membership_at=? where username=? and id=?",
      member==null?null:member.owner(),member==null?null:member.addedAt(),user,id);
    if(n!=1)throw error(HttpStatus.NOT_FOUND,"Credential not found.");
    audit(user,user,id,request.shared()?"SHARE":"REVOKE");
    return privateResponse(Map.of("shared",request.shared()));
  }
  @DeleteMapping(value="/profile/credentials/{id}",headers="X-EWB-Credential-Action=1")
  @Transactional
  public ResponseEntity<Void> delete(Principal principal,@PathVariable String id){
    String user=activeAccount(principal);
    if(db.update("delete from trade_credential where username=? and id=?",user,id)!=1)throw error(HttpStatus.NOT_FOUND,"Credential not found.");
    audit(user,user,id,"DELETE");
    return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
  }
  @GetMapping("/profile/credentials/{id}/download")
  public ResponseEntity<byte[]> download(Principal principal,@PathVariable String id){
    String user=activeAccount(principal);vault.requireAvailable();requireDatabaseTls();
    return downloadWhere(user,"DOWNLOAD_SELF","c.username=? and c.id=? and exists (select 1 from client_account a where a.username=c.username and a.enabled=true)",user,id);
  }
  private String enterpriseAccount(Principal p){
    String owner=activeAccount(p);vault.requireEnterprise();requireDatabaseTls();
    Integer count=db.queryForObject("select count(*) from client_account where username=? and subscription_tier='TIER_4' and enabled=true",Integer.class,owner);
    if(count==null||count!=1)throw error(HttpStatus.FORBIDDEN,"Enterprise owner access required.");
    return owner;
  }
  private String enterpriseOwner(Principal principal){
    String owner=enterpriseAccount(principal);stepUp.require(owner);return owner;
  }
  @GetMapping("/enterprise/credentials/security")
  public ResponseEntity<?> enterpriseSecurity(Principal principal){
    String owner=enterpriseAccount(principal);
    return privateResponse(Map.of("enrolled",stepUp.enrolled(owner),"verified",stepUp.verified(owner)));
  }
  public record AuthenticatorCode(String code){}
  @PostMapping(value="/enterprise/credentials/verify",headers="X-EWB-Credential-Action=1")
  public ResponseEntity<?> verifyAuthenticator(Principal principal,@RequestBody AuthenticatorCode code){
    return privateResponse(Map.of("expiresAt",stepUp.verify(enterpriseAccount(principal),code.code())));
  }
  @PostMapping(value="/enterprise/credentials/lock",headers="X-EWB-Credential-Action=1")
  public ResponseEntity<?> lockCredentials(Principal principal){
    enterpriseAccount(principal);stepUp.clear();return privateResponse(Map.of("locked",true));
  }
  private static final String TEAM_WHERE=" lower(c.username)=lower(?) and lower(c.shared_owner)=lower(?) and "+LIVE_SHARE+" and exists (select 1 from client_account worker where worker.username=c.username and worker.enabled=true)";
  @GetMapping("/enterprise/members/{username}/credentials")
  public ResponseEntity<?> teamList(Principal principal,@PathVariable String username){
    String owner=enterpriseOwner(principal);
    Integer count=db.queryForObject("select count(*) from enterprise_member where lower(member_username)=lower(?) and lower(owner_username)=lower(?)",Integer.class,username,owner);
    if(count==null||count!=1)throw error(HttpStatus.NOT_FOUND,"Member not found.");
    var rows=db.query("select "+META+" from trade_credential c where "+TEAM_WHERE+" order by c.created_at desc",(rs,i)->metadata(rs,true),username,owner);
    if(!rows.isEmpty()){
      String subject=db.queryForObject("select username from client_account where lower(username)=lower(?)",String.class,username);
      audit(subject,owner,null,"VIEW_TEAM_LIST");
    }
    return privateResponse(rows);
  }
  @GetMapping("/enterprise/members/{username}/credentials/{id}/download")
  public ResponseEntity<byte[]> teamDownload(Principal principal,@PathVariable String username,@PathVariable String id){
    String owner=enterpriseOwner(principal);
    return downloadWhere(owner,"DOWNLOAD_TEAM",TEAM_WHERE+" and c.id=?",username,owner,id);
  }
  private record Stored(String id,String user,String mediaType,String keyId,String ciphertext){}
  private ResponseEntity<byte[]> downloadWhere(String actor,String action,String where,Object... args){
    var rows=db.query("select c.id,c.username,c.media_type,c.key_id,c.ciphertext from trade_credential c where "+where,(rs,i)->new Stored(rs.getString(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5)),args);
    if(rows.size()!=1)throw error(HttpStatus.NOT_FOUND,"Credential not found.");
    var item=rows.getFirst();
    byte[] bytes=vault.decrypt(item.keyId(),item.ciphertext(),item.id(),item.user(),item.mediaType());
    // Screen again before release, so a scanner outage or newly recognized malware blocks a download.
    vault.scan(bytes);
    // Recheck membership and revocation after the potentially slow scan.
    Integer stillAuthorized=db.queryForObject("select count(*) from trade_credential c where "+where,Integer.class,args);
    if(stillAuthorized==null||stillAuthorized!=1)throw error(HttpStatus.NOT_FOUND,"Credential not found.");
    audit(item.user(),actor,item.id(),action);
    String suffix=item.mediaType().equals("application/pdf")?".pdf":item.mediaType().equals("image/jpeg")?".jpg":".png";
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_OCTET_STREAM)
      .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"trade-credential"+suffix+"\"")
      .header("X-Content-Type-Options","nosniff").header("Content-Security-Policy","default-src 'none'; sandbox")
      .body(bytes);
  }
}
