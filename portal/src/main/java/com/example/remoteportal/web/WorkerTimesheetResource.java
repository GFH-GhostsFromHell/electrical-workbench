package com.example.remoteportal.web;

import com.example.remoteportal.service.CredentialVault;
import com.example.remoteportal.service.CredentialStepUp;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import jakarta.annotation.PostConstruct;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import javax.imageio.ImageIO;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;

@org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name="ewb.worker-timesheets.cloud.enabled",havingValue="true")
@RestController
@RequestMapping("/api")
public class WorkerTimesheetResource {
  private static final int MAX_PHOTO=2*1024*1024, MAX_SUMMARY=24000;
  private static final String ACTION="X-EWB-Timesheet-Action=1";
  private final JdbcTemplate db; private final ObjectMapper json; private final CredentialVault vault; private final CredentialStepUp stepUp;
  private final Semaphore ocrSlots=new Semaphore(1);
  public WorkerTimesheetResource(JdbcTemplate db,ObjectMapper json,CredentialVault vault,CredentialStepUp stepUp){this.db=db;this.json=json;this.vault=vault;this.stepUp=stepUp;}
  @PostConstruct void init(){
    db.execute("""
      create table if not exists worker_timesheet(
        id varchar(36) primary key, username varchar(255) not null references client_account(username) on delete cascade,
        created_at timestamp not null, summary_key varchar(32) not null, summary_cipher text not null,
        photo_key varchar(32), photo_cipher text, photo_type varchar(40), photo_bytes integer not null,
        photo_hash varchar(64), shared_owner varchar(255), shared_membership_at timestamp
      )
      """);
    db.execute("create index if not exists worker_timesheet_owner_idx on worker_timesheet(username,created_at)");
    db.execute("create table if not exists worker_timesheet_audit(id varchar(36) primary key, timesheet_id varchar(36) not null, subject_username varchar(255) not null, actor_username varchar(255) not null, action varchar(20) not null, occurred_at timestamp not null)");
    db.execute("create table if not exists worker_timesheet_quota(id integer primary key)");
    try{db.update("insert into worker_timesheet_quota(id) values(1)");}catch(org.springframework.dao.DuplicateKeyException ignored){}
  }
  private static ResponseStatusException err(HttpStatus s,String msg){return new ResponseStatusException(s,msg);}
  private String account(Principal p){
    if(p==null)throw err(HttpStatus.UNAUTHORIZED,"Sign in first");
    var users=db.query("select username from client_account where lower(username)=lower(?) and enabled=true",(r,i)->r.getString(1),p.getName());
    if(users.size()!=1)throw err(HttpStatus.FORBIDDEN,"Active individual account required");
    return users.getFirst();
  }
  private void secure(boolean enterprise){
    if(enterprise)vault.requireEnterprise();else vault.requireAvailable();
    if(vault.requiresDatabaseTls()&&!Boolean.TRUE.equals(db.queryForObject("select ssl from pg_stat_ssl where pid=pg_backend_pid()",Boolean.class)))throw err(HttpStatus.SERVICE_UNAVAILABLE,"Secure database connection unavailable");
  }
  private record Member(String owner,Timestamp added,String business){}
  private Member membership(String worker){
    var rows=db.query("""
      select m.owner_username,m.added_at,e.business_name from enterprise_member m
      join enterprise_account e on lower(e.owner_username)=lower(m.owner_username)
      join client_account a on lower(a.username)=lower(m.owner_username)
      where lower(m.member_username)=lower(?) and a.enabled=true and a.subscription_tier='TIER_4'
      """,(r,i)->new Member(r.getString(1),r.getTimestamp(2),r.getString(3)),worker);
    return rows.size()==1?rows.getFirst():null;
  }
  private void audit(String id,String worker,String actor,String action){db.update("insert into worker_timesheet_audit values(?,?,?,?,?,?)",UUID.randomUUID().toString(),id,worker,actor,action,Timestamp.from(Instant.now()));}
  private static <T> ResponseEntity<T> response(T value){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);}
  private static String label(JsonNode n,String key,int max,boolean required){
    JsonNode v=n.path(key);if(!v.isTextual()||v.asText().length()>max||v.asText().chars().anyMatch(Character::isISOControl)||required&&v.asText().isBlank())throw err(HttpStatus.BAD_REQUEST,"Invalid "+key);
    return v.asText();
  }
  private static int integer(JsonNode n,String key,int min,int max){var v=n.path(key);if(!v.isIntegralNumber()||!v.canConvertToInt()||v.asInt()<min||v.asInt()>max)throw err(HttpStatus.BAD_REQUEST,"Invalid "+key);return v.asInt();}
  private static LocalDate date(String text){try{return LocalDate.parse(text);}catch(Exception e){throw err(HttpStatus.BAD_REQUEST,"Invalid date");}}
  // Strict typed schema; discard unexpected fields, never publish worker notes, pay or OCR.
  private ObjectNode validate(String raw)throws IOException{
    if(raw==null||raw.length()>MAX_SUMMARY)throw err(HttpStatus.BAD_REQUEST,"Summary too large");
    JsonNode n=json.readTree(raw);if(n==null||!n.isObject())throw err(HttpStatus.BAD_REQUEST,"Invalid summary");
    ObjectNode s=json.createObjectNode();s.put("employer",label(n,"employer",150,true));s.put("project",label(n,"project",150,false));s.put("week",label(n,"week",10,true));LocalDate week=date(s.get("week").asText());
    s.put("weeklyThresholdMinutes",integer(n,"weeklyThresholdMinutes",0,10080));s.put("dailyThresholdMinutes",integer(n,"dailyThresholdMinutes",0,1440));s.put("rateCents",integer(n,"rateCents",0,100000));s.put("multiplierHundredths",integer(n,"multiplierHundredths",100,500));s.put("paidRegularMinutes",integer(n,"paidRegularMinutes",-1,10080));s.put("paidOvertimeMinutes",integer(n,"paidOvertimeMinutes",-1,10080));s.put("paidBaseCents",integer(n,"paidBaseCents",-1,100000000));s.put("notes",label(n,"notes",2000,false));s.put("corrects",label(n,"corrects",36,false));
    if(!n.path("reviewed").isBoolean()||!n.path("reviewed").asBoolean())throw err(HttpStatus.BAD_REQUEST,"Review the timesheet first");s.put("reviewed",true);
    JsonNode days=n.path("days");if(!days.isArray()||days.size()!=7)throw err(HttpStatus.BAD_REQUEST,"Exactly seven days are required");
    ArrayNode out=s.putArray("days");for(int i=0;i<7;i++){JsonNode d=days.get(i);String day=label(d,"date",10,true);if(!date(day).equals(week.plusDays(i)))throw err(HttpStatus.BAD_REQUEST,"Dates must match the selected week");int work=integer(d,"workedMinutes",0,1440),training=integer(d,"apprenticeMinutes",0,work);ObjectNode row=out.addObject();row.put("date",day);row.put("workedMinutes",work);row.put("apprenticeMinutes",training);}
    return s;
  }
  // Private source links identify owned raw records; reviewed hours may differ after corrections.
  private void attachClockSource(String user,ObjectNode data,JsonNode source)throws IOException{
    if(source.isMissingNode()||source.isNull())return;
    if(!source.isObject()||!source.path("week").asText().equals(data.path("week").asText())||!source.path("employer").asText().equals(data.path("employer").asText()))throw err(HttpStatus.BAD_REQUEST,"Clock source does not match the reviewed week/employer");
    String z=label(source,"zone",80,true);ZoneId zone;
    try{if(!ZoneId.getAvailableZoneIds().contains(z))throw new IllegalArgumentException();zone=ZoneId.of(z);}catch(Exception e){throw err(HttpStatus.BAD_REQUEST,"Invalid clock source time zone");}
    LocalDate week=date(data.path("week").asText());Instant lo=week.atStartOfDay(zone).toInstant(),hi=week.plusDays(7).atStartOfDay(zone).toInstant();
    JsonNode ids=source.path("shiftIds");if(!ids.isArray()||ids.isEmpty()||ids.size()>1000)throw err(HttpStatus.BAD_REQUEST,"Invalid clock source shift list");
    ObjectNode safe=json.createObjectNode();safe.put("week",week.toString());safe.put("zone",z);safe.put("employer",data.path("employer").asText());ArrayNode links=safe.putArray("shiftIds");Set<String> seen=new HashSet<>();
    for(JsonNode id:ids){
      String key=id.asText();try{if(!id.isTextual()||!UUID.fromString(key).toString().equals(key)||!seen.add(key))throw new IllegalArgumentException();}catch(Exception e){throw err(HttpStatus.BAD_REQUEST,"Invalid clock source ID");}
      var rows=db.query("select meta_key,meta_cipher from worker_clock_shift where id=? and username=? and ended_at>? and started_at<?",(r,i)->new String[]{r.getString(1),r.getString(2)},key,user,Timestamp.from(lo),Timestamp.from(hi));
      if(rows.size()!=1)throw err(HttpStatus.BAD_REQUEST,"Clock source is not an owned completed shift in this week");
      String[] row=rows.getFirst();JsonNode meta=json.readTree(vault.decrypt(row[0],row[1],key,user,"worker-clock-meta"));
      if(!meta.path("employer").asText().equalsIgnoreCase(data.path("employer").asText()))throw err(HttpStatus.BAD_REQUEST,"Clock source employer does not match");
      links.add(key);
    }
    safe.put("reviewedTotalsMayDiffer",true);data.set("clockSource",safe);
  }
  private record Photo(byte[] bytes,String type,String hash){}
  private Photo photo(MultipartFile file)throws Exception{
    if(file==null||file.isEmpty())return null;
    if(file.getSize()>MAX_PHOTO)throw err(HttpStatus.PAYLOAD_TOO_LARGE,"Photo limit is 2 MB");
    byte[] b=file.getBytes();String type;
    if(b.length>=3&&(b[0]&255)==255&&(b[1]&255)==216&&(b[2]&255)==255)type="image/jpeg";
    else if(b.length>=8&&Arrays.equals(Arrays.copyOf(b,8),new byte[]{(byte)137,80,78,71,13,10,26,10}))type="image/png";
    else throw err(HttpStatus.BAD_REQUEST,"Only JPEG and PNG photographs are supported");
    vault.scan(b);
    try(var stream=ImageIO.createImageInputStream(new ByteArrayInputStream(b))){
      if(stream==null)throw err(HttpStatus.BAD_REQUEST,"Invalid image");var readers=ImageIO.getImageReaders(stream);if(!readers.hasNext())throw err(HttpStatus.BAD_REQUEST,"Invalid image");
      var reader=readers.next();try{reader.setInput(stream,true,true);long pixels=(long)reader.getWidth(0)*reader.getHeight(0);if(pixels<1||pixels>20000000L)throw err(HttpStatus.BAD_REQUEST,"Image must be at most 20 megapixels");}finally{reader.dispose();}
    }
    return new Photo(b,type,HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b)));
  }
  @GetMapping("/profile/timesheets/status") public ResponseEntity<?> status(Principal p){
    String user=account(p);Member m=membership(user);var data=new LinkedHashMap<String,Object>();data.put("storageAvailable",vault.available());data.put("enterpriseAvailable",vault.enterpriseAvailable());data.put("organization",m==null?null:m.business());data.put("organizationId",m==null?null:m.owner());data.put("membershipAddedAt",m==null?null:m.added().toInstant().toString());return response(data);
  }
  @PostMapping(value="/profile/timesheets/ocr",consumes=MediaType.MULTIPART_FORM_DATA_VALUE,headers=ACTION)
  public ResponseEntity<?> ocr(Principal p,@RequestParam("file") MultipartFile file)throws Exception{
    account(p);secure(false);if(!ocrSlots.tryAcquire())throw err(HttpStatus.TOO_MANY_REQUESTS,"OCR is busy; try again");
    Path dir=null;Process process=null;
    try{Photo image=photo(file);if(image==null)throw err(HttpStatus.BAD_REQUEST,"Choose a photo");dir=Files.createTempDirectory("ewb-timesheet-");Path input=dir.resolve("input"),out=dir.resolve("result");Files.write(input,image.bytes());
      process=new ProcessBuilder("tesseract",input.toString(),out.toString(),"-l","eng","--psm","6").redirectError(ProcessBuilder.Redirect.DISCARD).redirectOutput(ProcessBuilder.Redirect.DISCARD).start();
      if(!process.waitFor(25,TimeUnit.SECONDS)){process.destroyForcibly();throw err(HttpStatus.SERVICE_UNAVAILABLE,"OCR timed out");}
      Path result=dir.resolve("result.txt");if(process.exitValue()!=0||!Files.isRegularFile(result)||Files.size(result)>64000)throw err(HttpStatus.UNPROCESSABLE_ENTITY,"OCR could not read this image");
      return response(Map.of("text",Files.readString(result),"sha256",image.hash(),"reviewRequired",true));
    }catch(IOException ex){throw err(HttpStatus.SERVICE_UNAVAILABLE,"OCR unavailable; enter hours manually");}
    finally{try{if(process!=null&&process.isAlive())process.destroyForcibly();if(dir!=null){try(var paths=Files.list(dir)){for(Path path:paths.toList())Files.deleteIfExists(path);}finally{Files.deleteIfExists(dir);}}}finally{ocrSlots.release();}}
  }
  private record Stored(String id,String username,Timestamp created,String key,String cipher,String type,String photoKey,String photoCipher,String hash,int bytes,String shared,Timestamp membership){}
  private static final String COLS="id,username,created_at,summary_key,summary_cipher,photo_type,photo_key,photo_cipher,photo_hash,photo_bytes,shared_owner,shared_membership_at";
  private Stored row(java.sql.ResultSet r,int i)throws java.sql.SQLException{return new Stored(r.getString(1),r.getString(2),r.getTimestamp(3),r.getString(4),r.getString(5),r.getString(6),r.getString(7),r.getString(8),r.getString(9),r.getInt(10),r.getString(11),r.getTimestamp(12));}
  private JsonNode summary(Stored s)throws IOException{return json.readTree(vault.decrypt(s.key(),s.cipher(),s.id(),s.username(),"timesheet-summary"));}
  private boolean live(Stored s,Member m){return m!=null&&s.shared()!=null&&s.shared().equals(m.owner())&&m.added().equals(s.membership());}
  private Map<String,Object> view(Stored s,boolean shared,boolean employer)throws IOException{
    JsonNode privateData=summary(s);ObjectNode data=json.createObjectNode();
    if(employer){for(String k:List.of("employer","project","week","days","reviewed","corrects"))data.set(k,privateData.path(k));}
    else data=(ObjectNode)privateData;
    Map<String,Object> v=new LinkedHashMap<>();v.put("id",s.id());v.put("createdAt",s.created().toInstant().toString());v.put("summary",data);v.put("shared",shared);
    if(!employer){v.put("hasPhoto",s.bytes()>0);v.put("photoSha256",s.hash());}
    return v;
  }
  @GetMapping("/profile/timesheets") public ResponseEntity<?> list(Principal p)throws Exception{
    String user=account(p);secure(false);Member m=membership(user);var list=new ArrayList<Map<String,Object>>();
    for(Stored s:db.query("select "+COLS+" from worker_timesheet where username=? order by created_at desc limit 200",this::row,user))list.add(view(s,live(s,m),false));return response(list);
  }
  @PostMapping(value="/profile/timesheets",consumes=MediaType.MULTIPART_FORM_DATA_VALUE,headers=ACTION) @Transactional
  public ResponseEntity<?> save(Principal p,@RequestParam("summary") String raw,@RequestParam(value="file",required=false) MultipartFile file)throws Exception{
    String user=account(p);secure(false);ObjectNode data=validate(raw);attachClockSource(user,data,json.readTree(raw).path("clockSource"));Photo image=photo(file);
    String corrects=data.path("corrects").asText();if(!corrects.isEmpty()&&!Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from worker_timesheet where username=? and id=?)",Boolean.class,user,corrects)))throw err(HttpStatus.BAD_REQUEST,"Correction must refer to your own record");
    db.queryForObject("select id from worker_timesheet_quota where id=1 for update",Integer.class);
    Long total=db.queryForObject("select coalesce(sum(photo_bytes),0) from worker_timesheet",Long.class);Long own=db.queryForObject("select coalesce(sum(photo_bytes),0) from worker_timesheet where username=?",Long.class,user);
    Integer count=db.queryForObject("select count(*) from worker_timesheet where username=?",Integer.class,user);int bytes=image==null?0:image.bytes().length;
    if(count==null||count>=200||total==null||total+bytes>256L*1024*1024||own==null||own+bytes>64L*1024*1024)throw err(HttpStatus.CONFLICT,"Timesheet storage quota reached; export records first");
    String id=UUID.randomUUID().toString();var se=vault.encrypt(id,user,"timesheet-summary",json.writeValueAsBytes(data));var pe=image==null?null:vault.encrypt(id,user,"timesheet-photo:"+image.type(),image.bytes());
    db.update("insert into worker_timesheet(id,username,created_at,summary_key,summary_cipher,photo_key,photo_cipher,photo_type,photo_bytes,photo_hash) values(?,?,?,?,?,?,?,?,?,?)",id,user,Timestamp.from(Instant.now()),se.keyId(),se.ciphertext(),pe==null?null:pe.keyId(),pe==null?null:pe.ciphertext(),image==null?null:image.type(),bytes,image==null?null:image.hash());audit(id,user,user,"SAVE");return response(Map.of("id",id));
  }
  @GetMapping("/profile/timesheets/{id}/photo") public ResponseEntity<byte[]> original(Principal p,@PathVariable String id){
    String user=account(p);secure(false);var rows=db.query("select "+COLS+" from worker_timesheet where id=? and username=?",this::row,id,user);if(rows.size()!=1||rows.getFirst().bytes()==0)throw err(HttpStatus.NOT_FOUND,"Photo not found");Stored s=rows.getFirst();byte[] b=vault.decrypt(s.photoKey(),s.photoCipher(),id,user,"timesheet-photo:"+s.type());return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("X-Content-Type-Options","nosniff").header("Content-Disposition","attachment; filename=\"timesheet-"+id+(s.type().equals("image/png")?".png":".jpg")+"\"").contentType(MediaType.parseMediaType(s.type())).body(b);
  }
  public record Grant(boolean shared,String organizationId,String membershipAddedAt){}
  @PutMapping(value="/profile/timesheets/{id}/sharing",headers=ACTION) @Transactional
  public ResponseEntity<?> share(Principal p,@PathVariable String id,@RequestBody Grant g){
    String user=account(p);if(g==null)throw err(HttpStatus.BAD_REQUEST,"Sharing choice required");Member m=null;if(g.shared()){secure(true);m=membership(user);if(m==null||!m.owner().equals(g.organizationId())||!m.added().toInstant().toString().equals(g.membershipAddedAt()))throw err(HttpStatus.CONFLICT,"Company membership changed; reload before sharing");}
    int n=db.update("update worker_timesheet set shared_owner=?,shared_membership_at=? where username=? and id=?",m==null?null:m.owner(),m==null?null:m.added(),user,id);if(n!=1)throw err(HttpStatus.NOT_FOUND,"Timesheet not found");audit(id,user,user,g.shared()?"SHARE":"REVOKE");return response(Map.of("shared",g.shared()));
  }
  @DeleteMapping(value="/profile/timesheets/{id}",headers=ACTION) @Transactional
  public ResponseEntity<?> delete(Principal p,@PathVariable String id){String user=account(p);if(db.update("delete from worker_timesheet where username=? and id=?",user,id)!=1)throw err(HttpStatus.NOT_FOUND,"Timesheet not found");audit(id,user,user,"DELETE");return response(Map.of("deleted",true));}
  @GetMapping("/enterprise/timesheets") @Transactional
  public ResponseEntity<?> team(Principal p,@RequestParam String worker)throws Exception{
    String owner=account(p);secure(true);if(!Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from client_account where username=? and enabled=true and subscription_tier='TIER_4')",Boolean.class,owner)))throw err(HttpStatus.FORBIDDEN,"Enterprise owner required");stepUp.require(owner);
    var list=new ArrayList<Map<String,Object>>();
    var rows=db.query("select "+COLS+" from worker_timesheet s where lower(s.username)=lower(?) and s.shared_owner=? and exists(select 1 from enterprise_member m join client_account a on lower(a.username)=lower(m.member_username) where lower(m.member_username)=lower(s.username) and lower(m.owner_username)=lower(s.shared_owner) and m.added_at=s.shared_membership_at and a.enabled=true) order by s.created_at desc limit 200",this::row,worker,owner);
    for(Stored s:rows){if(!live(s,membership(s.username())))continue;list.add(view(s,true,true));audit(s.id(),s.username(),owner,"VIEW");}
    return response(list);
  }
  @GetMapping("/profile/timesheets/audit") public ResponseEntity<?> auditList(Principal p){String user=account(p);return response(db.query("select timesheet_id,actor_username,action,occurred_at from worker_timesheet_audit where subject_username=? order by occurred_at desc limit 200",(r,i)->Map.of("id",r.getString(1),"actor",r.getString(2),"action",r.getString(3),"at",r.getTimestamp(4).toInstant().toString()),user));}
}
