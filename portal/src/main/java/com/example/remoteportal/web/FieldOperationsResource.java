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
  private FieldOperationsService.Actor actor(Principal p){return service.actor(p==null?null:p.getName());}
  @GetMapping("/api/enterprise/field/context") public Map<String,Object> context(Principal p){return service.context(actor(p));}
  @GetMapping("/api/enterprise/field/project-access") public List<Map<String,Object>> projectAccess(Principal p){return service.projectAccess(actor(p));}
  @PostMapping("/api/enterprise/field/project-access") public List<Map<String,Object>> projectAccess(Principal p,@RequestBody FieldOperationsService.ProjectAccess request){return service.projectAccess(actor(p),request);}
  @GetMapping(value="/enterprise-field-demo.html",produces=MediaType.TEXT_HTML_VALUE) public ResponseEntity<ClassPathResource> demo(Principal p){actor(p);return page("enterprise-field-demo.html");}
  @GetMapping("/api/enterprise/field/tasks") public List<Map<String,Object>> tasks(Principal p){return service.list(actor(p));}
  @PostMapping("/api/enterprise/field/tasks") public Map<String,Object> create(Principal p,@RequestBody FieldOperationsService.Create c){return service.create(actor(p),c);}
  @PostMapping("/api/enterprise/field/tasks/{id}/transition") public Map<String,Object> transition(Principal p,@PathVariable String id,@RequestBody FieldOperationsService.Change c){return service.change(actor(p),id,c);}
  @GetMapping("/api/enterprise/field/tasks/{id}/history") public List<Map<String,Object>> history(Principal p,@PathVariable String id){return service.history(actor(p),id);}
  @GetMapping("/api/enterprise/field/tasks/{id}/messages") public List<Map<String,Object>> messages(Principal p,@PathVariable String id){return service.messages(actor(p),id);}
  @PostMapping("/api/enterprise/field/tasks/{id}/messages") public Map<String,Object> message(Principal p,@PathVariable String id,@RequestBody FieldOperationsService.Message m){return service.message(actor(p),id,m);}
  @GetMapping("/api/enterprise/field/tasks/{id}/evidence") public List<Map<String,Object>> evidence(Principal p,@PathVariable String id){return service.evidence(actor(p),id);}
  @PostMapping("/api/enterprise/field/tasks/{id}/evidence") public Map<String,Object> upload(Principal p,@PathVariable String id,@RequestBody FieldOperationsService.Upload u){return service.upload(actor(p),id,u);}
  @GetMapping("/api/enterprise/field/tasks/{id}/evidence/{eid}") public ResponseEntity<byte[]> download(Principal p,@PathVariable String id,@PathVariable String eid){var e=service.download(actor(p),id,eid);return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(e.filename(),java.nio.charset.StandardCharsets.UTF_8).build().toString()).header("X-Content-Type-Options","nosniff").cacheControl(CacheControl.noStore()).body(e.bytes());}
  @GetMapping("/api/enterprise/field/assets") public Map<String,Object> assets(Principal p,@RequestParam String project){return service.assets(actor(p),project);}
  @GetMapping("/api/enterprise/field/exchange") public Map<String,Object> exchange(Principal p,@RequestParam String project){return service.exchange(actor(p),project);}
  @GetMapping(value="/field-operations.html",produces=MediaType.TEXT_HTML_VALUE) public ResponseEntity<ClassPathResource> page(Principal p){actor(p);return page("field-operations.html");}
  @GetMapping(value="/enterprise-system-designer.html",produces=MediaType.TEXT_HTML_VALUE) public ResponseEntity<ClassPathResource> designer(Principal p){if(!actor(p).manager())throw new ResponseStatusException(HttpStatus.FORBIDDEN);return page("enterprise-system-designer.html");}
  private ResponseEntity<ClassPathResource> page(String file){return ResponseEntity.ok().contentType(MediaType.TEXT_HTML).cacheControl(CacheControl.noStore()).body(new ClassPathResource("enterprise/"+file));}
}
