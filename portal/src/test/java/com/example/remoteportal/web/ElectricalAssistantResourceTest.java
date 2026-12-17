package com.example.remoteportal.web;
import com.example.remoteportal.service.ElectricalAssistantProvider;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
class ElectricalAssistantResourceTest {
    @Test void rejectsUnknownToolsAndInvalidDrafts(){
        ElectricalAssistantProvider provider=request->new ElectricalAssistantProvider.Recommendation("Review",List.of(
          new ElectricalAssistantProvider.Suggestion("https://evil.invalid","unknown",null),
          new ElectricalAssistantProvider.Suggestion("conduit-marks","valid tool",new ElectricalAssistantProvider.Draft("box-offset",-1,"in"))));
        var resource=new ElectricalAssistantResource(provider);
        var response=resource.recommend(()->"test",new ElectricalAssistantResource.Request("test"));
        assertEquals("rules-preview",response.mode());assertEquals(1,response.suggestions().size());
        assertEquals("/bend-calcs.html",response.suggestions().get(0).path());assertNull(response.suggestions().get(0).draft());
        assertThrows(org.springframework.web.server.ResponseStatusException.class,()->resource.recommend(null,new ElectricalAssistantResource.Request("test")));
    }
    @Test void motorDraftRequiresCorrectToolAndValidNameplate(){
        var valid=new ElectricalAssistantProvider.MotorDraft("ac_induction_3",575,15,10.0);
        var invalid=new ElectricalAssistantProvider.MotorDraft("ac_induction_3",575,0,null);
        ElectricalAssistantProvider provider=request->new ElectricalAssistantProvider.Recommendation("Review",List.of(
          new ElectricalAssistantProvider.Suggestion("calc-drives","valid",null,null,null,null,null,valid),
          new ElectricalAssistantProvider.Suggestion("calc-voltage","wrong tool",null,null,null,null,null,valid),
          new ElectricalAssistantProvider.Suggestion("calc-drives","invalid",null,null,null,null,null,invalid)));
        var response=new ElectricalAssistantResource(provider).recommend(()->"test",new ElectricalAssistantResource.Request("test"));
        assertEquals(valid,response.suggestions().get(0).motorDraft());
        assertNull(response.suggestions().get(1).motorDraft());
        assertNull(response.suggestions().get(2).motorDraft());
    }
    @Test void mixedWireDraftsAreBoundedAndToolScoped(){
        var groups=List.of(new ElectricalAssistantProvider.WireGroup(4,12),new ElectricalAssistantProvider.WireGroup(2,14));
        var valid=new ElectricalAssistantProvider.FillDraft(groups,21);
        var duplicate=new ElectricalAssistantProvider.FillDraft(List.of(new ElectricalAssistantProvider.WireGroup(4,12),new ElectricalAssistantProvider.WireGroup(2,12)),21);
        var tooMany=new ElectricalAssistantProvider.FillDraft(List.of(new ElectricalAssistantProvider.WireGroup(200,12),new ElectricalAssistantProvider.WireGroup(1,14)),21);
        ElectricalAssistantProvider provider=request->new ElectricalAssistantProvider.Recommendation("Review",List.of(
          new ElectricalAssistantProvider.Suggestion("calc-conduit-fill","valid",null,null,valid),
          new ElectricalAssistantProvider.Suggestion("calc-conduit-fill","duplicate",null,null,duplicate),
          new ElectricalAssistantProvider.Suggestion("calc-conduit-fill","too many",null,null,tooMany),
          new ElectricalAssistantProvider.Suggestion("calc-box-fill","wrong tool",null,null,valid)));
        var links=new ElectricalAssistantResource(provider).recommend(()->"test",new ElectricalAssistantResource.Request("test")).suggestions();
        assertEquals(valid,links.get(0).fillDraft());
        for(int i=1;i<links.size();i++)assertNull(links.get(i).fillDraft());
    }
    @Test void pullBoxDraftValidatesArrangementAndTool(){
        var a=new ElectricalAssistantProvider.PullEntry("Left",1,1,53);
        var b=new ElectricalAssistantProvider.PullEntry("Right",1,1,41);
        var good=new ElectricalAssistantProvider.PullBoxDraft("straight",List.of(a,b),null);
        var bad=new ElectricalAssistantProvider.PullBoxDraft("u",List.of(a,b),null);
        ElectricalAssistantProvider provider=request->new ElectricalAssistantProvider.Recommendation("Review",List.of(
            new ElectricalAssistantProvider.Suggestion("pull-box","valid",null,null,null,null,null,null,good),
            new ElectricalAssistantProvider.Suggestion("pull-box","invalid",null,null,null,null,null,null,bad),
            new ElectricalAssistantProvider.Suggestion("calc-drives","wrong tool",null,null,null,null,null,null,good)));
        var links=new ElectricalAssistantResource(provider).recommend(()->"test",new ElectricalAssistantResource.Request("test")).suggestions();
        assertEquals(good,links.get(0).pullBoxDraft());assertNull(links.get(1).pullBoxDraft());assertNull(links.get(2).pullBoxDraft());
    }
}
