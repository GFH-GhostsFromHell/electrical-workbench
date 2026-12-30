package com.example.remoteportal.web;

import com.example.remoteportal.service.PortalStore;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.Set;

/**
 * Hands out the route files of "Count symbols on a plan" only to accounts with PLAN_ROUTES (Tier 3 and up).
 * They stay among the static files so the apps can bundle them; this mapping is asked before the static ones.
 * The page itself, counting, runs and circuits are open to every signed-in account.
 */
@RestController
public class PlanRouteFilesController {
  static final Set<String> FILES=Set.of("plan-route.js","plan-route-engine.js","plan-route-3d.js","plan-route-pdf.js","plan-route-sample.js","plan-route-walk.js");
  private final PortalStore store;

  public PlanRouteFilesController(PortalStore store){this.store=store;}

  // The pattern covers every address that starts this way, so no other spelling reaches the static files.
  @GetMapping("/{file:plan-route.*}/**")
  public ResponseEntity<Resource> file(@PathVariable String file,Principal principal){
    if(!allowed(principal))return empty(HttpStatus.FORBIDDEN);
    if(!FILES.contains(file))return empty(HttpStatus.NOT_FOUND);
    return ResponseEntity.ok().contentType(MediaType.parseMediaType("text/javascript;charset=UTF-8"))
        .header(HttpHeaders.CACHE_CONTROL,"no-store").body(new ClassPathResource("static/"+file));
  }

  private boolean allowed(Principal principal){
    if(principal==null)return false;
    if(principal instanceof Authentication auth && auth.isAuthenticated()
        && auth.getAuthorities().stream().anyMatch(a->"ROLE_ADMIN".equals(a.getAuthority())))return true;
    return Boolean.TRUE.equals(store.effective(principal.getName()).get("PLAN_ROUTES"));
  }

  private static ResponseEntity<Resource> empty(HttpStatus status){
    return ResponseEntity.status(status).header(HttpHeaders.CACHE_CONTROL,"no-store").build();
  }
}
