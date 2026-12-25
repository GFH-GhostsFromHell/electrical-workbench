package com.example.remoteportal.web;

import com.example.remoteportal.service.ClientAccountStore;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.junit.jupiter.api.Assertions.*;
import static org.hamcrest.Matchers.closeTo;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class RevitRouteDraftControllerTest {
    private static final String PATH="/api/installation-route/revit-draft";
    private final ClientAccountStore accounts=mock(ClientAccountStore.class);
    private final MockMvc mvc=MockMvcBuilders.standaloneSetup(new RevitRouteDraftController(accounts,true)).build();
    private static final String REQUEST="""
        {"geometry":{"columns":40,"rows":40,"stepM":0.25,"start":{"x":4,"y":10},"end":{"x":24,"y":10},
        "obstacles":[],"clearanceM":0.05,"racewayWidthM":0.01,"kind":"CONDUIT"},
        "walls":[],"conduits":[{"label":"Illustrative EMT","quantity":2,"outsideDiameterM":0.025,
        "stockLengthM":3.048,"maxSupportSpacingM":1.5,"maxEndDistanceM":0.3}],"edgeGapM":0.025,"dimensionsConfirmed":true}
        """;

    @BeforeEach void setup(){
        when(accounts.tier("enterprise")).thenReturn("TIER_4");
        when(accounts.get("enterprise")).thenReturn(Map.of("enabled",true,"subscriptionTier","TIER_4"));
    }

    @Test void disabledByDefault(){
        var property=RevitRouteDraftController.class.getAnnotation(ConditionalOnProperty.class);
        assertNotNull(property);
        assertEquals("ewb.installation.revit-draft.enabled",property.name()[0]);
        assertEquals("true",property.havingValue());
        assertFalse(property.matchIfMissing());
    }

    @Test void activeEnterpriseReceivesExistingRevitShapeWithoutCloudJob() throws Exception{
        mvc.perform(post(PATH).principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(REQUEST))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
            .andExpect(jsonPath("$.bankWidthM").value(closeTo(.075,1e-9), Double.class))
            .andExpect(jsonPath("$.options[0].pipes.length()").value(2))
            .andExpect(jsonPath("$.options[0].takeoff.totalCentrelineM").value(closeTo(10.0,1e-9), Double.class))
            .andExpect(jsonPath("$.options[0].takeoff.bySize[0].conduitCount").value(2))
            .andExpect(jsonPath("$.options[0].draft.units").value("m"))
            .andExpect(jsonPath("$.options[0].draft.lines[0].a").isArray())
            .andExpect(jsonPath("$.jobId").doesNotExist());
    }

    @Test void optionalRunConditionsBindAndInvalidOnesExplainThemselves() throws Exception{
        String withRun=REQUEST.replace("\"maxEndDistanceM\":0.3","\"maxEndDistanceM\":0.3,\"bendRadiusM\":0.15")
            .replace("\"dimensionsConfirmed\":true","\"dimensionsConfirmed\":true,\"run\":{\"waypoints\":[],\"runHeightM\":3,\"startHeightM\":1,\"endHeightM\":1,\"maxBendDegrees\":90,\"maxPullLengthM\":null}");
        mvc.perform(post(PATH).principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(withRun))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.options[0].run.bendsPerConduit").value(2))
            .andExpect(jsonPath("$.options[0].run.pullPoints.length()").value(1))
            .andExpect(jsonPath("$.options[0].takeoff.totalCentrelineM").value(closeTo(18.0,1e-9), Double.class));
        mvc.perform(post(PATH).principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(withRun.replace("\"startHeightM\":1,","")))
            .andExpect(status().isBadRequest()).andExpect(header().string("Cache-Control","no-store"))
            .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("heights together")));
    }

    @Test void independentSampleGateDoesNotDisableMeasuredPlanning() throws Exception{
        var disabled=MockMvcBuilders.standaloneSetup(new RevitRouteDraftController(accounts,false)).build();
        disabled.perform(get("/installation-route.html").principal(()->"enterprise"))
            .andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString("data-revit-sample=\"disabled\"")));
        for(String path:new String[]{"/api/installation-route/sample.pdf","/api/installation-route/sample-preview.png"}){
            disabled.perform(get(path)).andExpect(status().isForbidden());
            disabled.perform(get(path).principal(()->"enterprise")).andExpect(status().isNotFound());
        }
        disabled.perform(post(PATH).principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(REQUEST))
            .andExpect(status().isOk()).andExpect(jsonPath("$.options[0].pipes.length()").value(2));
        mvc.perform(get("/installation-route.html").principal(()->"enterprise"))
            .andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString("data-revit-sample=\"enabled\"")));
        var parameter=RevitRouteDraftController.class.getConstructors()[0].getParameters()[1];
        assertEquals("${ewb.installation.revit-draft.sample.enabled:false}",parameter.getAnnotation(org.springframework.beans.factory.annotation.Value.class).value());
    }

    @Test void pageAndFixedSampleAreGatedAndNeverCached() throws Exception{
        for(String path:new String[]{"/installation-route.html","/api/installation-route/sample.pdf","/api/installation-route/sample-preview.png"}){
            mvc.perform(get(path)).andExpect(status().isForbidden());
            when(accounts.tier("member")).thenReturn("TIER_3");
            mvc.perform(get(path).principal(()->"member")).andExpect(status().isForbidden());
            mvc.perform(get(path).principal(()->"enterprise")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","no-store"));
        }
        var pdf=mvc.perform(get("/api/installation-route/sample.pdf").principal(()->"enterprise"))
            .andExpect(status().isOk()).andExpect(content().contentType(MediaType.APPLICATION_PDF))
            .andExpect(header().string("Content-Disposition",org.hamcrest.Matchers.containsString("automatic-hallway-revit.pdf")))
            .andReturn().getResponse().getContentAsByteArray();
        assertEquals(42284,pdf.length);
        assertEquals("897f5fecd9ba47e33b7a06809551f7e347d2bef5419acec9213aed30f4d9b596",
            java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(pdf)));
        when(accounts.get("enterprise")).thenReturn(Map.of("enabled",false,"subscriptionTier","TIER_4"));
        mvc.perform(get("/installation-route.html").principal(()->"enterprise")).andExpect(status().isForbidden());
        mvc.perform(get("/api/installation-route/sample.pdf").principal(()->"enterprise")).andExpect(status().isForbidden());
    }

    @Test void pinnedPdfRendererModulesRequireActiveTierAndServeJavaScript() throws Exception{
        for(String path:new String[]{"/installation-route/pdfjs/pdf.mjs","/installation-route/pdfjs/pdf.worker.mjs"}){
            mvc.perform(get(path)).andExpect(status().isForbidden());
            when(accounts.tier("member")).thenReturn("TIER_3");
            mvc.perform(get(path).principal(()->"member")).andExpect(status().isForbidden());
            mvc.perform(get(path).principal(()->"enterprise"))
                .andExpect(status().isOk()).andExpect(content().contentType(MediaType.parseMediaType("text/javascript")))
                .andExpect(header().string("X-Content-Type-Options","nosniff"))
                .andExpect(header().string("Cache-Control","no-store"));
        }
        mvc.perform(get("/installation-route.html").principal(()->"enterprise"))
            .andExpect(header().string("Content-Security-Policy",org.hamcrest.Matchers.containsString("worker-src 'self'")));
        mvc.perform(get("/installation-route/pdfjs/unreviewed.mjs").principal(()->"enterprise")).andExpect(status().isNotFound());
    }

    @Test void unconfirmedDimensionsAreRejected() throws Exception{
        mvc.perform(post(PATH).principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON)
            .content(REQUEST.replace("\"dimensionsConfirmed\":true","\"dimensionsConfirmed\":false")))
            .andExpect(status().isBadRequest());
    }

    @Test void gateFailsClosedOnLowerTierDisabledAccountMissingPrincipalAndLookupFailure() throws Exception{
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content(REQUEST)).andExpect(status().isForbidden());
        for(String tier:new String[]{"TIER_1","TIER_2","TIER_3","ADMIN"}){
            when(accounts.tier("member")).thenReturn(tier);
            mvc.perform(post(PATH).principal(()->"member").contentType(MediaType.APPLICATION_JSON).content(REQUEST
                .replaceFirst("\\{","{\"username\":\"enterprise\",\"subscriptionTier\":\"TIER_4\",")))
                .andExpect(status().isForbidden());
        }
        when(accounts.get("enterprise")).thenReturn(Map.of("enabled",false,"subscriptionTier","TIER_4"));
        mvc.perform(post(PATH).principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(REQUEST))
            .andExpect(status().isForbidden());
        when(accounts.tier("enterprise")).thenThrow(new IllegalStateException("unavailable"));
        mvc.perform(post(PATH).principal(()->"enterprise").contentType(MediaType.APPLICATION_JSON).content(REQUEST))
            .andExpect(status().isForbidden());
    }
}
