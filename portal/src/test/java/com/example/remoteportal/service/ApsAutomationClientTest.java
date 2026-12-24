package com.example.remoteportal.service;

import org.junit.jupiter.api.Test;
import java.net.http.*;
import java.net.URI;
import java.time.*;
import java.util.*;
import javax.net.ssl.SSLSession;
import static org.junit.jupiter.api.Assertions.*;

class ApsAutomationClientTest {
    private static final Instant START=Instant.parse("2026-12-20T06:00:00Z");
    private static final class MutableClock extends Clock {
        Instant time=START;
        public ZoneId getZone(){ return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone){ return Clock.fixed(time,zone); }
        public Instant instant(){ return time; }
    }
    private static HttpResponse<String> response(int status,String body,String retry){
        return new HttpResponse<>() {
            public int statusCode(){ return status; }
            public String body(){ return body; }
            public HttpHeaders headers(){ return HttpHeaders.of(retry==null?Map.of():Map.of("Retry-After",List.of(retry)),(a,b)->true); }
            public HttpRequest request(){ return null; }
            public Optional<HttpResponse<String>> previousResponse(){ return Optional.empty(); }
            public Optional<SSLSession> sslSession(){ return Optional.empty(); }
            public URI uri(){ return URI.create("https://example.invalid"); }
            public HttpClient.Version version(){ return HttpClient.Version.HTTP_1_1; }
        };
    }
    private static final String TOKEN="{\"access_token\":\"synthetic-token\",\"expires_in\":7200}";
    @Test void missingCredentialsFailClosed() {
        var client=new ApsAutomationClient("id","");
        assertFalse(client.configured());
        assertThrows(IllegalStateException.class,client::discoverEngines);
    }
    @Test void configurationDoesNotRequireNetwork() {
        assertTrue(new ApsAutomationClient("synthetic-id","synthetic-secret").configured());
    }
    @Test void cacheReusesTokenAndRefreshesBeforeExpiry() throws Exception {
        var clock=new MutableClock();
        var requests=new ArrayList<HttpRequest>();
        var client=new ApsAutomationClient("id","secret",req->{
            requests.add(req);
            return response(200,req.method().equals("POST")?TOKEN:"{}",null);
        },clock);
        client.discoverEngines();
        client.discoverEngines();
        assertEquals(3,requests.size());
        assertEquals("Bearer synthetic-token",requests.get(2).headers().firstValue("Authorization").orElseThrow());
        clock.time=START.plusSeconds(7140);
        client.discoverEngines();
        assertEquals(5,requests.size());
        assertEquals("POST",requests.get(3).method());
    }
    @Test void rateLimitBlocksBothOAuthAndDiscoveryWithoutAutomaticRetry() throws Exception {
        var clock=new MutableClock();
        var calls=new ArrayList<HttpRequest>();
        var client=new ApsAutomationClient("id","secret",req->{
            calls.add(req);
            if(req.method().equals("POST")) return response(200,TOKEN,null);
            return calls.size()==2?response(429,"{}", "4"):response(200,"{}",null);
        },clock);
        assertTrue(assertThrows(IllegalStateException.class,client::discoverEngines).getMessage().contains("HTTP 429"));
        clock.time=START.plusSeconds(3599);
        assertTrue(assertThrows(IllegalStateException.class,client::discoverEngines).getMessage().contains("no request sent"));
        assertEquals(2,calls.size());
        clock.time=START.plusSeconds(3600);
        client.discoverEngines();
        assertEquals(3,calls.size());
    }
    @Test void oauthRateLimitHonorsLongerServerDelay() throws Exception {
        var clock=new MutableClock();
        var calls=new ArrayList<HttpRequest>();
        var client=new ApsAutomationClient("id","secret",req->{
            calls.add(req);
            return response(429,"{}", "7200");
        },clock);
        assertThrows(IllegalStateException.class,client::discoverEngines);
        clock.time=START.plusSeconds(7199);
        assertThrows(IllegalStateException.class,client::discoverEngines);
        assertEquals(1,calls.size());
        clock.time=START.plusSeconds(7200);
        assertThrows(IllegalStateException.class,client::discoverEngines);
        assertEquals(2,calls.size());
    }
}
