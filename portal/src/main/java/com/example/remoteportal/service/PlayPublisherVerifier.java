package com.example.remoteportal.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.GoogleCredentials;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Server-to-server verifier and acknowledgement transport. No controller, billing UI or entitlement mutation.
 * Construct only in an isolated billing integration environment with scoped credentials.
 */
public final class PlayPublisherVerifier {
    private static final String ROOT="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"
        +PlayPurchasePolicy.PACKAGE+"/purchases/subscriptionsv2/tokens/";
    private final GoogleCredentials credentials;
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
        .followRedirects(HttpClient.Redirect.NEVER).build();
    private final ObjectMapper json=new ObjectMapper();

    public PlayPublisherVerifier(GoogleCredentials credentials) {
        this.credentials=credentials.createScoped(List.of("https://www.googleapis.com/auth/androidpublisher"));
    }

    public static PlayPublisherVerifier fromApplicationDefaultCredentials() throws IOException {
        return new PlayPublisherVerifier(GoogleCredentials.getApplicationDefault());
    }

    /** Only a coordinator that has durably granted the verified purchase may call this. */
    void acknowledgeVerified(String token,String expectedAccountId,boolean testDomain)
        throws IOException,InterruptedException {
        var observed=verify(token,expectedAccountId,testDomain);
        if(observed.testPurchase()!=testDomain || !observed.entitled())
            throw new IllegalStateException("Purchase is not eligible for acknowledgement");
        if(observed.acknowledged())return;
        String endpoint="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"
            +PlayPurchasePolicy.PACKAGE+"/purchases/subscriptions/"+observed.productId()+"/tokens/"+token+":acknowledge";
        credentials.refreshIfExpired();
        if(credentials.getAccessToken()==null)throw new IOException("Publisher authentication unavailable");
        HttpRequest request=HttpRequest.newBuilder(URI.create(endpoint))
            .timeout(Duration.ofSeconds(20))
            .header("Authorization","Bearer "+credentials.getAccessToken().getTokenValue())
            .header("Content-Type","application/json")
            .POST(HttpRequest.BodyPublishers.ofString("{}")).build();
        int code;
        try {code=http.send(request,HttpResponse.BodyHandlers.discarding()).statusCode();}
        catch(IOException failure){throw new IOException("Publisher acknowledgement request failed");}
        if(code<200 || code>=300)throw new IOException("Publisher acknowledgement HTTP "+code);
    }

    /** Recover missed full voids using the last 30 days of Publisher records.
     * Callers process only tokens already verified in their own sandbox ledger.
     * A bounded page count fails explicitly rather than silently reporting success.
     */
    void scanVoidedOrders(java.util.function.BiConsumer<String,String> consumer) throws IOException,InterruptedException {
        String endpoint="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"
            +PlayPurchasePolicy.PACKAGE+"/purchases/voidedpurchases?type=1&includeQuantityBasedPartialRefund=false&pageSelection.maxResults=200";
        String page="";
        java.util.Set<String> visited=new java.util.HashSet<>();
        for(int n=0;n<50;n++){
            if(!page.isEmpty()&&!visited.add(page))throw new IOException("Repeated voided purchase page");
            String uri=endpoint+(page.isEmpty()?"":"&pageSelection.token="+java.net.URLEncoder.encode(page,java.nio.charset.StandardCharsets.UTF_8));
            credentials.refreshIfExpired();
            if(credentials.getAccessToken()==null)throw new IOException("Publisher authentication unavailable");
            HttpRequest request=HttpRequest.newBuilder(URI.create(uri)).timeout(Duration.ofSeconds(30))
                .header("Authorization","Bearer "+credentials.getAccessToken().getTokenValue()).header("Accept","application/json").GET().build();
            HttpResponse<java.io.InputStream> response;
            try{response=http.send(request,HttpResponse.BodyHandlers.ofInputStream());}
            catch(IOException unavailable){throw new IOException("Voided purchase scan failed");}
            try(var stream=response.body()){
                if(response.statusCode()!=200)throw new IOException("Voided purchase scan HTTP "+response.statusCode());
                byte[] bytes=stream.readNBytes(1048577);
                if(bytes.length>1048576)throw new IOException("Voided purchase page exceeds size limit");
                JsonNode body;
                try{body=json.readTree(bytes);}catch(IOException malformed){throw new IOException("Malformed voided purchase response");}
                if(body==null||!body.isObject())throw new IOException("Invalid voided purchase response");
                var items=body.path("voidedPurchases");
                if(items.isArray())for(var item:items){
                    String token=item.path("purchaseToken").asText(""),order=item.path("orderId").asText("");
                    if(token.matches("[A-Za-z0-9._~-]{10,4096}")&&order.matches("[A-Za-z0-9._~-]{10,200}"))
                        consumer.accept(token,order);
                }
                page=body.path("tokenPagination").path("nextPageToken").asText("");
                if(page.isEmpty())return;
                if(page.length()>8192)throw new IOException("Invalid page token");
            }
        }
        throw new IOException("Voided purchase scan requires further pagination");
    }

    public PlayPurchasePolicy.Verified verify(String token,String expectedAccountId,boolean allowTestPurchase)
        throws IOException,InterruptedException {
        // Only accept a single opaque URL path segment, never arbitrary URLs.
        if (token==null || !token.matches("[A-Za-z0-9._~-]{10,4096}"))
            throw new IllegalArgumentException("Invalid purchase token");
        credentials.refreshIfExpired();
        if (credentials.getAccessToken()==null) throw new IOException("Publisher authentication unavailable");
        HttpRequest request=HttpRequest.newBuilder(URI.create(ROOT+token))
            .timeout(Duration.ofSeconds(20))
            .header("Authorization","Bearer "+credentials.getAccessToken().getTokenValue())
            .header("Accept","application/json").GET().build();
        HttpResponse<java.io.InputStream> response;
        try { response=http.send(request,HttpResponse.BodyHandlers.ofInputStream()); }
        catch(IOException failure) { throw new IOException("Publisher verification request failed"); }
        try (var stream=response.body()) {
            if(response.statusCode()!=200) throw new IOException("Publisher verification HTTP "+response.statusCode());
            byte[] bytes=stream.readNBytes(262145);
            if(bytes.length>262144) throw new IOException("Publisher response exceeds size limit");
            JsonNode payload;
            try { payload=json.readTree(bytes); } catch(IOException malformed) { throw new IOException("Malformed publisher response"); }
            return PlayPurchasePolicy.verify(payload,expectedAccountId,allowTestPurchase,Instant.now());
        }
    }
}
