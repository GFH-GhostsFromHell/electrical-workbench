package com.example.remoteportal.web;

import com.example.remoteportal.service.CredentialVault;
import com.example.remoteportal.service.WorkerClockMath;
import com.example.remoteportal.service.WorkerClockMath.Punch;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.annotation.PostConstruct;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.sql.Timestamp;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name="ewb.worker-timesheets.cloud.enabled",havingValue="true")
@RestController
@RequestMapping("/api/profile/worker-clock")
public class WorkerClockResource {
 private static final String ACTION="X-EWB-Timesheet-Action=1";
 private final JdbcTemplate db;private final ObjectMapper json;private final CredentialVault vault;
 public WorkerClockResource(JdbcTemplate db,ObjectMapper json,CredentialVault vault){this.db=db;this.json=json;this.vault=vault;}
 @PostConstruct void init(){
   db.execute("""
    create table if not exists worker_clock_shift(
      id varchar(36) primary key, username varchar(255) not null references client_account(username) on delete cascade,
      started_at timestamp not null, ended_at timestamp, meta_key varchar(32) not null, meta_cipher text not null
    )
    """);
   db.execute("create index if not exists worker_clock_shift_owner_idx on worker_clock_shift(username,started_at)");
   db.execute("""
    create table if not exists worker_clock_punch(
      id varchar(36) primary key, shift_id varchar(36) not null references worker_clock_shift(id) on delete cascade,
      seq integer not null, punch_key varchar(32) not null, punch_cipher text not null, unique(shift_id,seq)
    )
    """);
 }
 private static ResponseStatusException err(HttpStatus s,String m){return new ResponseStatusException(s,m);}
 private String account(Principal p){if(p==null)throw err(HttpStatus.UNAUTHORIZED,"Sign in first");var a=db.query("select username from client_account where lower(username)=lower(?) and enabled=true",(r,i)->r.getString(1),p.getName());if(a.size()!=1)throw err(HttpStatus.FORBIDDEN,"Active worker account required");return a.getFirst();}
 private void secure(){vault.requireAvailable();if(vault.requiresDatabaseTls()&&!Boolean.TRUE.equals(db.queryForObject("select ssl from pg_stat_ssl where pid=pg_backend_pid()",Boolean.class)))throw err(HttpStatus.SERVICE_UNAVAILABLE,"Secure database connection unavailable");}
 private static <T> ResponseEntity<T> response(T body){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);}
 private static String clean(String v,int max,boolean required){String s=Objects.toString(v,"").trim();if(s.length()>max||s.chars().anyMatch(Character::isISOControl)||required&&s.isBlank())throw err(HttpStatus.BAD_REQUEST,"Invalid clock label");return s;}
 private static ZoneId zone(String s){try{if(s==null||!ZoneId.getAvailableZoneIds().contains(s))throw new IllegalArgumentException();return ZoneId.of(s);}catch(Exception e){throw err(HttpStatus.BAD_REQUEST,"Choose a valid IANA time zone");}}
 private static LocalDate date(String s){try{LocalDate d=LocalDate.parse(s);if(d.getYear()<2000||d.getYear()>2100)throw new IllegalArgumentException();return d;}catch(Exception e){throw err(HttpStatus.BAD_REQUEST,"Invalid work-week date");}}
 private static String uuid(String id){try{if(id==null||!UUID.fromString(id).toString().equals(id))throw new IllegalArgumentException();return id;}catch(Exception e){throw err(HttpStatus.BAD_REQUEST,"Invalid request ID");}}
 private record Shift(String id,String user,Instant start,Instant end,String key,String cipher){}
 private static final String COLS="id,username,started_at,ended_at,meta_key,meta_cipher";
 private Shift row(java.sql.ResultSet r,int i)throws java.sql.SQLException{Timestamp end=r.getTimestamp(4);return new Shift(r.getString(1),r.getString(2),r.getTimestamp(3).toInstant(),end==null?null:end.toInstant(),r.getString(5),r.getString(6));}
 private JsonNode metadata(Shift s)throws Exception{return json.readTree(vault.decrypt(s.key(),s.cipher(),s.id(),s.user(),"worker-clock-meta"));}
 private List<Punch> punches(Shift s)throws Exception{
   var rows=db.query("select id,punch_key,punch_cipher from worker_clock_punch where shift_id=? order by seq",(r,i)->new String[]{r.getString(1),r.getString(2),r.getString(3)},s.id());
   List<Punch> out=new ArrayList<>();for(String[] x:rows){JsonNode n=json.readTree(vault.decrypt(x[1],x[2],x[0],s.user(),"worker-clock-punch:"+s.id()));out.add(new Punch(n.path("action").asText(),Instant.parse(n.path("at").asText())));}return out;
 }
 private Shift active(String user){var rows=db.query("select "+COLS+" from worker_clock_shift where username=? and ended_at is null",this::row,user);if(rows.size()>1)throw err(HttpStatus.CONFLICT,"Multiple open shifts; contact support");return rows.isEmpty()?null:rows.getFirst();}
 private Map<String,Object> view(Shift s,Instant now)throws Exception{
   var events=punches(s);var result=WorkerClockMath.summarize(events,now);
   var v=new LinkedHashMap<String,Object>();v.put("id",s.id());v.put("meta",metadata(s));v.put("state",result.state());v.put("version",events.size());v.put("startedAt",s.start().toString());v.put("endedAt",s.end()==null?null:s.end().toString());v.put("workedSeconds",result.workSeconds());v.put("unpaidSeconds",result.unpaidSeconds());v.put("paidBreakSeconds",result.paidBreakSeconds());v.put("punches",events.stream().map(e->Map.of("action",e.action(),"at",e.at().toString())).toList());return v;
 }
 private Map<String,Object> state(String user)throws Exception{Instant now=Instant.now().truncatedTo(ChronoUnit.SECONDS);Shift s=active(user);var out=new LinkedHashMap<String,Object>();out.put("serverNow",now.toString());out.put("active",s==null?null:view(s,now));return out;}
 @GetMapping @Transactional public ResponseEntity<?> status(Principal p)throws Exception{String user=account(p);secure();db.queryForObject("select username from client_account where username=? for update",String.class,user);return response(state(user));}
 public record Action(String requestId,String action,String shiftId,Integer version,String employer,String project,String zone,Boolean apprentice){}
 @PostMapping(value="/punch",headers=ACTION) @Transactional(rollbackFor=Exception.class)
 public ResponseEntity<?> punch(Principal p,@RequestBody Action a)throws Exception{
   String user=account(p);secure();if(a==null||a.action()==null||!Set.of("IN","OUT","UNPAID_BREAK","PAID_BREAK","RESUME").contains(a.action()))throw err(HttpStatus.BAD_REQUEST,"Choose a clock action");
   String request=uuid(a.requestId());
   // Serialize every action from every device for this account. Replays do not create new punches.
   db.queryForObject("select username from client_account where username=? for update",String.class,user);
   if(Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from worker_clock_punch p join worker_clock_shift s on s.id=p.shift_id where p.id=? and s.username=?)",Boolean.class,request,user)))return response(state(user));
   Shift current=active(user);Instant now=Instant.now().truncatedTo(ChronoUnit.SECONDS);String shift;int seq;
   if("IN".equals(a.action())){
     if(current!=null||a.shiftId()!=null||!Objects.equals(a.version(),0))throw err(HttpStatus.CONFLICT,"Already clocked in or stale device state. Refresh.");
     Integer count=db.queryForObject("select count(*) from worker_clock_shift where username=?",Integer.class,user);if(count==null||count>=10000)throw err(HttpStatus.CONFLICT,"Clock history limit reached; export and contact support");
     ObjectNode meta=json.createObjectNode();meta.put("employer",clean(a.employer(),150,true));meta.put("project",clean(a.project(),150,false));meta.put("zone",zone(a.zone()).getId());meta.put("apprentice",Boolean.TRUE.equals(a.apprentice()));
     shift=UUID.randomUUID().toString();seq=1;var encrypted=vault.encrypt(shift,user,"worker-clock-meta",json.writeValueAsBytes(meta));
     db.update("insert into worker_clock_shift(id,username,started_at,meta_key,meta_cipher) values(?,?,?,?,?)",shift,user,Timestamp.from(now),encrypted.keyId(),encrypted.ciphertext());
   }else{
     if(current==null||!current.id().equals(a.shiftId()))throw err(HttpStatus.CONFLICT,"Clock state changed; refresh");
     var prior=punches(current);if(!Objects.equals(a.version(),prior.size()))throw err(HttpStatus.CONFLICT,"Clock state changed; refresh");
     var previous=WorkerClockMath.summarize(prior,null);try{WorkerClockMath.next(previous.state(),a.action());}catch(IllegalArgumentException e){throw err(HttpStatus.CONFLICT,"Invalid clock action for current state");}
     if(now.isBefore(previous.lastAt()))throw err(HttpStatus.SERVICE_UNAVAILABLE,"Server clock moved backwards; contact support");
     if(prior.size()>=200&&!"OUT".equals(a.action()))throw err(HttpStatus.CONFLICT,"Shift event limit reached; clock out");
     shift=current.id();seq=prior.size()+1;
   }
   ObjectNode event=json.createObjectNode();event.put("action",a.action());event.put("at",now.toString());var encrypted=vault.encrypt(request,user,"worker-clock-punch:"+shift,json.writeValueAsBytes(event));
   db.update("insert into worker_clock_punch(id,shift_id,seq,punch_key,punch_cipher) values(?,?,?,?,?)",request,shift,seq,encrypted.keyId(),encrypted.ciphertext());
   if("OUT".equals(a.action()))db.update("update worker_clock_shift set ended_at=? where id=? and username=?",Timestamp.from(now),shift,user);
   return response(state(user));
 }
 private static class Group {
   String employer;Set<String> projects=new TreeSet<>();long[] paid=new long[7],apprentice=new long[7];List<String> ids=new ArrayList<>();
   Group(String name){employer=name;}
 }
 @GetMapping("/week") @Transactional
 public ResponseEntity<?> week(Principal p,@RequestParam String week,@RequestParam String zone)throws Exception{
   String user=account(p);secure();db.queryForObject("select username from client_account where username=? for update",String.class,user);LocalDate first=date(week);ZoneId z=zone(zone);Instant start=first.atStartOfDay(z).toInstant(),end=first.plusDays(7).atStartOfDay(z).toInstant();Instant now=Instant.now().truncatedTo(ChronoUnit.SECONDS);
   var rows=db.query("select "+COLS+" from worker_clock_shift where username=? and started_at<? and (ended_at is null or ended_at>?) order by started_at limit 1001",this::row,user,Timestamp.from(end),Timestamp.from(start));
   if(rows.size()>1000)throw err(HttpStatus.CONFLICT,"Too many shifts for a weekly report; contact support");
   List<Map<String,Object>> logs=new ArrayList<>();List<String> warnings=new ArrayList<>();Map<String,Group> groups=new LinkedHashMap<>();
   for(Shift s:rows){
     JsonNode m=metadata(s);logs.add(view(s,now));String employer=m.path("employer").asText();if(s.end()==null){warnings.add("Open shift excluded: "+employer+" · "+s.start());continue;}
     if(Duration.between(s.start(),s.end()).compareTo(Duration.ofHours(36))>0){warnings.add("Shift exceeds 36 hours; excluded pending manual timesheet review: "+employer+" · "+s.start());continue;}
     var events=punches(s);var r=WorkerClockMath.summarize(events,null);if(!r.state().equals("CLOSED"))throw err(HttpStatus.CONFLICT,"Incomplete clock record");
     Group g=groups.computeIfAbsent(employer.toLowerCase(Locale.ROOT),k->new Group(employer));String project=m.path("project").asText();if(!project.isBlank())g.projects.add(project);g.ids.add(s.id());
     var paid=WorkerClockMath.byDay(r.paidIntervals(),first,z,false);var training=WorkerClockMath.byDay(r.paidIntervals(),first,z,true);
     for(int i=0;i<7;i++){LocalDate d=first.plusDays(i);g.paid[i]+=paid.get(d);if(m.path("apprentice").asBoolean())g.apprentice[i]+=training.get(d);}
   }
   List<Map<String,Object>> totals=new ArrayList<>();
   for(Group g:groups.values()){
     List<Map<String,Object>> days=new ArrayList<>();boolean importable=true;
     for(int i=0;i<7;i++){long paid=WorkerClockMath.minutes(g.paid[i]),apprentice=WorkerClockMath.minutes(g.apprentice[i]);if(paid>1440){importable=false;warnings.add("Over 24 paid hours on "+first.plusDays(i)+"; manual review required for "+g.employer);}
       days.add(Map.of("date",first.plusDays(i).toString(),"workedMinutes",paid,"apprenticeMinutes",Math.min(paid,apprentice),"workedSeconds",g.paid[i]));}
     totals.add(Map.of("employer",g.employer,"projects",g.projects,"days",days,"shiftIds",g.ids,"importable",importable));
   }
   return response(Map.of("week",first.toString(),"zone",z.getId(),"groups",totals,"warnings",warnings,"shifts",logs));
 }
}
