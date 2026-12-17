package com.example.remoteportal.web;

import com.example.remoteportal.service.ElectricalAssistantProvider;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;
import java.util.*;

/** Authenticated preview only. No external inference, writes, or user-supplied URLs. */
@RestController
@RequestMapping("/api/chatgpt/assistant-preview")
public class ElectricalAssistantResource {
    private final ElectricalAssistantProvider provider;
    private static final Map<String,String> PATHS=Map.of(
        "conduit-marks","/bend-calcs.html",
        "calc-box-fill","/box-fill.html",
        "calc-conduit-fill","/conduit-fill.html",
        "pull-box","/pull-box-calcs.html",
        "calc-voltage","/circuit-sizing.html",
        "calc-transformer","/guided-calculators.html?tool=xfmr",
        "calc-drives","/motor-starter-selector.html",
        "calc-existing-service-capacity","/existing-service-capacity.html",
        "guided-workflows","/field-workflows.html");
    public ElectricalAssistantResource(ElectricalAssistantProvider provider){this.provider=provider;}
    public record Request(String task){}
    public record Link(String toolId,String path,String reason,ElectricalAssistantProvider.Draft draft,ElectricalAssistantProvider.BoxDraft boxDraft,ElectricalAssistantProvider.FillDraft fillDraft,ElectricalAssistantProvider.CircuitDraft circuitDraft,ElectricalAssistantProvider.TransformerDraft transformerDraft,ElectricalAssistantProvider.MotorDraft motorDraft,ElectricalAssistantProvider.PullBoxDraft pullBoxDraft){}
    public record Response(String mode,String message,List<Link> suggestions){}
    @PostMapping(consumes="application/json",produces="application/json")
    public Response recommend(Principal principal,@RequestBody Request request){
        if(principal==null)throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if(request==null||request.task()==null||request.task().isBlank()||request.task().length()>600)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Enter a task of 1–600 characters.");
        var answer=provider.recommend(request.task());
        var suggestions=answer.suggestions().stream().filter(s->PATHS.containsKey(s.toolId())).limit(4)
            .map(s->new Link(s.toolId(),PATHS.get(s.toolId()),s.reason(),safeDraft(s),safeBoxDraft(s),safeFillDraft(s),safeCircuitDraft(s),safeTransformerDraft(s),safeMotorDraft(s),safePullBoxDraft(s))).toList();
        return new Response("rules-preview",answer.message(),suggestions);
    }
    private static ElectricalAssistantProvider.PullBoxDraft safePullBoxDraft(ElectricalAssistantProvider.Suggestion s){
        return "pull-box".equals(s.toolId())&&ElectricalAssistantProvider.validPullBoxDraft(s.pullBoxDraft())?s.pullBoxDraft():null;
    }
    private static boolean positive(double n,double max){return Double.isFinite(n)&&n>0&&n<=max;}
    private static boolean phase(int n){return n==1||n==3;}
    private static ElectricalAssistantProvider.CircuitDraft safeCircuitDraft(ElectricalAssistantProvider.Suggestion s){
        var d=s.circuitDraft();
        return d!=null&&"calc-voltage".equals(s.toolId())&&positive(d.voltage(),1000)&&positive(d.load(),10000)&&phase(d.phases())&&positive(d.lengthM(),10000)?d:null;
    }
    private static ElectricalAssistantProvider.TransformerDraft safeTransformerDraft(ElectricalAssistantProvider.Suggestion s){
        var d=s.transformerDraft();
        return d!=null&&"calc-transformer".equals(s.toolId())&&positive(d.kva(),100000)&&positive(d.primaryV(),50000)&&positive(d.secondaryV(),50000)&&phase(d.phases())?d:null;
    }
    private static ElectricalAssistantProvider.MotorDraft safeMotorDraft(ElectricalAssistantProvider.Suggestion s){
        var d=s.motorDraft();
        return d!=null&&"calc-drives".equals(s.toolId())&&"ac_induction_3".equals(d.family())&&positive(d.motorVolts(),1000)&&positive(d.fla(),10000)&&(d.hp()==null||positive(d.hp(),100000))?d:null;
    }
    private static boolean safeGroups(List<ElectricalAssistantProvider.WireGroup> groups,int maxTotal){
        if(groups==null||groups.isEmpty()||groups.size()>5)return false;
        Set<Integer> sizes=new HashSet<>();int total=0;
        for(var g:groups){
            if(g==null||g.count()<=0||g.count()>maxTotal||!Set.of(6,8,10,12,14).contains(g.awg())||!sizes.add(g.awg())||(total+=g.count())>maxTotal)return false;
        }
        return true;
    }
    private static ElectricalAssistantProvider.FillDraft safeFillDraft(ElectricalAssistantProvider.Suggestion s){
        var d=s.fillDraft();
        return d!=null&&"calc-conduit-fill".equals(s.toolId())&&Set.of(16,21,27,53).contains(d.tradeMm())&&safeGroups(d.groups(),200)?d:null;
    }
    private static ElectricalAssistantProvider.BoxDraft safeBoxDraft(ElectricalAssistantProvider.Suggestion s){
        var d=s.boxDraft();
        return d!=null&&"calc-box-fill".equals(s.toolId())&&safeGroups(d.groups(),999)?d:null;
    }
    private static ElectricalAssistantProvider.Draft safeDraft(ElectricalAssistantProvider.Suggestion suggestion){
        var d=suggestion.draft();
        if(d==null||!"conduit-marks".equals(suggestion.toolId())||!"box-offset".equals(d.kind()))return null;
        double max="mm".equals(d.unit())?3048:"in".equals(d.unit())?120:0;
        return Double.isFinite(d.rise())&&d.rise()>0&&d.rise()<=max?d:null;
    }
}
