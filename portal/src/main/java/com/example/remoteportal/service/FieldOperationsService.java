package com.example.remoteportal.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
public class FieldOperationsService {
  private final JdbcTemplate db;
  private final EnterpriseAccountService enterprise;
  private final ClientAccountStore accounts;
  private final ObjectMapper json;
  public FieldOperationsService(JdbcTemplate db,EnterpriseAccountService enterprise,ClientAccountStore accounts,ObjectMapper json){
    this.db=db;this.enterprise=enterprise;this.accounts=accounts;this.json=json;
  }
  public static final Map<String,List<String>> TEMPLATES=Map.of(
    "TRANSFORMER",List.of("primaryV","secondaryV","phase","kva","impedancePercent","winding","location","upstreamTag","downstreamTag","evidence"),
    "MOTOR",List.of("hp","voltageV","phase","flaA","serviceFactor","insulationClass","duty","startingMethod","location","upstreamTag","evidence"),
    "FEEDER",List.of("size","material","insulation","lengthM","parallelSets","raceway","upstreamTag","downstreamTag","evidence"),
    "PROTECTION",List.of("manufacturer","model","ratedA","voltageV","interruptingKA","settingsReference","upstreamTag","downstreamTag","evidence"),
    "PANEL",List.of("voltageV","phase","busA","sccrKA","location","upstreamTag","evidence"),
    "INSTALLATION",List.of("drawingRevision","completionNotes","evidence"),
    "COMMISSIONING",List.of("procedureReference","instrumentReference","measurements","evidence"),
    "DRAWING",List.of("drawingRevision","upstreamTag","downstreamTag","discrepancies","evidence"),
    "GENERAL",List.of("completionNotes","evidence"));
  private static final Set<String> MANAGERS=Set.of("foreman","foreperson","engineer","electrical engineer","project manager","office worker","electrical technologist");
  @PostConstruct void init(){
    db.execute("create table if not exists ewb_field_task (id varchar(36) primary key, owner_name varchar(255) not null, project_name varchar(160) not null, title varchar(160) not null, equipment_tag varchar(120) not null, task_type varchar(32) not null, assigned_to varchar(255) not null, created_by varchar(255) not null, priority varchar(16) not null, due_date varchar(10) not null, instructions text not null, state varchar(24) not null, revision integer not null, submission text not null, review_note text not null, updated_at varchar(40) not null)");
    db.execute("create index if not exists ewb_field_task_owner on ewb_field_task(owner_name,assigned_to)");
    db.execute("create table if not exists ewb_field_message (id varchar(36) primary key, task_id varchar(36) not null, actor varchar(255) not null, kind varchar(16) not null, body text not null, occurred_at varchar(40) not null)");
    db.execute("create table if not exists ewb_field_evidence (id varchar(36) primary key, task_id varchar(36) not null, actor varchar(255) not null, filename varchar(160) not null, media_type varchar(32) not null, size_bytes integer not null, sha256 varchar(64) not null, payload text not null, occurred_at varchar(40) not null)");
    db.execute("create table if not exists ewb_field_event (id varchar(36) primary key, task_id varchar(36) not null, revision integer not null, actor varchar(255) not null, action_name varchar(24) not null, snapshot text not null, occurred_at varchar(40) not null, unique(task_id,revision))");
  }
  public record Actor(String username,String owner,boolean manager,boolean ownerAccount){}
  public Actor actor(String username){
    if(username==null)throw denied();
    try {
      Map<String,Object> user=accounts.get(username);
      if(!Boolean.TRUE.equals(user.get("enabled")))throw denied();
      String canonical=String.valueOf(user.get("username"));
      if("TIER_4".equalsIgnoreCase(accounts.tier(canonical)))return new Actor(canonical,canonical.toLowerCase(Locale.ROOT),true,true);
      var membership=enterprise.membership(canonical);
      if(!Boolean.TRUE.equals(membership.get("managed")))throw denied();
      String owner=String.valueOf(membership.get("ownerUsername"));
      if(!"TIER_4".equalsIgnoreCase(accounts.tier(owner))||!Boolean.TRUE.equals(accounts.get(owner).get("enabled")))throw denied();
      String role=Objects.toString(membership.get("roleLabel"),"").trim().toLowerCase(Locale.ROOT);
      return new Actor(canonical,owner.toLowerCase(Locale.ROOT),MANAGERS.contains(role),false);
    }catch(ResponseStatusException e){throw e;}catch(Exception e){throw denied();}
  }
  private static ResponseStatusException denied(){return new ResponseStatusException(HttpStatus.FORBIDDEN,"Active enterprise membership and permission required");}
  private static ResponseStatusException bad(String m){return new ResponseStatusException(HttpStatus.BAD_REQUEST,m);}
  private static ResponseStatusException conflict(){return new ResponseStatusException(HttpStatus.CONFLICT,"Task changed or transition no longer permitted; refresh");}
  private static String clean(String s,int max,boolean required){s=Objects.toString(s,"").trim();if(s.length()>max||(required&&s.isEmpty()))throw bad("Missing or oversized field");return s;}
  private static void manager(Actor a){if(!a.manager())throw denied();}
  public Map<String,Object> context(Actor a){
    var workers=new ArrayList<Map<String,Object>>();
    if(a.manager()){
      workers.addAll(db.query("select ca.username,ca.display_name from enterprise_member em join client_account ca on lower(ca.username)=lower(em.member_username) where lower(em.owner_username)=? and ca.enabled=true order by ca.username",(rs,i)->Map.of("username",rs.getString(1),"displayName",Objects.toString(rs.getString(2),rs.getString(1))),a.owner()));
      workers.add(Map.of("username",a.owner(),"displayName","Enterprise owner"));
    }
    return Map.of("username",a.username(),"manager",a.manager(),"ownerAccount",a.ownerAccount(),"templates",TEMPLATES,"workers",workers);
  }
  public List<Map<String,Object>> list(Actor a){return lowerKeys(a.manager()?db.queryForList("select * from ewb_field_task where owner_name=? order by updated_at desc",a.owner()):db.queryForList("select * from ewb_field_task where owner_name=? and lower(assigned_to)=lower(?) order by updated_at desc",a.owner(),a.username()));}
  private static List<Map<String,Object>> lowerKeys(List<Map<String,Object>> rows){return rows.stream().map(r->{Map<String,Object> m=new LinkedHashMap<>();r.forEach((k,v)->m.put(k.toLowerCase(Locale.ROOT),v));return m;}).toList();}
  private Map<String,Object> task(Actor a,String id){
    var rows=db.queryForList("select * from ewb_field_task where owner_name=? and id=?",a.owner(),id);
    if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");
    var r=lowerKeys(rows).getFirst();if(!a.manager()&&!a.username().equalsIgnoreCase(String.valueOf(r.get("assigned_to"))))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");return r;
  }
  public record Create(String project,String title,String equipmentTag,String type,String assignee,String priority,String dueDate,String instructions){}
  public record Change(int revision,String action,JsonNode data,String note){}
  @Transactional public Map<String,Object> create(Actor a,Create c){
    manager(a);if(c==null)throw bad("Task required");
    String project=clean(c.project(),160,true),title=clean(c.title(),160,true),tag=clean(c.equipmentTag(),120,true),type=clean(c.type(),32,true),assignee=clean(c.assignee(),255,true),priority=clean(c.priority(),16,true),due=clean(c.dueDate(),10,false),instructions=clean(c.instructions(),12000,true);
    if(!TEMPLATES.containsKey(type)||!Set.of("NORMAL","HIGH","URGENT").contains(priority))throw bad("Unsupported template or priority");
    if(!due.isEmpty())try{LocalDate.parse(due);}catch(Exception e){throw bad("Invalid due date");}
    Actor assigned=actor(assignee);if(!assigned.owner().equals(a.owner()))throw denied();
    String id=UUID.randomUUID().toString(),now=Instant.now().toString();
    db.update("insert into ewb_field_task(id,owner_name,project_name,title,equipment_tag,task_type,assigned_to,created_by,priority,due_date,instructions,state,revision,submission,review_note,updated_at) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",id,a.owner(),project,title,tag,type,assigned.username(),a.username(),priority,due,instructions,"ASSIGNED",1,"{}","",now);
    var r=task(a,id);event(a,id,1,"CREATE",r);return r;
  }
  private String encode(Object data){try{return json.writeValueAsString(data);}catch(Exception e){throw bad("Invalid record");}}
  private JsonNode decode(String data){try{return json.readTree(data);}catch(Exception e){throw new IllegalStateException("Stored survey data invalid");}}
  private void event(Actor a,String id,int revision,String action,Map<String,Object> snapshot){db.update("insert into ewb_field_event(id,task_id,revision,actor,action_name,snapshot,occurred_at) values(?,?,?,?,?,?,?)",UUID.randomUUID().toString(),id,revision,a.username(),action,encode(snapshot),Instant.now().toString());}
  private static void positive(JsonNode data,String key,boolean integer){
    if(!data.has(key))return;
    try{double n=Double.parseDouble(data.get(key).asText());if(!Double.isFinite(n)||n<=0||(integer&&n!=Math.rint(n)))throw new Exception();}catch(Exception e){throw bad("Invalid numeric field: "+key);}
  }
  private String validate(String type,JsonNode data,boolean complete){
    if(data==null||!data.isObject())throw bad("Survey object required");
    var keys=TEMPLATES.get(type);
    for(var it=data.fieldNames();it.hasNext();){String k=it.next();if(!keys.contains(k)||!data.get(k).isValueNode()||data.get(k).isNull()||data.get(k).asText().length()>4000)throw bad("Invalid survey field: "+k);}
    if(complete)for(String k:keys)if(!data.has(k)||data.get(k).asText().isBlank())throw bad("Required field missing: "+k);
    for(String k:List.of("primaryV","secondaryV","voltageV","kva","impedancePercent","hp","flaA","serviceFactor","lengthM","ratedA","interruptingKA","busA","sccrKA"))if(data.has(k)&&!data.get(k).asText().isBlank())positive(data,k,false);
    for(String k:List.of("phase","parallelSets"))if(data.has(k)&&!data.get(k).asText().isBlank())positive(data,k,true);
    if(data.has("phase")&&!data.get("phase").asText().isBlank()&&!Set.of("1","3").contains(data.get("phase").asText()))throw bad("Phase must be 1 or 3");
    String value=encode(data);if(value.length()>48000)throw bad("Survey too large");return value;
  }
  @Transactional public Map<String,Object> change(Actor a,String id,Change c){
    if(c==null)throw bad("Change required");
    var r=task(a,id);int rev=((Number)r.get("revision")).intValue();if(c.revision()!=rev)throw conflict();
    String state=String.valueOf(r.get("state")),action=clean(c.action(),24,true),next,submission=String.valueOf(r.get("submission")),note=String.valueOf(r.get("review_note")),assignedTo=String.valueOf(r.get("assigned_to"));
    boolean assignee=a.username().equalsIgnoreCase(String.valueOf(r.get("assigned_to")));
    switch(action){
      case "START" -> {if(!assignee||!Set.of("ASSIGNED","RETURNED").contains(state))throw denied();next="IN_PROGRESS";}
      case "SAVE","SUBMIT" -> {if(!assignee||!Set.of("ASSIGNED","IN_PROGRESS","RETURNED").contains(state))throw denied();submission=validate(String.valueOf(r.get("task_type")),c.data(),"SUBMIT".equals(action));next="SUBMIT".equals(action)?"SUBMITTED":"IN_PROGRESS";}
      case "RETURN","ACCEPT" -> {manager(a);if(assignee)throw denied();if(!"SUBMITTED".equals(state))throw conflict();note=clean(c.note(),12000,true);next="ACCEPT".equals(action)?"ACCEPTED":"RETURNED";}
      case "CANCEL" -> {manager(a);if(Set.of("ACCEPTED","CANCELLED").contains(state))throw conflict();note=clean(c.note(),12000,true);next="CANCELLED";}
      case "REASSIGN" -> {manager(a);if(!Set.of("ASSIGNED","IN_PROGRESS","RETURNED").contains(state))throw conflict();if(c.data()==null||!c.data().isObject())throw bad("New assignee required");Actor target=actor(clean(c.data().path("assignee").asText(),255,true));if(!a.owner().equals(target.owner()))throw denied();if(target.username().equalsIgnoreCase(assignedTo))throw bad("Choose a different assignee");assignedTo=target.username();note=clean(c.note(),12000,true);next="ASSIGNED";}
      default -> throw bad("Unsupported transition");
    }
    int changed=db.update("update ewb_field_task set state=?,revision=?,submission=?,review_note=?,assigned_to=?,updated_at=? where id=? and owner_name=? and revision=?",next,rev+1,submission,note,assignedTo,Instant.now().toString(),id,a.owner(),rev);
    if(changed!=1)throw conflict();
    var result=task(a,id);event(a,id,rev+1,action,result);return result;
  }
  public List<Map<String,Object>> history(Actor a,String id){task(a,id);return lowerKeys(db.queryForList("select revision,actor,action_name,snapshot,occurred_at from ewb_field_event where task_id=? order by revision",id));}

  public record Message(String kind,String body){}
  public record Upload(int revision,String filename,String mediaType,String base64){}
  public record Evidence(String filename,String mediaType,byte[] bytes){}
  public List<Map<String,Object>> messages(Actor a,String id){
    task(a,id);return lowerKeys(db.queryForList("select id,actor,kind,body,occurred_at from ewb_field_message where task_id=? order by occurred_at,id",id));
  }
  @Transactional public Map<String,Object> message(Actor a,String id,Message m){
    var r=task(a,id);if(m==null)throw bad("Message required");if(Set.of("ACCEPTED","CANCELLED").contains(r.get("state")))throw conflict();
    String kind=clean(m.kind(),16,true),body=clean(m.body(),4000,true);if(!Set.of("COMMENT","RFI","RESPONSE").contains(kind))throw bad("Invalid message type");
    String mid=UUID.randomUUID().toString(),now=Instant.now().toString();
    db.update("insert into ewb_field_message(id,task_id,actor,kind,body,occurred_at) values(?,?,?,?,?,?)",mid,id,a.username(),kind,body,now);
    return Map.of("id",mid,"actor",a.username(),"kind",kind,"body",body,"occurred_at",now);
  }
  public List<Map<String,Object>> evidence(Actor a,String id){
    task(a,id);return lowerKeys(db.queryForList("select id,actor,filename,media_type,size_bytes,sha256,occurred_at from ewb_field_evidence where task_id=? order by occurred_at,id",id));
  }
  @Transactional public Map<String,Object> upload(Actor a,String id,Upload u){
    var r=task(a,id);if(u==null)throw bad("Attachment required");
    if(!a.username().equalsIgnoreCase(String.valueOf(r.get("assigned_to")))||!Set.of("ASSIGNED","IN_PROGRESS","RETURNED").contains(r.get("state")))throw denied();
    int rev=((Number)r.get("revision")).intValue();if(u.revision()!=rev)throw conflict();
    String filename=clean(u.filename(),160,true),media=clean(u.mediaType(),32,true),encoded=clean(u.base64(),2800000,true);
    if(filename.chars().anyMatch(ch->Character.isISOControl(ch)||ch=='/'||ch==92))throw bad("Invalid filename");
    byte[] bytes;try{bytes=Base64.getDecoder().decode(encoded);}catch(Exception e){throw bad("Invalid attachment encoding");}
    if(bytes.length<8||bytes.length>2000000)throw bad("Attachment must be 8 bytes–2 MB");
    boolean jpeg=(bytes[0]&255)==255&&(bytes[1]&255)==216&&(bytes[2]&255)==255;
    boolean png=Arrays.equals(Arrays.copyOf(bytes,8),new byte[]{(byte)137,80,78,71,13,10,26,10});
    if(!("image/jpeg".equals(media)&&jpeg||"image/png".equals(media)&&png))throw bad("Only JPEG or PNG evidence is accepted");
    // Serialize evidence changes with survey transitions. The immutable original is always downloaded, never rendered by this application.
    int changed=db.update("update ewb_field_task set revision=?,updated_at=? where id=? and owner_name=? and revision=?",rev+1,Instant.now().toString(),id,a.owner(),rev);if(changed!=1)throw conflict();
    Integer count=db.queryForObject("select count(*) from ewb_field_evidence where task_id=?",Integer.class,id);if(count!=null&&count>=5)throw bad("Five attachments per task maximum");
    String digest;try{digest=HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));}catch(Exception e){throw new IllegalStateException(e);}
    String eid=UUID.randomUUID().toString(),now=Instant.now().toString();
    db.update("insert into ewb_field_evidence(id,task_id,actor,filename,media_type,size_bytes,sha256,payload,occurred_at) values(?,?,?,?,?,?,?,?,?)",eid,id,a.username(),filename,media,bytes.length,digest,encoded,now);
    var result=task(a,id);var snapshot=new LinkedHashMap<>(result);snapshot.put("attachmentId",eid);snapshot.put("attachmentSha256",digest);event(a,id,rev+1,"ATTACH",snapshot);return result;
  }
  public Evidence download(Actor a,String id,String eid){
    task(a,id);var rows=db.query("select filename,media_type,payload from ewb_field_evidence where task_id=? and id=?",(rs,i)->new Evidence(rs.getString(1),rs.getString(2),Base64.getDecoder().decode(rs.getString(3))),id,eid);
    if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Attachment not found");return rows.getFirst();
  }
  public Map<String,Object> assets(Actor a,String project){
    manager(a);project=clean(project,160,true);
    var rows=lowerKeys(db.queryForList("select * from ewb_field_task where owner_name=? and project_name=? and state='ACCEPTED' order by equipment_tag,id",a.owner(),project));
    Map<String,List<Map<String,Object>>> groups=new LinkedHashMap<>();
    for(var r:rows){String tag=String.valueOf(r.get("equipment_tag"));String type=String.valueOf(r.get("task_type"));if(!Set.of("TRANSFORMER","MOTOR","FEEDER","PROTECTION","PANEL").contains(type))continue;
      groups.computeIfAbsent(tag.toUpperCase(Locale.ROOT),k->new ArrayList<>()).add(Map.of("taskId",r.get("id"),"revision",r.get("revision"),"equipmentTag",tag,"type",type,"survey",decode(String.valueOf(r.get("submission"))),"evidence",evidence(a,String.valueOf(r.get("id")))));
    }
    var assets=new ArrayList<Map<String,Object>>();
    for(var entry:groups.entrySet()){var records=entry.getValue();boolean conflict=records.size()>1;assets.add(Map.of("equipmentTag",entry.getKey(),"records",records,"status",conflict?"MULTIPLE_RECORDS_REVIEW_REQUIRED":"FIELD_DATA_ACCEPTED_NOT_ENGINEERING_APPROVED"));}
    return Map.of("project",project,"assets",assets,"warning","Derived asset register; duplicate equipment records are never automatically merged.");
  }
  public Map<String,Object> exchange(Actor a,String project){
    manager(a);project=clean(project,160,true);
    var rows=lowerKeys(db.queryForList("select * from ewb_field_task where owner_name=? and project_name=? and state='ACCEPTED' order by equipment_tag,id",a.owner(),project));
    var records=new ArrayList<Map<String,Object>>();
    for(var r:rows)records.add(Map.of("taskId",r.get("id"),"revision",r.get("revision"),"equipmentTag",r.get("equipment_tag"),"type",r.get("task_type"),"survey",decode(String.valueOf(r.get("submission"))),"reviewNote",r.get("review_note"),"evidence",evidence(a,String.valueOf(r.get("id"))),"status","FIELD_DATA_ACCEPTED_NOT_ENGINEERING_APPROVED"));
    return Map.of("schema","ewb.field-exchange.v1","project",project,"exportedAt",Instant.now().toString(),"records",records,"warning","Neutral field survey exchange; not an ETAP DataX format or engineering-approved model.");
  }
}
