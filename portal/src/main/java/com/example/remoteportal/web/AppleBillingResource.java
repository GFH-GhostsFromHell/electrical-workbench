package com.example.remoteportal.web;

import com.example.remoteportal.service.AppleBillingSandboxService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.util.*;

@RestController
public class AppleBillingResource {
    private final ObjectProvider<AppleBillingSandboxService> services;
    public AppleBillingResource(ObjectProvider<AppleBillingSandboxService> services){this.services=services;}
    private AppleBillingSandboxService service(){
        var service=services.getIfAvailable();
        if(service==null)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Apple purchases disabled");
        return service;
    }
    @GetMapping("/api/client/apple-billing/options")
    public Map<String,Object> options(Principal principal){
        var service=services.getIfAvailable();
        return service==null?Map.of("enabled",false,"testOnly",true):service.options(principal.getName());
    }
    public record Reserve(UUID attemptId){}
    public record Receipt(String signedTransaction){}
    public record Notification(String signedPayload){}
    @PostMapping(value="/api/client/apple-billing/reserve",headers="X-Workbench-Apple=1")
    public Map<String,Object> reserve(Principal principal,@RequestBody Reserve body){
        if(body==null||body.attemptId()==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try{return service().reserve(principal.getName(),body.attemptId());}
        catch(IllegalArgumentException|IllegalStateException rejected){throw new ResponseStatusException(HttpStatus.CONFLICT,"Apple purchase reservation unavailable");}
    }
    @PostMapping(value="/api/client/apple-billing/verify",headers="X-Workbench-Apple=1")
    public Map<String,Object> verify(Principal principal,@RequestBody Receipt body){
        if(body==null||body.signedTransaction()==null||body.signedTransaction().length()>65536)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try{return service().verify(principal.getName(),body.signedTransaction());}
        catch(IllegalArgumentException|IllegalStateException rejected){throw new ResponseStatusException(HttpStatus.CONFLICT,"Apple purchase verification unavailable");}
    }
    @PostMapping("/api/public/apple-billing/notifications")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void receive(@RequestBody Notification body){
        if(body==null||body.signedPayload()==null||body.signedPayload().length()>131072)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try{service().notification(body.signedPayload());}
        catch(IllegalArgumentException rejected){throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
        catch(IllegalStateException retry){throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);}
    }
}
