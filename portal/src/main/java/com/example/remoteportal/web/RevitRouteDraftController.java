package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.service.RevitRouteDraftPlanner;
import java.security.Principal;
import java.nio.charset.StandardCharsets;
import java.io.IOException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Online, deterministic draft and immutable synthetic sample: opt-in, Tier 4, no storage or Autodesk work item. */
@RestController
@ConditionalOnProperty(name="ewb.installation.revit-draft.enabled",havingValue="true")
public final class RevitRouteDraftController {
    private final ClientAccountStore accounts;
    private final boolean sampleEnabled;
    public RevitRouteDraftController(ClientAccountStore accounts,
            @Value("${ewb.installation.revit-draft.sample.enabled:false}") boolean sampleEnabled){
        this.accounts=accounts;this.sampleEnabled=sampleEnabled;
    }

    private boolean sampleAvailable(){
        return sampleEnabled && new ClassPathResource("enterprise/automatic-hallway-revit.pdf").exists()
            && new ClassPathResource("enterprise/automatic-hallway-revit-preview.png").exists();
    }

    private void requireSample(Principal principal){
        requireAccess(principal);
        if(!sampleAvailable())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Synthetic sample is not available.");
    }

    private boolean permitted(Principal principal){
        if(principal==null)return false;
        try {
            if(!"TIER_4".equals(accounts.tier(principal.getName())))return false;
            Map<String,Object> account=accounts.get(principal.getName());
            return Boolean.TRUE.equals(account.get("enabled"))&&"TIER_4".equals(account.get("subscriptionTier"));
        } catch(RuntimeException unavailable){return false;}
    }

    private void requireAccess(Principal principal){
        if(!permitted(principal))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Tier 4 Business / Enterprise required.");
    }

    @GetMapping(value="/installation-route.html",produces=MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<Resource> page(Principal principal){
        requireAccess(principal);
        try {
            String html=new ClassPathResource("enterprise/installation-route.html").getContentAsString(StandardCharsets.UTF_8);
            if(sampleAvailable())html=html.replace("data-revit-sample=\"disabled\"","data-revit-sample=\"enabled\"");
            return response(new ByteArrayResource(html.getBytes(StandardCharsets.UTF_8)),MediaType.TEXT_HTML,null);
        } catch(IOException unavailable){
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Planner page unavailable.");
        }
    }

    // Immutable, synthetic APS test output only. No customer upload or work item submission.
    @GetMapping(value="/api/installation-route/sample.pdf",produces=MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<Resource> sample(Principal principal){
        requireSample(principal);
        return resource("automatic-hallway-revit.pdf",MediaType.APPLICATION_PDF,"automatic-hallway-revit.pdf");
    }

    @GetMapping(value="/api/installation-route/sample-preview.png",produces=MediaType.IMAGE_PNG_VALUE)
    public ResponseEntity<Resource> samplePreview(Principal principal){
        requireSample(principal);
        return resource("automatic-hallway-revit-preview.png",MediaType.IMAGE_PNG,null);
    }

    // Only the two exact, pinned parser/worker modules; customers' PDF bytes never reach this endpoint.
    @GetMapping(value={"/installation-route/pdfjs/pdf.mjs","/installation-route/pdfjs/pdf.worker.mjs"},produces="text/javascript")
    public ResponseEntity<Resource> pdfJs(Principal principal,jakarta.servlet.http.HttpServletRequest request){
        requireAccess(principal);
        String filename=request.getRequestURI().endsWith("/pdf.worker.mjs")?"pdf.worker.mjs":"pdf.mjs";
        var file=new ClassPathResource("META-INF/resources/webjars/pdfjs-dist/6.5.438/build/"+filename);
        if(!file.exists())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Local PDF renderer unavailable.");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.parseMediaType("text/javascript"))
            .header("X-Content-Type-Options","nosniff")
            .header("Content-Security-Policy","default-src 'none'; script-src 'self'; connect-src 'self'; worker-src 'self';")
            .body(file);
    }

    private ResponseEntity<Resource> resource(String name,MediaType type,String download){
        return response(new ClassPathResource("enterprise/"+name),type,download);
    }

    private ResponseEntity<Resource> response(Resource body,MediaType type,String download){
        var response=ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(type)
            .header("X-Content-Type-Options","nosniff");
        if(MediaType.TEXT_HTML.equals(type))response.header("Content-Security-Policy",
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        if(download!=null)response.header(HttpHeaders.CONTENT_DISPOSITION,
            ContentDisposition.attachment().filename(download).build().toString());
        return response.body(body);
    }

    @PostMapping(value="/api/installation-route/revit-draft",consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> draft(Principal principal,
            @RequestBody RevitRouteDraftPlanner.BankRequest request){
        requireAccess(principal);
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(RevitRouteDraftPlanner.plan(request));
        } catch(IllegalArgumentException invalid) {
            // The planner's own fixed wording tells the user which input to fix.
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore())
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("message",invalid.getMessage()));
        }
    }
}
