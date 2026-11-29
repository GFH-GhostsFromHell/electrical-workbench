package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.service.InstallationRoutePlanner;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.*;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@Controller
public class InstallationRouteController {
  private final ClientAccountStore accounts;
  public InstallationRouteController(ClientAccountStore accounts){this.accounts=accounts;}

  // Strict subscription gate: client flags, request payload and individual feature overrides
  // cannot grant access. Existing Tiers 1–3 and Enterprise seat rules remain unchanged.
  private boolean permitted(Principal principal){
    if(principal==null)return false;
    try{
      if(!"TIER_4".equals(accounts.tier(principal.getName())))return false;
      Map<String,Object> account=accounts.get(principal.getName());
      return Boolean.TRUE.equals(account.get("enabled"))&&"TIER_4".equals(account.get("subscriptionTier"));
    }catch(RuntimeException unavailable){return false;}
  }

  @GetMapping(value="/installation-route.html",produces=MediaType.TEXT_HTML_VALUE)
  @ResponseBody
  public ResponseEntity<String> page(Principal principal) throws IOException {
    boolean allowed=permitted(principal);
    String html;
    if(allowed){
      try(var in=new ClassPathResource("enterprise/installation-route.html").getInputStream()){
        html=new String(in.readAllBytes(),StandardCharsets.UTF_8);
      }
    }else{
      html="""
      <!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Plan conduit or cable tray routes</title><body style="font:1rem system-ui;max-width:38rem;margin:3rem auto;padding:1rem">
      <h1>Plan conduit or cable tray routes</h1><p>This tool requires a Tier 4 Business / Enterprise subscription.</p>
      <p><a href="/account.html">Account and subscription</a> · <a href="/start.html">Find a tool</a></p></body></html>
      """;
    }
    return ResponseEntity.status(allowed?HttpStatus.OK:HttpStatus.FORBIDDEN)
      .cacheControl(CacheControl.noStore()).contentType(MediaType.TEXT_HTML).body(html);
  }

  @PostMapping(value="/api/installation-route/plan",consumes=MediaType.APPLICATION_JSON_VALUE)
  @ResponseBody
  public ResponseEntity<InstallationRoutePlanner.Result> plan(Principal principal,@RequestBody InstallationRoutePlanner.Request request){
    if(!permitted(principal))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Tier 4 Business / Enterprise required.");
    try{
      return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(InstallationRoutePlanner.plan(request));
    }catch(IllegalArgumentException invalid){
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,invalid.getMessage());
    }
  }

  @PostMapping(value="/api/installation-route/package",consumes=MediaType.APPLICATION_JSON_VALUE)
  @ResponseBody
  public ResponseEntity<InstallationRoutePlanner.WorkPackage> workPackage(Principal principal,@RequestBody InstallationRoutePlanner.PackageRequest request){
    if(!permitted(principal))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Tier 4 Business / Enterprise required.");
    try{
      return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(InstallationRoutePlanner.workPackage(request));
    }catch(IllegalArgumentException invalid){
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,invalid.getMessage());
    }
  }
}
