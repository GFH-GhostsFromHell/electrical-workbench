package com.example.remoteportal.web;

import com.example.remoteportal.service.PlayBillingSandboxService;
import com.example.remoteportal.service.PlayNotification;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.Set;

@RestController
@ConditionalOnProperty(name="app.play.billing.sandbox-enabled",havingValue="true")
public class PlayNotificationResource {
    private final PlayBillingSandboxService service;
    private final String audience,email,subscription;
    private final JwtDecoder decoder;
    public PlayNotificationResource(PlayBillingSandboxService service,
        @Value("${PLAY_RTDN_AUDIENCE:}") String audience,
        @Value("${PLAY_RTDN_SERVICE_ACCOUNT_EMAIL:}") String email,
        @Value("${PLAY_RTDN_SUBSCRIPTION:}") String subscription){
        this.service=service;this.audience=audience;this.email=email;this.subscription=subscription;
        this.decoder=NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/oauth2/v3/certs").build();
    }
    static boolean allowed(Jwt jwt,String audience,String email){
        return jwt!=null && audience!=null && !audience.isBlank() && email!=null && !email.isBlank()
            && Set.of("https://accounts.google.com","accounts.google.com").contains(jwt.getClaimAsString("iss"))
            && jwt.getAudience()!=null && jwt.getAudience().contains(audience)
            && email.equals(jwt.getClaimAsString("email"))
            && Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))
            && jwt.getExpiresAt()!=null && jwt.getExpiresAt().isAfter(Instant.now());
    }
    @PostMapping("/api/public/play-billing/notifications")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void receive(@RequestHeader(value="Authorization",required=false) String auth,@RequestBody String body){
        if(subscription==null||subscription.isBlank()||audience.isBlank()||email.isBlank())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        if(auth==null||!auth.startsWith("Bearer ")||auth.length()>8192)throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        try{
            if(!allowed(decoder.decode(auth.substring(7)),audience,email))throw new IllegalArgumentException();
        }catch(RuntimeException invalid){throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);}
        PlayNotification.Delivery delivery;
        try{delivery=PlayNotification.parse(body,subscription);}
        catch(IllegalArgumentException invalid){throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
        try{service.notification(delivery.id(),delivery.notice());}
        catch(RuntimeException retry){throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);}
    }
}
