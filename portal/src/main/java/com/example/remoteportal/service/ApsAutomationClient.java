package com.example.remoteportal.service;

import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Explicit diagnostic client. No startup requests, work items or automatic spending. */
public final class ApsAutomationClient {
    private final HttpClient http;
    private final ObjectMapper json = new ObjectMapper();
    private final String id, secret;
    public ApsAutomationClient(String id, String secret) {
        this.id=id; this.secret=secret;
        this.http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    }
    public boolean configured() {
        return id!=null && !id.isBlank() && secret!=null && !secret.isBlank();
    }
    private JsonNode send(HttpRequest request) throws Exception {
        var response=http.send(request,HttpResponse.BodyHandlers.ofString());
        if(response.statusCode()/100!=2)
            throw new IllegalStateException("APS request failed: HTTP "+response.statusCode());
        return json.readTree(response.body());
    }
    private String token() throws Exception {
        if(!configured()) throw new IllegalStateException("APS credentials missing");
        String basic=Base64.getEncoder().encodeToString((id+":"+secret).getBytes(StandardCharsets.UTF_8));
        var request=HttpRequest.newBuilder(URI.create("https://developer.api.autodesk.com/authentication/v2/token"))
            .timeout(Duration.ofSeconds(30)).header("Authorization","Basic "+basic)
            .header("Content-Type","application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString("grant_type=client_credentials&scope=code%3Aall")).build();
        String token=send(request).path("access_token").asText();
        if(token.isBlank()) throw new IllegalStateException("APS token missing");
        return token;
    }
    public JsonNode discoverEngines() throws Exception {
        return send(HttpRequest.newBuilder(URI.create("https://developer.api.autodesk.com/da/us-east/v3/engines"))
            .timeout(Duration.ofSeconds(30)).header("Authorization","Bearer "+token()).GET().build());
    }
}
