package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.service.RevitRouteDraftPlanner;
import java.security.Principal;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Offline draft payload only: opt-in, Tier 4, no storage and no Autodesk work item. */
@RestController
@ConditionalOnProperty(name="ewb.installation.revit-draft.enabled",havingValue="true")
public final class RevitRouteDraftController {
    private final ClientAccountStore accounts;
    public RevitRouteDraftController(ClientAccountStore accounts){this.accounts=accounts;}

    private boolean permitted(Principal principal){
        if(principal==null)return false;
        try {
            if(!"TIER_4".equals(accounts.tier(principal.getName())))return false;
            Map<String,Object> account=accounts.get(principal.getName());
            return Boolean.TRUE.equals(account.get("enabled"))&&"TIER_4".equals(account.get("subscriptionTier"));
        } catch(RuntimeException unavailable){return false;}
    }

    @PostMapping(value="/api/installation-route/revit-draft",consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<RevitRouteDraftPlanner.Result> draft(Principal principal,
            @RequestBody RevitRouteDraftPlanner.BankRequest request){
        if(!permitted(principal))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Tier 4 Business / Enterprise required.");
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(RevitRouteDraftPlanner.plan(request));
        } catch(IllegalArgumentException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,invalid.getMessage());
        }
    }
}
