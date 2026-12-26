package com.example.remoteportal.web;

import com.example.remoteportal.service.FieldOperationsService;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.io.IOException;
import java.util.*;

@RestController
public class FieldOperationsResource {
  private final FieldOperationsService service;
  public FieldOperationsResource(FieldOperationsService service){this.service=service;}
  @org.springframework.beans.factory.annotation.Value("${app.enterprise.field.evidence-enabled:false}") private boolean evidenceEnabled;
  @org.springframework.beans.factory.annotation.Value("${app.enterprise.field.ocr-enabled:false}") private boolean ocrEnabled;
  private final java.util.concurrent.Semaphore ocrSlots=new java.util.concurrent.Semaphore(1);
  public record OcrRequest(String base64){}
  @PostMapping("/api/enterprise/field/tasks/{id}/nameplate-ocr") public Map<String,String> nameplateOcr(Principal p,@PathVariable String id,@RequestBody OcrRequest request){
    var a=actor(p);if(!ocrEnabled)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Photo recognition is disabled for this beta");
    service.requireEditableNameplateTask(a,id);
    if(request==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Photo required");
    if(!ocrSlots.tryAcquire())throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"OCR busy; try again");
    try{String text=com.example.remoteportal.service.FieldNameplateOcr.recognize(com.example.remoteportal.service.FieldNameplateOcr.decode(request.base64()));return Map.of("text",text,"status","UNVERIFIED_OCR");}finally{ocrSlots.release();}
  }
  private void requireEvidence(){if(!evidenceEnabled)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Photo evidence is disabled pending attachment security review");}
  @GetMapping("/api/enterprise/field/csrf") public ResponseEntity<Map<String,String>> csrf(Principal p,org.springframework.security.web.csrf.CsrfToken token){if(!service.actor(p==null?null:p.getName()).manager())actor(p);return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("header",token.getHeaderName(),"token",token.getToken()));}
  @org.springframework.beans.factory.annotation.Value("${app.enterprise.field.beta-owners:}") private String betaOwners="";
  static boolean allowedBetaOwner(String owner,String configured){
    return owner!=null&&!owner.isBlank()&&Arrays.stream(Objects.toString(configured,"").split(",")).map(String::trim).filter(v->!v.isEmpty()).anyMatch(v->v.equalsIgnoreCase(owner));
  }
  private FieldOperationsService.Actor actor(Principal p){
    var a=service.actor(p==null?null:p.getName());
    if(!allowedBetaOwner(a.owner(),betaOwners))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Enterprise field beta is not enabled for this organization");
    return a;
  }
  // The system designer and its saved revisions are open to Tier 4 owners and their managers. Everything else here stays on the beta list.
  private FieldOperationsService.Actor designerActor(Principal p){
    var a=service.actor(p==null?null:p.getName());
    if(!a.manager())throw new ResponseStatusException(HttpStatus.FORBIDDEN,"The system designer needs a Tier 4 account or a manager role on one");
    return a;
  }
  @GetMapping("/api/enterprise/field/designer-access") public Map<String,Boolean> designerAccess(Principal p){var a=designerActor(p);return Map.of("designer",true,"owner",a.ownerAccount(),"fieldOperations",allowedBetaOwner(a.owner(),betaOwners));}
  @PostMapping("/api/enterprise/field/design-delete") public Map<String,Object> deleteDesign(Principal p,@RequestBody FieldOperationsService.DesignDelete request){return service.deleteDesign(designerActor(p),request);}
  @GetMapping("/api/enterprise/field/context") public Map<String,Object> context(Principal p){var result=new LinkedHashMap<>(service.context(actor(p)));result.put("evidenceEnabled",evidenceEnabled);result.put("ocrEnabled",ocrEnabled);return result;}
  @GetMapping("/api/enterprise/field/project-access") public List<Map<String,Object>> projectAccess(Principal p){return service.projectAccess(actor(p));}
  @PostMapping("/api/enterprise/field/project-access") public List<Map<String,Object>> projectAccess(Principal p,@RequestBody FieldOperationsService.ProjectAccess request){return service.projectAccess(actor(p),request);}
  @GetMapping(value="/enterprise-field-demo.html",produces=MediaType.TEXT_HTML_VALUE) public ResponseEntity<ClassPathResource> demo(Principal p){actor(p);return page("enterprise-field-demo.html");}
  @GetMapping(value="/api/enterprise/field/offline-editor",produces=MediaType.TEXT_HTML_VALUE) public ResponseEntity<ClassPathResource> offlineEditor(Principal p){actor(p);return ResponseEntity.ok().contentType(MediaType.TEXT_HTML).cacheControl(CacheControl.noStore()).header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=workbench-offline-editor.html").body(new ClassPathResource("enterprise/field-offline-editor.html"));}
  @GetMapping("/api/enterprise/field/activity") public List<Map<String,Object>> activity(Principal p){return service.activity(actor(p));}
  @GetMapping("/api/enterprise/field/tasks") public List<Map<String,Object>> tasks(Principal p){return service.list(actor(p));}
  @PostMapping("/api/enterprise/field/tasks") public Map<String,Object> create(Principal p,@RequestBody FieldOperationsService.Create c){return service.create(actor(p),c);}
  @PostMapping("/api/enterprise/field/tasks/{id}/transition") public Map<String,Object> transition(Principal p,@PathVariable String id,@RequestBody FieldOperationsService.Change c){return service.change(actor(p),id,c);}
  @GetMapping("/api/enterprise/field/tasks/{id}/history") public List<Map<String,Object>> history(Principal p,@PathVariable String id){return service.history(actor(p),id);}
  @GetMapping("/api/enterprise/field/tasks/{id}/messages") public List<Map<String,Object>> messages(Principal p,@PathVariable String id){return service.messages(actor(p),id);}
  @PostMapping("/api/enterprise/field/tasks/{id}/messages") public Map<String,Object> message(Principal p,@PathVariable String id,@RequestBody FieldOperationsService.Message m){return service.message(actor(p),id,m);}
  @GetMapping("/api/enterprise/field/tasks/{id}/evidence") public List<Map<String,Object>> evidence(Principal p,@PathVariable String id){return service.evidence(actor(p),id);}
  @PostMapping("/api/enterprise/field/tasks/{id}/evidence") public Map<String,Object> upload(Principal p,@PathVariable String id,@RequestBody FieldOperationsService.Upload u){var a=actor(p);requireEvidence();return service.upload(a,id,u);}
  @GetMapping("/api/enterprise/field/tasks/{id}/evidence/{eid}") public ResponseEntity<byte[]> download(Principal p,@PathVariable String id,@PathVariable String eid){var a=actor(p);requireEvidence();var e=service.download(a,id,eid);return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(e.filename(),java.nio.charset.StandardCharsets.UTF_8).build().toString()).header("X-Content-Type-Options","nosniff").cacheControl(CacheControl.noStore()).body(e.bytes());}
  @GetMapping("/api/enterprise/field/assets") public Map<String,Object> assets(Principal p,@RequestParam String project){return service.assets(actor(p),project);}
  @GetMapping("/api/enterprise/field/asset/{id}") public Map<String,Object> lookupAsset(Principal p,@PathVariable String id){return service.lookupAsset(actor(p),id);}
  @GetMapping(value="/api/enterprise/field/asset/{id}/qr",produces=MediaType.IMAGE_PNG_VALUE)
  public ResponseEntity<byte[]> qr(Principal p,@PathVariable String id) throws Exception {
    service.lookupAsset(actor(p),id);
    // A QR contains an opaque identifier only. No credentials, hostname, tenant or asset data.
    var matrix=new com.google.zxing.qrcode.QRCodeWriter().encode("EWB-ASSET:"+id,com.google.zxing.BarcodeFormat.QR_CODE,320,320);
    var image=new java.awt.image.BufferedImage(matrix.getWidth(),matrix.getHeight(),java.awt.image.BufferedImage.TYPE_INT_RGB);
    for(int y=0;y<matrix.getHeight();y++)for(int x=0;x<matrix.getWidth();x++)image.setRGB(x,y,matrix.get(x,y)?0xff000000:0xffffffff);
    var out=new java.io.ByteArrayOutputStream();javax.imageio.ImageIO.write(image,"png",out);
    return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).cacheControl(CacheControl.noStore()).header("X-Content-Type-Options","nosniff").body(out.toByteArray());
  }
  @GetMapping("/api/enterprise/field/design-revisions") public List<Map<String,Object>> designRevisions(Principal p,@RequestParam String project,@RequestParam(defaultValue="") String design){return service.designRevisions(designerActor(p),project,design);}
  @GetMapping("/api/enterprise/field/design-revision") public Map<String,Object> designRevision(Principal p,@RequestParam String project,@RequestParam String design,@RequestParam int revision){return service.designRevision(designerActor(p),project,design,revision);}
  @PostMapping("/api/enterprise/field/design-revisions") public Map<String,Object> saveDesign(Principal p,@RequestBody FieldOperationsService.DesignSave request){return service.saveDesign(designerActor(p),request);}
  @GetMapping("/api/enterprise/field/operational-register") public Map<String,Object> register(Principal p,@RequestParam String project,@RequestParam String type){return service.operationalRegister(actor(p),project,type);}
  @PostMapping("/api/enterprise/field/tasks/{id}/operational-update") public Map<String,Object> operationalUpdate(Principal p,@PathVariable String id,@RequestBody FieldOperationsService.OperationalUpdate update){return service.operationalUpdate(actor(p),id,update);}
  @GetMapping("/api/enterprise/field/project-report") public Map<String,Object> projectReport(Principal p,@RequestParam String project){return service.projectReport(actor(p),project);}
  @GetMapping("/api/enterprise/field/engineering-handoff") public Map<String,Object> engineeringHandoff(Principal p,@RequestParam String project){return service.engineeringHandoff(actor(p),project);}
  @GetMapping("/api/enterprise/field/engineering-readiness") public Map<String,Object> engineeringReadiness(Principal p,@RequestParam String project){return service.engineeringReadiness(actor(p),project);}
  @GetMapping("/api/enterprise/field/exchange") public Map<String,Object> exchange(Principal p,@RequestParam String project){return service.exchange(actor(p),project);}
  @GetMapping(value="/field-operations.html",produces=MediaType.TEXT_HTML_VALUE) public ResponseEntity<ClassPathResource> page(Principal p){actor(p);return page("field-operations.html");}
  @GetMapping(value="/enterprise-system-designer.html",produces=MediaType.TEXT_HTML_VALUE) public ResponseEntity<ClassPathResource> designer(Principal p){designerActor(p);return page("enterprise-system-designer.html");}
  private ResponseEntity<ClassPathResource> page(String file){return ResponseEntity.ok().contentType(MediaType.TEXT_HTML).cacheControl(CacheControl.noStore()).body(new ClassPathResource("enterprise/"+file));}
}
