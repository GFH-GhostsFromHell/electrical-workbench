package com.example.remoteportal.web;

import com.example.remoteportal.service.PlayBillingSandboxService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/client/play-billing")
public class PlayBillingResource {
    private final ObjectProvider<PlayBillingSandboxService> services;
    public PlayBillingResource(ObjectProvider<PlayBillingSandboxService> services){this.services=services;}
    @GetMapping("/options")
    public Map<String,Object> options(Principal principal){
        var service=services.getIfAvailable();
        return service==null?Map.of("enabled",false,"testOnly",true):service.options(principal.getName());
    }
    public record Start(UUID attemptId){}
    public record Purchase(String token){}
    @PostMapping(value="/reserve",headers="X-Workbench-Play=1")
    public Map<String,Object> reserve(Principal principal,@RequestBody Start request){
        if(request==null||request.attemptId()==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try{return service().reserve(principal.getName(),request.attemptId());}
        catch(IllegalStateException | IllegalArgumentException rejected){throw new ResponseStatusException(HttpStatus.CONFLICT,"Purchase reservation unavailable");}
    }
    @PostMapping(value="/verify",headers="X-Workbench-Play=1")
    public Map<String,Object> verify(Principal principal,@RequestBody Purchase request){
        if(request==null||request.token()==null||!request.token().matches("[A-Za-z0-9._~-]{10,4096}"))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try{return service().verify(principal.getName(),request.token());}
        catch(IllegalStateException | IllegalArgumentException rejected){throw new ResponseStatusException(HttpStatus.CONFLICT,"Purchase verification unavailable");}
    }
    private PlayBillingSandboxService service(){
        var value=services.getIfAvailable();
        if(value==null)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Play purchases are not enabled");
        return value;
    }
}
