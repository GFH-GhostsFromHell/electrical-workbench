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
  public static final Map<String,List<String>> TEMPLATES=Map.ofEntries(
    Map.entry("TRANSFORMER",List.of("primaryV","secondaryV","phase","kva","impedancePercent","winding","location","upstreamTag","downstreamTag","evidence")),
    Map.entry("MOTOR",List.of("hp","voltageV","phase","flaA","serviceFactor","insulationClass","duty","startingMethod","location","upstreamTag","evidence")),
    Map.entry("FEEDER",List.of("size","material","insulation","lengthM","parallelSets","raceway","upstreamTag","downstreamTag","evidence")),
    Map.entry("PROTECTION",List.of("manufacturer","model","ratedA","voltageV","interruptingKA","settingsReference","upstreamTag","downstreamTag","evidence")),
    Map.entry("PANEL",List.of("voltageV","phase","busA","sccrKA","location","upstreamTag","evidence")),
    Map.entry("INSTALLATION",List.of("drawingRevision","completionNotes","evidence")),
    Map.entry("COMMISSIONING",List.of("procedureReference","instrumentReference","measurements","evidence")),
    Map.entry("DRAWING",List.of("drawingRevision","upstreamTag","downstreamTag","discrepancies","evidence")),
    Map.entry("GENERAL",List.of("completionNotes","evidence")),
    Map.entry("MATERIAL_REQUEST",List.of("itemDescription","quantity","unit","requiredBy","location","specificationReference","evidence")),
    Map.entry("COMPETENCY_RECORD",List.of("tradeActivity","trainingReference","supervisorReference","workPerformed","limitations","evidence")),
    Map.entry("MAINTENANCE",List.of("equipmentCondition","procedureReference","observations","followUp","evidence")));
  private static final Set<String> MANAGERS=Set.of("foreman","foreperson","engineer","electrical engineer","project manager","office worker","electrical technologist");
  @PostConstruct void init(){
    db.execute("create table if not exists ewb_field_task (id varchar(36) primary key, owner_name varchar(255) not null, project_name varchar(160) not null, title varchar(160) not null, equipment_tag varchar(120) not null, task_type varchar(32) not null, assigned_to varchar(255) not null, created_by varchar(255) not null, priority varchar(16) not null, due_date varchar(10) not null, instructions text not null, state varchar(24) not null, revision integer not null, submission text not null, review_note text not null, updated_at varchar(40) not null)");
    db.execute("create index if not exists ewb_field_task_owner on ewb_field_task(owner_name,assigned_to)");
    db.execute("create table if not exists ewb_project_manager (owner_name varchar(255) not null, project_name varchar(160) not null, member_name varchar(255) not null, granted_by varchar(255) not null, granted_at varchar(40) not null, primary key(owner_name,project_name,member_name))");
    db.execute("create table if not exists ewb_project_access_event (id varchar(36) primary key, owner_name varchar(255) not null, project_name varchar(160) not null, member_name varchar(255) not null, actor varchar(255) not null, action_name varchar(12) not null, occurred_at varchar(40) not null)");
    db.execute("create table if not exists ewb_design_revision (owner_name varchar(255) not null, project_name varchar(160) not null, design_name varchar(120) not null, revision integer not null, author_name varchar(255) not null, change_note text not null, model_json text not null, model_sha256 varchar(64) not null, created_at varchar(40) not null, primary key(owner_name,project_name,design_name,revision))");
    db.execute("create table if not exists ewb_operational_event (task_id varchar(36) not null, revision integer not null, actor varchar(255) not null, status varchar(24) not null, note text not null, reference_code varchar(160) not null, occurred_at varchar(40) not null, primary key(task_id,revision))");
    db.execute("create table if not exists ewb_field_message (id varchar(36) primary key, task_id varchar(36) not null, actor varchar(255) not null, kind varchar(16) not null, body text not null, occurred_at varchar(40) not null)");
    db.execute("create table if not exists ewb_field_evidence (id varchar(36) primary key, task_id varchar(36) not null, actor varchar(255) not null, filename varchar(160) not null, media_type varchar(32) not null, size_bytes integer not null, sha256 varchar(64) not null, payload text not null, occurred_at varchar(40) not null)");
    db.execute("create table if not exists ewb_field_event (id varchar(36) primary key, task_id varchar(36) not null, revision integer not null, actor varchar(255) not null, action_name varchar(24) not null, snapshot text not null, occurred_at varchar(40) not null, unique(task_id,revision))");
    db.execute("create index if not exists ewb_field_message_task on ewb_field_message(task_id)");
    db.execute("create index if not exists ewb_field_evidence_task on ewb_field_evidence(task_id)");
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
  @org.springframework.beans.factory.annotation.Value("${app.enterprise.records.company-mb:50}") private int companyMb=50;
  @org.springframework.beans.factory.annotation.Value("${app.enterprise.records.total-mb:400}") private int totalMb=400;
  // Stored text plus about 500 bytes a row for the short columns and indexes.
  private long stored(String owner){
    String own=owner==null?"":" where owner_name=?",task=owner==null?"":" where task_id in (select id from ewb_field_task where owner_name=?)";
    String sql="select cast(coalesce(sum(n),0) as bigint) from (select sum(500+octet_length(instructions)+octet_length(submission)+octet_length(review_note)) as n from ewb_field_task"+own
      +" union all select sum(500+octet_length(snapshot)) from ewb_field_event"+task+" union all select sum(500+octet_length(body)) from ewb_field_message"+task
      +" union all select sum(500+octet_length(payload)) from ewb_field_evidence"+task+" union all select sum(500+octet_length(note)) from ewb_operational_event"+task
      +" union all select sum(500+octet_length(change_note)+octet_length(model_json)) from ewb_design_revision"+own+") used";
    Long n=owner==null?db.queryForObject(sql,Long.class):db.queryForObject(sql,Long.class,owner,owner,owner,owner,owner,owner);
    return n==null?0:n;
  }
  /** Keeps one company, or all of them together, from filling the database that sign-in also depends on. */
  private void requireSpace(Actor a,String... adding){
    long more=0;for(String s:adding)more+=500+s.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
    if(stored(a.owner())+more>companyMb*1_000_000L)throw new ResponseStatusException(HttpStatus.INSUFFICIENT_STORAGE,"This company has used its "+companyMb+" MB of saved records");
    if(stored(null)+more>totalMb*1_000_000L)throw new ResponseStatusException(HttpStatus.INSUFFICIENT_STORAGE,"Record storage is full; contact support");
  }
  private static ResponseStatusException denied(){return new ResponseStatusException(HttpStatus.FORBIDDEN,"Active enterprise membership and permission required");}
  private static ResponseStatusException bad(String m){return new ResponseStatusException(HttpStatus.BAD_REQUEST,m);}
  private static ResponseStatusException conflict(){return new ResponseStatusException(HttpStatus.CONFLICT,"Task changed or transition no longer permitted; refresh");}
  private static String clean(String s,int max,boolean required){s=Objects.toString(s,"").trim();if(s.length()>max||(required&&s.isEmpty()))throw bad("Missing or oversized field");return s;}
  private static void manager(Actor a){if(!a.manager())throw denied();}
  private boolean manages(Actor a,String project){
    if(a.ownerAccount())return true;
    if(!a.manager())return false;
    Integer n=db.queryForObject("select count(*) from ewb_project_manager where owner_name=? and project_name=? and member_name=?",Integer.class,a.owner(),project,a.username().toLowerCase(Locale.ROOT));
    return n!=null&&n>0;
  }
  private void requireProject(Actor a,String project){if(!manages(a,project))throw denied();}
  public record ProjectAccess(String project,String username,boolean grant){}
  public List<Map<String,Object>> projectAccess(Actor a){
    if(!a.ownerAccount())throw denied();
    return lowerKeys(db.queryForList("select project_name,member_name,granted_by,granted_at from ewb_project_manager where owner_name=? order by project_name,member_name",a.owner()));
  }
  @Transactional public List<Map<String,Object>> projectAccess(Actor a,ProjectAccess request){
    if(!a.ownerAccount())throw denied();if(request==null)throw bad("Access request required");
    String project=clean(request.project(),160,true),member=clean(request.username(),255,true).toLowerCase(Locale.ROOT);
    if(request.grant()){
      Actor target=actor(member);if(!target.owner().equals(a.owner())||!target.manager()||target.ownerAccount())throw denied();
      if(!manages(target,project))db.update("insert into ewb_project_manager(owner_name,project_name,member_name,granted_by,granted_at) values(?,?,?,?,?)",a.owner(),project,member,a.username(),Instant.now().toString());
    }else db.update("delete from ewb_project_manager where owner_name=? and project_name=? and member_name=?",a.owner(),project,member);
    db.update("insert into ewb_project_access_event(id,owner_name,project_name,member_name,actor,action_name,occurred_at) values(?,?,?,?,?,?,?)",UUID.randomUUID().toString(),a.owner(),project,member,a.username(),request.grant()?"GRANT":"REVOKE",Instant.now().toString());
    return projectAccess(a);
  }
  public Map<String,Object> context(Actor a){
    var workers=new ArrayList<Map<String,Object>>();
    if(a.manager()){
      workers.addAll(db.query("select ca.username,ca.display_name from enterprise_member em join client_account ca on lower(ca.username)=lower(em.member_username) where lower(em.owner_username)=? and ca.enabled=true order by ca.username",(rs,i)->Map.of("username",rs.getString(1),"displayName",Objects.toString(rs.getString(2),rs.getString(1))),a.owner()));
      workers.add(Map.of("username",a.owner(),"displayName","Enterprise owner"));
    }
    var projects=a.ownerAccount()?List.<String>of():db.query("select project_name from ewb_project_manager where owner_name=? and member_name=? order by project_name",(rs,i)->rs.getString(1),a.owner(),a.username().toLowerCase(Locale.ROOT));
    return Map.of("username",a.username(),"manager",a.manager(),"ownerAccount",a.ownerAccount(),"reviewsOwnWork",reviewsOwnWork(a),"templates",TEMPLATES,"workers",workers,"managedProjects",a.manager()?projects:List.of());
  }
  public List<Map<String,Object>> list(Actor a){return lowerKeys(a.ownerAccount()?db.queryForList("select * from ewb_field_task where owner_name=? order by updated_at desc",a.owner()):a.manager()?db.queryForList("select * from ewb_field_task t where t.owner_name=? and (lower(t.assigned_to)=lower(?) or exists(select 1 from ewb_project_manager p where p.owner_name=t.owner_name and p.project_name=t.project_name and p.member_name=?)) order by t.updated_at desc",a.owner(),a.username(),a.username().toLowerCase(Locale.ROOT)):db.queryForList("select * from ewb_field_task where owner_name=? and lower(assigned_to)=lower(?) order by updated_at desc",a.owner(),a.username()));}
  private static List<Map<String,Object>> lowerKeys(List<Map<String,Object>> rows){return rows.stream().map(r->{Map<String,Object> m=new LinkedHashMap<>();r.forEach((k,v)->m.put(k.toLowerCase(Locale.ROOT),v));return m;}).toList();}
  private Map<String,Object> task(Actor a,String id){
    var rows=db.queryForList("select * from ewb_field_task where owner_name=? and id=?",a.owner(),id);
    if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");
    var r=lowerKeys(rows).getFirst();if(!manages(a,String.valueOf(r.get("project_name")))&&!a.username().equalsIgnoreCase(String.valueOf(r.get("assigned_to"))))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");return r;
  }
  public void requireEditableNameplateTask(Actor a,String id){
    var r=task(a,id);
    if(!a.username().equalsIgnoreCase(String.valueOf(r.get("assigned_to")))||!Set.of("ASSIGNED","IN_PROGRESS","RETURNED").contains(r.get("state"))||!Set.of("MOTOR","TRANSFORMER","PANEL","PROTECTION").contains(r.get("task_type")))throw denied();
  }
  public record Create(String project,String title,String equipmentTag,String type,String assignee,String priority,String dueDate,String instructions){}
  public record Change(int revision,String action,JsonNode data,String note){}
  @Transactional public Map<String,Object> create(Actor a,Create c){
    manager(a);if(c==null)throw bad("Task required");
    String project=clean(c.project(),160,true),title=clean(c.title(),160,true),tag=clean(c.equipmentTag(),120,true),type=clean(c.type(),32,true),assignee=clean(c.assignee(),255,true),priority=clean(c.priority(),16,true),due=clean(c.dueDate(),10,false),instructions=clean(c.instructions(),12000,true);
    requireProject(a,project);
    if(!TEMPLATES.containsKey(type)||!Set.of("NORMAL","HIGH","URGENT").contains(priority))throw bad("Unsupported template or priority");
    if(!due.isEmpty())try{LocalDate.parse(due);}catch(Exception e){throw bad("Invalid due date");}
    Actor assigned=actor(assignee);if(!assigned.owner().equals(a.owner()))throw denied();
    requireSpace(a,instructions,instructions);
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
    if(data.has("quantity")&&!data.get("quantity").asText().isBlank())positive(data,"quantity",false);
    if(data.has("requiredBy")&&!data.get("requiredBy").asText().isBlank())try{LocalDate.parse(data.get("requiredBy").asText());}catch(Exception e){throw bad("Invalid required-by date");}
    for(String k:List.of("phase","parallelSets"))if(data.has(k)&&!data.get(k).asText().isBlank())positive(data,k,true);
    if(data.has("phase")&&!data.get("phase").asText().isBlank()&&!Set.of("1","3").contains(data.get("phase").asText()))throw bad("Phase must be 1 or 3");
    String value=encode(data);if(value.length()>48000)throw bad("Survey too large");return value;
  }
  /** Work needs a second person to review it, unless the owner is the only one in the company. */
  private boolean reviewsOwnWork(Actor a){return a.ownerAccount()&&!enterprise.hasActiveMembers(a.owner());}
  @Transactional public Map<String,Object> change(Actor a,String id,Change c){
    if(c==null)throw bad("Change required");
    var r=task(a,id);int rev=((Number)r.get("revision")).intValue();if(c.revision()!=rev)throw conflict();
    String state=String.valueOf(r.get("state")),action=clean(c.action(),24,true),next,submission=String.valueOf(r.get("submission")),note=String.valueOf(r.get("review_note")),assignedTo=String.valueOf(r.get("assigned_to")),due=String.valueOf(r.get("due_date")),priority=String.valueOf(r.get("priority"));
    boolean assignee=a.username().equalsIgnoreCase(String.valueOf(r.get("assigned_to")));
    switch(action){
      case "START" -> {if(!assignee||!Set.of("ASSIGNED","RETURNED").contains(state))throw denied();next="IN_PROGRESS";}
      case "SAVE","SUBMIT" -> {if(!assignee||!Set.of("ASSIGNED","IN_PROGRESS","RETURNED").contains(state))throw denied();submission=validate(String.valueOf(r.get("task_type")),c.data(),"SUBMIT".equals(action));next="SUBMIT".equals(action)?"SUBMITTED":"IN_PROGRESS";}
      case "RETURN","ACCEPT" -> {requireProject(a,String.valueOf(r.get("project_name")));boolean alone=assignee&&reviewsOwnWork(a);if(assignee&&!alone)throw denied();if(!"SUBMITTED".equals(state))throw conflict();note=clean(c.note(),11900,true);if(alone)note="Self-reviewed, no second person: "+note;next="ACCEPT".equals(action)?"ACCEPTED":"RETURNED";}
      case "CANCEL" -> {requireProject(a,String.valueOf(r.get("project_name")));if(Set.of("ACCEPTED","CANCELLED").contains(state))throw conflict();note=clean(c.note(),12000,true);next="CANCELLED";}
      case "REASSIGN" -> {requireProject(a,String.valueOf(r.get("project_name")));if(!Set.of("ASSIGNED","IN_PROGRESS","RETURNED").contains(state))throw conflict();if(c.data()==null||!c.data().isObject())throw bad("New assignee required");Actor target=actor(clean(c.data().path("assignee").asText(),255,true));if(!a.owner().equals(target.owner()))throw denied();if(target.username().equalsIgnoreCase(assignedTo))throw bad("Choose a different assignee");assignedTo=target.username();note=clean(c.note(),12000,true);next="ASSIGNED";}
      case "RESCHEDULE" -> {requireProject(a,String.valueOf(r.get("project_name")));if(Set.of("ACCEPTED","CANCELLED").contains(state))throw conflict();if(c.data()==null||!c.data().isObject())throw bad("Schedule required");due=clean(c.data().path("dueDate").asText(),10,false);if(!due.isEmpty())try{LocalDate.parse(due);}catch(Exception e){throw bad("Invalid due date");}priority=clean(c.data().path("priority").asText(),16,true);if(!Set.of("NORMAL","HIGH","URGENT").contains(priority))throw bad("Invalid priority");clean(c.note(),12000,true);next=state;}
      default -> throw bad("Unsupported transition");
    }
    // The history keeps a full copy of the job at every step.
    requireSpace(a,submission,submission,note,note,String.valueOf(r.get("instructions")));
    int changed=db.update("update ewb_field_task set state=?,revision=?,submission=?,review_note=?,assigned_to=?,due_date=?,priority=?,updated_at=? where id=? and owner_name=? and revision=?",next,rev+1,submission,note,assignedTo,due,priority,Instant.now().toString(),id,a.owner(),rev);
    if(changed!=1)throw conflict();
    var result=task(a,id);var snapshot=new LinkedHashMap<>(result);if("RESCHEDULE".equals(action))snapshot.put("scheduleReason",c.note().trim());event(a,id,rev+1,action,snapshot);return result;
  }
  public List<Map<String,Object>> activity(Actor a){
    String where="t.owner_name=?";
    List<Object> args=new ArrayList<>();args.add(a.owner());
    if(!a.ownerAccount()){
      where+=" and (lower(t.assigned_to)=lower(?)";args.add(a.username());
      if(a.manager()){where+=" or exists(select 1 from ewb_project_manager p where p.owner_name=t.owner_name and p.project_name=t.project_name and p.member_name=?)";args.add(a.username().toLowerCase(Locale.ROOT));}
      where+=")";
    }
    String sql="select x.task_id,x.actor,x.kind,x.occurred_at,t.title,t.project_name,t.equipment_tag from (select task_id,actor,action_name as kind,occurred_at from ewb_field_event union all select task_id,actor,kind,occurred_at from ewb_field_message) x join ewb_field_task t on t.id=x.task_id where "+where+" order by x.occurred_at desc,x.task_id limit 100";
    return lowerKeys(db.queryForList(sql,args.toArray()));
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
    requireSpace(a,body);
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
    requireSpace(a,encoded,String.valueOf(r.get("submission")),String.valueOf(r.get("instructions")));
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
  private static final Set<String> ASSET_TYPES=Set.of("TRANSFORMER","MOTOR","FEEDER","PROTECTION","PANEL");
  public Map<String,Object> lookupAsset(Actor a,String id){
    try{UUID.fromString(id);}catch(Exception e){throw bad("Invalid asset identifier");}
    // Only records the caller may see are candidates; never disclose an entire project to a worker.
    var visible=list(a);var records=new ArrayList<Map<String,Object>>();
    String project="",tag="";
    for(var r:visible){
      String p=String.valueOf(r.get("project_name")),k=String.valueOf(r.get("equipment_tag")).toUpperCase(Locale.ROOT);
      if(!"ACCEPTED".equals(r.get("state"))||!ASSET_TYPES.contains(String.valueOf(r.get("task_type")))||!id.equals(assetId(a.owner(),p,k)))continue;
      project=p;tag=k;
      records.add(Map.of("taskId",r.get("id"),"revision",r.get("revision"),"type",r.get("task_type"),"survey",decode(String.valueOf(r.get("submission")))));
    }
    if(records.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Asset not found or no authorized accepted record");
    return Map.of("assetId",id,"project",project,"equipmentTag",tag,"records",records,"status",records.size()>1?"MULTIPLE_RECORDS_REVIEW_REQUIRED":"VISIBLE_ACCEPTED_FIELD_DATA","warning","Only authorized records are shown; not engineering approval or proof of equipment identity.");
  }
  public Map<String,Object> assets(Actor a,String project){
    project=clean(project,160,true);requireProject(a,project);
    var rows=lowerKeys(db.queryForList("select * from ewb_field_task where owner_name=? and project_name=? and state='ACCEPTED' order by equipment_tag,id",a.owner(),project));
    Map<String,List<Map<String,Object>>> groups=new LinkedHashMap<>();
    for(var r:rows){String tag=String.valueOf(r.get("equipment_tag"));String type=String.valueOf(r.get("task_type"));if(!Set.of("TRANSFORMER","MOTOR","FEEDER","PROTECTION","PANEL").contains(type))continue;
      groups.computeIfAbsent(tag.toUpperCase(Locale.ROOT),k->new ArrayList<>()).add(Map.of("taskId",r.get("id"),"revision",r.get("revision"),"equipmentTag",tag,"type",type,"survey",decode(String.valueOf(r.get("submission"))),"evidence",evidence(a,String.valueOf(r.get("id")))));
    }
    var assets=new ArrayList<Map<String,Object>>();
    for(var entry:groups.entrySet()){var records=entry.getValue();boolean conflict=records.size()>1;assets.add(Map.of("assetId",assetId(a.owner(),project,entry.getKey()),"equipmentTag",entry.getKey(),"records",records,"status",conflict?"MULTIPLE_RECORDS_REVIEW_REQUIRED":"FIELD_DATA_ACCEPTED_NOT_ENGINEERING_APPROVED"));}
    return Map.of("project",project,"assets",assets,"warning","Derived asset register; duplicate equipment records are never automatically merged.");
  }
  private static String assetId(String owner,String project,String tag){
    return UUID.nameUUIDFromBytes(("ewb-asset-v1:"+owner.length()+":"+owner+":"+project.length()+":"+project+":"+tag).getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
  }
  public Map<String,Object> engineeringReadiness(Actor a,String project){
    project=clean(project,160,true);requireProject(a,project);
    var register=assets(a,project);
    @SuppressWarnings("unchecked") var groups=(List<Map<String,Object>>)register.get("assets");
    var tags=new LinkedHashSet<String>();for(var g:groups)tags.add(String.valueOf(g.get("equipmentTag")));
    var findings=new ArrayList<Map<String,String>>();
    var candidateEdges=new ArrayList<Map<String,String>>();
    var edgeKeys=new LinkedHashSet<List<String>>();
    var adjacency=new LinkedHashMap<String,Set<String>>();for(String tag:tags)adjacency.put(tag,new LinkedHashSet<>());
    if(groups.isEmpty())findings.add(Map.of("severity","BLOCKER","tag","PROJECT","message","No accepted equipment surveys"));
    for(var g:groups){
      String tag=String.valueOf(g.get("equipmentTag"));
      @SuppressWarnings("unchecked") var records=(List<Map<String,Object>>)g.get("records");
      if(records.size()!=1){findings.add(Map.of("severity","BLOCKER","tag",tag,"message","Duplicate accepted surveys; resolve identity and values before mapping"));continue;}
      var record=records.getFirst();var data=(JsonNode)record.get("survey");
      for(String key:List.of("upstreamTag","downstreamTag")){
        if(!data.has(key))continue;
        String target=data.path(key).asText().trim().toUpperCase(Locale.ROOT);
        if(target.isEmpty()){findings.add(Map.of("severity","BLOCKER","tag",tag,"message","Missing "+key));continue;}
        if(target.equals(tag)){findings.add(Map.of("severity","BLOCKER","tag",tag,"message","Self-referencing connectivity"));continue;}
        if(!tags.contains(target)){findings.add(Map.of("severity","REVIEW","tag",tag,"message","Referenced tag "+target+" is not in accepted equipment register; verify source or missing survey"));continue;}
        String from="upstreamTag".equals(key)?target:tag,to="upstreamTag".equals(key)?tag:target;
        if(edgeKeys.add(List.of(from,to)))candidateEdges.add(Map.of("fromTag",from,"toTag",to,"status","SURVEY_REFERENCE_ONLY"));
        adjacency.get(from).add(to);
      }
      if("MOTOR".equals(record.get("type")))findings.add(Map.of("severity","REVIEW","tag",tag,"message","Nameplate FLA is not necessarily the applicable code table FLC. Confirm motor duty and protection factors."));
      if("TRANSFORMER".equals(record.get("type")))findings.add(Map.of("severity","REVIEW","tag",tag,"message","Verify winding connection, primary source impedance, phase arrangement and equipment grounding."));
    }
    // Detect directed cycles without attempting to infer a radial/meshed engineering model.
    Map<String,Integer> indegree=new LinkedHashMap<>();for(String tag:tags)indegree.put(tag,0);
    adjacency.values().forEach(targets->targets.forEach(to->indegree.put(to,indegree.get(to)+1)));
    var queue=new ArrayDeque<String>();indegree.forEach((k,v)->{if(v==0)queue.add(k);});
    int processed=0;while(!queue.isEmpty()){String tag=queue.remove();processed++;for(String to:adjacency.get(tag)){int n=indegree.get(to)-1;indegree.put(to,n);if(n==0)queue.add(to);}}
    if(processed<tags.size())findings.add(Map.of("severity","BLOCKER","tag","PROJECT","message","Directed connection cycle; review topology before constructing a radial model"));
    findings.add(Map.of("severity","REVIEW","tag","PROJECT","message","Verify sources, terminal-level connections, units, phase assignment, installation conditions and engineering software mapping independently."));
    long blockers=findings.stream().filter(x->"BLOCKER".equals(x.get("severity"))).count();
    return Map.of("schema","ewb.engineering-readiness.v1","project",project,"assetCount",groups.size(),"candidateEdges",candidateEdges,"findings",findings,"blockers",blockers,"status",blockers>0?"REVIEW_BLOCKED":"MANUAL_REVIEW_REQUIRED","warning","Preliminary survey diagnostics only. No native ETAP file, electrical validation or engineering approval.");
  }
  public record DesignSave(String project,String design,int baseRevision,String note,JsonNode model){}
  public List<Map<String,Object>> designRevisions(Actor a,String project,String design){
    project=clean(project,160,true);design=clean(design,120,false);requireProject(a,project);
    String cols="select design_name,revision,author_name,change_note,model_sha256,created_at from ewb_design_revision where owner_name=? and project_name=?";
    return lowerKeys(design.isEmpty()?db.queryForList(cols+" order by design_name,revision desc",a.owner(),project):db.queryForList(cols+" and design_name=? order by revision desc",a.owner(),project,design));
  }
  public Map<String,Object> designRevision(Actor a,String project,String design,int revision){
    project=clean(project,160,true);design=clean(design,120,true);requireProject(a,project);
    if(revision<1)throw bad("Revision required");
    var rows=lowerKeys(db.queryForList("select design_name,revision,author_name,change_note,model_json,model_sha256,created_at from ewb_design_revision where owner_name=? and project_name=? and design_name=? and revision=?",a.owner(),project,design,revision));
    if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Design revision not found");
    var result=new LinkedHashMap<>(rows.getFirst());result.put("model",decode(String.valueOf(result.remove("model_json"))));result.put("status","UNVERIFIED_ADVISORY");return result;
  }
  private String validateDesign(JsonNode model){
    if(model==null||!model.isObject()||model.path("schema").asInt(-1)!=1||!model.path("nodes").isArray())throw bad("Unsupported advisory model");
    JsonNode nodes=model.get("nodes");if(nodes.isEmpty()||nodes.size()>200)throw bad("Use 1–200 components");
    var ids=new HashSet<String>();var parents=new HashMap<String,String>();var types=new HashMap<String,String>();String root=null;
    for(JsonNode n:nodes){
      if(!n.isObject()||!n.path("id").isTextual()||!n.path("label").isTextual()||!n.path("type").isTextual()||!n.has("parent"))throw bad("Invalid component");
      String id=clean(n.path("id").asText(),120,true),type=n.path("type").asText();clean(n.path("label").asText(),160,true);
      if(!id.equals(n.path("id").asText())||!ids.add(id)||!Set.of("source","transformer","bus","feeder","motor","load","protection").contains(type))throw bad("Duplicate or invalid component");
      types.put(id,type);
      if(n.get("parent").isNull()){if(root!=null||!"source".equals(type))throw bad("Exactly one source root required");root=id;}
      else{if(!n.get("parent").isTextual()||"source".equals(type))throw bad("Invalid parent");parents.put(id,n.get("parent").asText());}
    }
    if(root==null)throw bad("Source root required");
    for(var p:parents.entrySet()){if(!ids.contains(p.getValue())||Set.of("motor","load").contains(types.get(p.getValue())))throw bad("Invalid parent");}
    for(String id:ids){var seen=new HashSet<String>();String current=id;while(!current.equals(root)){if(!seen.add(current)||!parents.containsKey(current))throw bad("Cycle or disconnected component");current=parents.get(current);}}
    var cleanModel=json.createObjectNode();cleanModel.put("schema",1);cleanModel.put("verification","UNVERIFIED_ADVISORY");cleanModel.set("nodes",nodes);
    String encoded=encode(cleanModel);if(encoded.length()>300000)throw bad("Model too large");return encoded;
  }
  @Transactional public Map<String,Object> saveDesign(Actor a,DesignSave request){
    if(request==null)throw bad("Design required");String project=clean(request.project(),160,true),design=clean(request.design(),120,true),note=clean(request.note(),4000,true);requireProject(a,project);
    String model=validateDesign(request.model());Integer latest=db.queryForObject("select coalesce(max(revision),0) from ewb_design_revision where owner_name=? and project_name=? and design_name=?",Integer.class,a.owner(),project,design);
    if(latest==null||latest!=request.baseRevision())throw conflict();
    requireSpace(a,model,note);
    String digest;try{digest=HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(model.getBytes(java.nio.charset.StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}
    int rev=latest+1;try{db.update("insert into ewb_design_revision(owner_name,project_name,design_name,revision,author_name,change_note,model_json,model_sha256,created_at) values(?,?,?,?,?,?,?,?,?)",a.owner(),project,design,rev,a.username(),note,model,digest,Instant.now().toString());}catch(org.springframework.dao.DuplicateKeyException e){throw conflict();}
    return designRevision(a,project,design,rev);
  }
  public record DesignDelete(String project,String design){}
  /** The owner can remove a saved design and all its revisions, which is also how a full company makes room. */
  @Transactional public Map<String,Object> deleteDesign(Actor a,DesignDelete request){
    if(!a.ownerAccount())throw denied();if(request==null)throw bad("Design required");
    String project=clean(request.project(),160,true),design=clean(request.design(),120,true);
    int removed=db.update("delete from ewb_design_revision where owner_name=? and project_name=? and design_name=?",a.owner(),project,design);
    if(removed==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Design not found");
    return Map.of("removed",removed);
  }
  private static final Set<String> REGISTER_TYPES=Set.of("MATERIAL_REQUEST","COMPETENCY_RECORD","MAINTENANCE","COMMISSIONING","INSTALLATION","DRAWING");
  private static final Map<String,Set<String>> OP_TRANSITIONS=Map.of(
    "MATERIAL_REQUEST:REVIEWED",Set.of("ORDER_RECORDED","CLOSED"),
    "MATERIAL_REQUEST:ORDER_RECORDED",Set.of("RECEIPT_RECORDED","CLOSED"),
    "MATERIAL_REQUEST:RECEIPT_RECORDED",Set.of("CLOSED"),
    "MAINTENANCE:REVIEWED",Set.of("FOLLOW_UP_REQUIRED","CLOSED"),
    "MAINTENANCE:FOLLOW_UP_REQUIRED",Set.of("FOLLOW_UP_RECORDED","CLOSED"),
    "MAINTENANCE:FOLLOW_UP_RECORDED",Set.of("CLOSED"));
  private List<Map<String,Object>> operationalHistory(String id){return lowerKeys(db.queryForList("select revision,actor,status,note,reference_code,occurred_at from ewb_operational_event where task_id=? order by revision",id));}
  public Map<String,Object> operationalRegister(Actor a,String project,String type){
    project=clean(project,160,true);type=clean(type,32,true);if(!REGISTER_TYPES.contains(type))throw bad("Unsupported register");
    boolean projectManager=manages(a,project);
    // Workforce logbook is personal for workers; manager view is restricted to their project.
    var rows=lowerKeys(projectManager?db.queryForList("select * from ewb_field_task where owner_name=? and project_name=? and task_type=? and state='ACCEPTED' order by equipment_tag,id",a.owner(),project,type):db.queryForList("select * from ewb_field_task where owner_name=? and project_name=? and task_type=? and state='ACCEPTED' and lower(assigned_to)=lower(?) order by equipment_tag,id",a.owner(),project,type,a.username()));
    var records=new ArrayList<Map<String,Object>>();
    for(var r:rows){
      String id=String.valueOf(r.get("id"));int revision=((Number)r.get("revision")).intValue();
      var reviews=lowerKeys(db.queryForList("select actor,occurred_at from ewb_field_event where task_id=? and revision=? and action_name='ACCEPT'",id,revision));
      var history=operationalHistory(id);var record=new LinkedHashMap<String,Object>();
      record.put("taskId",id);record.put("taskRevision",revision);record.put("equipmentTag",r.get("equipment_tag"));record.put("title",r.get("title"));record.put("worker",r.get("assigned_to"));record.put("survey",decode(String.valueOf(r.get("submission"))));record.put("reviewNote",r.get("review_note"));record.put("reviewer",reviews.isEmpty()?"UNKNOWN":reviews.getFirst().get("actor"));record.put("reviewedAt",reviews.isEmpty()?"UNKNOWN":reviews.getFirst().get("occurred_at"));
      record.put("history",history);String status=history.isEmpty()?"REVIEWED":String.valueOf(history.getLast().get("status"));record.put("status",status);record.put("operationalRevision",history.size());record.put("allowedActions",projectManager?OP_TRANSITIONS.getOrDefault(type+":"+status,Set.of()):Set.of());records.add(record);
    }
    return Map.of("schema","ewb.operational-register.v1","project",project,"type",type,"records",records,"warning","Internal operational record only. Acceptance is not an official apprenticeship sign-off, purchasing approval, safe-to-energize authorization or engineering approval.");
  }
  public record OperationalUpdate(int revision,String status,String note,String reference){}
  @Transactional public Map<String,Object> operationalUpdate(Actor a,String id,OperationalUpdate update){
    if(update==null)throw bad("Update required");var r=task(a,id);requireProject(a,String.valueOf(r.get("project_name")));if(!"ACCEPTED".equals(r.get("state")))throw conflict();
    String type=String.valueOf(r.get("task_type")),next=clean(update.status(),24,true),note=clean(update.note(),4000,true),reference=clean(update.reference(),160,true);
    var history=operationalHistory(id);String current=history.isEmpty()?"REVIEWED":String.valueOf(history.getLast().get("status"));int rev=history.size();
    if(update.revision()!=rev||!OP_TRANSITIONS.getOrDefault(type+":"+current,Set.of()).contains(next))throw conflict();
    requireSpace(a,note);
    try{db.update("insert into ewb_operational_event(task_id,revision,actor,status,note,reference_code,occurred_at) values(?,?,?,?,?,?,?)",id,rev+1,a.username(),next,note,reference,Instant.now().toString());}catch(org.springframework.dao.DuplicateKeyException e){throw conflict();}
    return Map.of("taskId",id,"status",next,"revision",rev+1);
  }
  public Map<String,Object> projectReport(Actor a,String project){
    project=clean(project,160,true);requireProject(a,project);
    var rows=lowerKeys(db.queryForList("select id,title,equipment_tag,task_type,assigned_to,priority,due_date,state,revision,updated_at from ewb_field_task where owner_name=? and project_name=? order by due_date,id",a.owner(),project));
    var counts=new LinkedHashMap<String,Long>();for(String state:List.of("ASSIGNED","IN_PROGRESS","SUBMITTED","RETURNED","ACCEPTED","CANCELLED"))counts.put(state,0L);
    for(var r:rows)counts.merge(String.valueOf(r.get("state")),1L,Long::sum);
    return Map.of("schema","ewb.project-status.v1","project",project,"generatedAt",Instant.now().toString(),"counts",counts,"assignments",rows,"warning","Operational status only; acceptance is not engineering approval. Contains internal assignment metadata; do not distribute outside authorized personnel.");
  }
  private static final Map<String,String> ENGINEERING_UNITS=Map.ofEntries(
    Map.entry("primaryV","V"),Map.entry("secondaryV","V"),Map.entry("voltageV","V"),Map.entry("kva","kVA"),Map.entry("impedancePercent","%"),Map.entry("hp","hp"),Map.entry("flaA","A_nameplate"),Map.entry("ratedA","A"),Map.entry("busA","A"),Map.entry("sccrKA","kA"),Map.entry("interruptingKA","kA"),Map.entry("lengthM","m"),Map.entry("parallelSets","count"),Map.entry("phase","count"),Map.entry("serviceFactor","ratio"));
  public Map<String,Object> engineeringHandoff(Actor a,String project){
    project=clean(project,160,true);requireProject(a,project);
    var register=assets(a,project);
    @SuppressWarnings("unchecked") var groups=(List<Map<String,Object>>)register.get("assets");
    var rows=new ArrayList<Map<String,Object>>();var conflicts=new ArrayList<String>();
    for(var group:groups){
      String tag=String.valueOf(group.get("equipmentTag"));
      @SuppressWarnings("unchecked") var records=(List<Map<String,Object>>)group.get("records");
      if(records.size()!=1){conflicts.add(tag);continue;}
      var record=records.getFirst();var survey=(JsonNode)record.get("survey");
      var fields=new TreeMap<String,Object>();
      survey.fields().forEachRemaining(e->{String key=e.getKey();if("evidence".equals(key))return;String raw=e.getValue().asText();String unit=ENGINEERING_UNITS.getOrDefault(key,"text");var value=new LinkedHashMap<String,Object>();value.put("value",raw);value.put("unit",unit);if(ENGINEERING_UNITS.containsKey(key)&&!raw.isBlank()){try{var n=new java.math.BigDecimal(raw);if(n.signum()>0&&Double.isFinite(n.doubleValue()))value.put("numericValue",n);}catch(NumberFormatException ignored){}}fields.put(key,value);});
      rows.add(Map.of("assetId",group.get("assetId"),"equipmentTag",tag,"type",record.get("type"),"taskId",record.get("taskId"),"revision",record.get("revision"),"fields",fields,"status","MAPPING_CANDIDATE_UNVERIFIED"));
    }
    return Map.of("schema","ewb.engineering-handoff.v1","project",project,"generatedAt",Instant.now().toString(),"records",rows,"excludedDuplicateTags",conflicts,"readiness",engineeringReadiness(a,project),"warning","Neutral mapping worksheet; no native ETAP DataX compatibility. Confirm source values, voltage bases, terminal connectivity, motor FLC and all software-specific field mappings. Free-text fields may contain site information.");
  }
  public Map<String,Object> exchange(Actor a,String project){
    project=clean(project,160,true);requireProject(a,project);
    var rows=lowerKeys(db.queryForList("select * from ewb_field_task where owner_name=? and project_name=? and state='ACCEPTED' order by equipment_tag,id",a.owner(),project));
    var records=new ArrayList<Map<String,Object>>();
    for(var r:rows){if(!ASSET_TYPES.contains(String.valueOf(r.get("task_type"))))continue;records.add(Map.of("taskId",r.get("id"),"revision",r.get("revision"),"equipmentTag",r.get("equipment_tag"),"assetId",assetId(a.owner(),project,String.valueOf(r.get("equipment_tag")).toUpperCase(Locale.ROOT)),"type",r.get("task_type"),"survey",decode(String.valueOf(r.get("submission"))),"reviewNote",r.get("review_note"),"evidence",evidence(a,String.valueOf(r.get("id"))),"status","FIELD_DATA_ACCEPTED_NOT_ENGINEERING_APPROVED"));}
    return Map.of("schema","ewb.field-exchange.v1","project",project,"exportedAt",Instant.now().toString(),"records",records,"warning","Neutral accepted equipment survey exchange only; excludes workforce, maintenance and material records. Not an ETAP DataX format or engineering-approved model.");
  }
}
