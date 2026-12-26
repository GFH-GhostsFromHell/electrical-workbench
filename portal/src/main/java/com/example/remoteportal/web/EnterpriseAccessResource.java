package com.example.remoteportal.web;

import com.example.remoteportal.service.CompanyRecordRetention;
import com.example.remoteportal.service.FieldOperationsService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.time.LocalDate;
import java.util.*;

/** Tells every app which business pages to offer the signed-in person. The pages still check access themselves. */
@RestController
public class EnterpriseAccessResource {
  private final FieldOperationsService field;
  private final CompanyRecordRetention retention;
  @Value("${app.enterprise.field.beta-owners:}") private String betaOwners="";
  public EnterpriseAccessResource(FieldOperationsService field,CompanyRecordRetention retention){this.field=field;this.retention=retention;}

  @GetMapping("/api/enterprise/access")
  public ResponseEntity<Map<String,Object>> access(Principal principal){
    boolean operations=false,designer=false;
    try{var a=field.actor(principal.getName());operations=FieldOperationsResource.allowedBetaOwner(a.owner(),betaOwners);designer=a.manager();}
    catch(ResponseStatusException e){if(e.getStatusCode()!=HttpStatus.FORBIDDEN)throw e;}
    Map<String,Object> answer=new LinkedHashMap<>();
    answer.put("fieldOperations",operations);answer.put("systemDesigner",designer);
    answer.put("recordsDeletedOn",retention.deletionDate(principal.getName()).map(LocalDate::toString).orElse(null));
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(answer);
  }
}
