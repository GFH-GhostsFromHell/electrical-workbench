package com.example.remoteportal.web;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import java.time.Instant;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class PlayNotificationResourceTest {
    private static final String AUD="https://sandbox.example.com/api/public/play-billing/notifications";
    private static final String EMAIL="fixture@project.iam.gserviceaccount.com";
    private Jwt fixture(String iss,String aud,String email,boolean verified,Instant expiration){
        return Jwt.withTokenValue("fixture").header("alg","RS256").claim("iss",iss)
            .claim("sub","123").claim("aud",List.of(aud)).claim("email",email)
            .claim("email_verified",verified).issuedAt(Instant.now().minusSeconds(3600))
            .expiresAt(expiration).build();
    }
    @Test void requiresExpectedAudienceIssuerVerifiedEmailAndExpiry(){
        Instant future=Instant.now().plusSeconds(3600);
        assertTrue(PlayNotificationResource.allowed(fixture("https://accounts.google.com",AUD,EMAIL,true,future),AUD,EMAIL));
        assertFalse(PlayNotificationResource.allowed(fixture("https://evil.example",AUD,EMAIL,true,future),AUD,EMAIL));
        assertFalse(PlayNotificationResource.allowed(fixture("https://accounts.google.com","wrong",EMAIL,true,future),AUD,EMAIL));
        assertFalse(PlayNotificationResource.allowed(fixture("https://accounts.google.com",AUD,"wrong@example.com",true,future),AUD,EMAIL));
        assertFalse(PlayNotificationResource.allowed(fixture("https://accounts.google.com",AUD,EMAIL,false,future),AUD,EMAIL));
        assertFalse(PlayNotificationResource.allowed(fixture("https://accounts.google.com",AUD,EMAIL,true,Instant.now().minusSeconds(10)),AUD,EMAIL));
        assertFalse(PlayNotificationResource.allowed(fixture("https://accounts.google.com",AUD,EMAIL,true,future),"",EMAIL));
    }
}
