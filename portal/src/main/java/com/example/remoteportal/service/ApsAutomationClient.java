package com.example.remoteportal.service;

import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Explicit diagnostic client. No startup requests, work items or automatic spending. */
public final class ApsAutomationClient {
    private static final Duration MIN_COOLDOWN = Duration.ofHours(1);
    @FunctionalInterface interface Transport {
        HttpResponse<String> send(HttpRequest request) throws Exception;
    }
    private final Transport transport;
    private final Clock clock;
    private final ObjectMapper json = new ObjectMapper();
    private final String id, secret;
    private String cachedToken;
    private Instant tokenExpires = Instant.MIN;
    private Instant blockedUntil = Instant.MIN;

    public ApsAutomationClient(String id, String secret) {
        this(id, secret, defaultTransport(), Clock.systemUTC());
    }
    ApsAutomationClient(String id, String secret, Transport transport, Clock clock) {
        this.id=id; this.secret=secret; this.transport=transport; this.clock=clock;
    }
    private static Transport defaultTransport() {
        var http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15))
            .followRedirects(HttpClient.Redirect.NEVER).build();
        return request -> http.send(request, HttpResponse.BodyHandlers.ofString());
    }
    public boolean configured() {
        return id!=null && !id.isBlank() && secret!=null && !secret.isBlank();
    }
    private void requireAvailable() {
        if(clock.instant().isBefore(blockedUntil))
            throw new IllegalStateException("APS HTTP 429 cooldown active until "+blockedUntil+"; no request sent");
    }
    private Instant retryAt(String header) {
        Instant now=clock.instant();
        Instant minimum=now.plus(MIN_COOLDOWN);
        Instant requested;
        try {
            requested=now.plusSeconds(Math.max(0,Long.parseLong(header)));
        } catch (RuntimeException ignored) {
            try { requested=ZonedDateTime.parse(header,DateTimeFormatter.RFC_1123_DATE_TIME).toInstant(); }
            catch (RuntimeException invalid) { return minimum; }
        }
        return requested.isAfter(minimum)?requested:minimum;
    }
    private JsonNode send(HttpRequest request) throws Exception {
        requireAvailable();
        var response=transport.send(request);
        if(response.statusCode()==429) {
            blockedUntil=retryAt(response.headers().firstValue("Retry-After").orElse(""));
            throw new IllegalStateException("APS request failed: HTTP 429; retry no earlier than "+blockedUntil);
        }
        if(response.statusCode()==401) { cachedToken=null; tokenExpires=Instant.MIN; }
        if(response.statusCode()/100!=2)
            throw new IllegalStateException("APS request failed: HTTP "+response.statusCode());
        return json.readTree(response.body());
    }
    private String token() throws Exception {
        if(!configured()) throw new IllegalStateException("APS credentials missing");
        if(cachedToken!=null && clock.instant().isBefore(tokenExpires)) return cachedToken;
        String basic=Base64.getEncoder().encodeToString((id+":"+secret).getBytes(StandardCharsets.UTF_8));
        var request=HttpRequest.newBuilder(URI.create("https://developer.api.autodesk.com/authentication/v2/token"))
            .timeout(Duration.ofSeconds(30)).header("Authorization","Basic "+basic)
            .header("Content-Type","application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString("grant_type=client_credentials&scope=code%3Aall")).build();
        Instant requestedAt=clock.instant();
        var result=send(request);
        String token=result.path("access_token").asText();
        if(token.isBlank()) throw new IllegalStateException("APS token missing");
        long lifetime=result.path("expires_in").asLong(0);
        cachedToken=token;
        // Unknown/short lifetimes are never reused; refresh ahead of expiry.
        tokenExpires=requestedAt.plusSeconds(Math.max(0,Math.min(lifetime,86400)-60));
        return token;
    }
    /** Serialize requests for this client instance; callers must reuse the instance. */
    public synchronized JsonNode discoverEngines() throws Exception {
        requireAvailable();
        return send(HttpRequest.newBuilder(URI.create("https://developer.api.autodesk.com/da/us-east/v3/engines"))
            .timeout(Duration.ofSeconds(30)).header("Authorization","Bearer "+token()).GET().build());
    }
}
