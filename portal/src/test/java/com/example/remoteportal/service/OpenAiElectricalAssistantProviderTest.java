package com.example.remoteportal.service;
import com.fasterxml.jackson.databind.*;
import org.junit.jupiter.api.Test;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;
class OpenAiElectricalAssistantProviderTest {
    final ObjectMapper json=new ObjectMapper();
    JsonNode answer(String... ids){
        var root=json.createObjectNode();root.put("status","completed");
        var msg=root.putArray("output").addObject();msg.put("type","message");msg.put("role","assistant");
        var part=msg.putArray("content").addObject();part.put("type","output_text");
        var selected=json.createObjectNode();var array=selected.putArray("toolIds");for(String id:ids)array.add(id);
        part.put("text",selected.toString());return root;
    }
    @Test void approvedStructuredRequestAndLiteralDraft(){
        var p=new OpenAiElectricalAssistantProvider(json,"gpt-6-luna",payload->{
            assertFalse(payload.path("store").asBoolean());assertEquals(512,payload.path("max_output_tokens").asInt());
            assertTrue(payload.path("text").path("format").path("strict").asBoolean());
            assertEquals("2 inch box offset",payload.path("input").asText());
            return answer("conduit-marks");
        },()->true);
        assertEquals(2,p.recommend("2 inch box offset").suggestions().get(0).draft().rise());
    }
    @Test void noAttemptWithoutReservation(){
        AtomicInteger calls=new AtomicInteger();
        var p=new OpenAiElectricalAssistantProvider(json,"gpt-6-luna",payload->{calls.incrementAndGet();return answer("conduit-marks");},()->false);
        assertThrows(IllegalStateException.class,()->p.recommend("bend conduit"));assertEquals(0,calls.get());
    }
    @Test void unexpectedIdAndModelRejected(){
        var p=new OpenAiElectricalAssistantProvider(json,"gpt-6-luna",payload->answer("https://example.invalid"),()->true);
        assertThrows(IllegalStateException.class,()->p.recommend("bend conduit"));
        assertThrows(IllegalArgumentException.class,()->new OpenAiElectricalAssistantProvider(json,"arbitrary-model",payload->answer(),()->true));
    }
    @Test void noMandatoryWorkflowOrInventedRise(){
        var p=new OpenAiElectricalAssistantProvider(json,"gpt-6-luna",payload->answer("conduit-marks","calc-conduit-fill","guided-workflows"),()->true);
        var suggestions=p.recommend("just bend conduit").suggestions();
        assertEquals(1,suggestions.size());assertNull(suggestions.get(0).draft());
    }
    @Test void noRetryOnFailure(){
        AtomicInteger calls=new AtomicInteger();
        var p=new OpenAiElectricalAssistantProvider(json,"gpt-6-luna",payload->{calls.incrementAndGet();throw new java.io.IOException("private detail");},()->true);
        assertThrows(IllegalStateException.class,()->p.recommend("bend conduit"));assertEquals(1,calls.get());
    }
}
