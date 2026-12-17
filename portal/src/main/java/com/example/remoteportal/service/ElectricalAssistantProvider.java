package com.example.remoteportal.service;

import java.util.List;
import java.util.Set;
import java.util.Map;

/** A provider may recommend approved tools and propose editable input drafts.
 * It must not execute a calculation, persist a project, or authorize an installation. */
public interface ElectricalAssistantProvider {
    record Draft(String kind, double rise, String unit) {}
    record WireGroup(int count,int awg) {}
    record BoxDraft(List<WireGroup> groups) {
        public BoxDraft(int count,int awg){this(List.of(new WireGroup(count,awg)));}
    }
    record FillDraft(List<WireGroup> groups,int tradeMm) {
        public FillDraft(int count,int awg,int tradeMm){this(List.of(new WireGroup(count,awg)),tradeMm);}
    }
    record CircuitDraft(double voltage,double load,int phases,double lengthM) {}
    record TransformerDraft(double kva,double primaryV,double secondaryV,int phases) {}
    record MotorDraft(String family,double motorVolts,double fla,Double hp) {}
    record PullEntry(String wall,int row,int col,int tradeMm) {}
    record PullBoxDraft(String mode,List<PullEntry> entries,Double conductorOdMm) {}
    /** Narrow preview shape: one explicitly described pull, not inferred pairing or fabrication dimensions. */
    static boolean validPullBoxDraft(PullBoxDraft d){
        if(d==null||d.mode()==null||d.entries()==null)return false;
        var e=d.entries();
        if(e.size()!=("back".equals(d.mode())?1:2))return false;
        for(var entry:e){
            if(entry==null||entry.wall()==null||!Set.of("Left","Right","Top","Bottom","Back").contains(entry.wall())||
                entry.row()<1||entry.row()>20||entry.col()<1||entry.col()>20||
                !Set.of(16,21,27,35,41,53,63,78,91,103,129,155).contains(entry.tradeMm()))return false;
        }
        Double od=d.conductorOdMm();
        if("back".equals(d.mode()))return "Back".equals(e.get(0).wall())&&(od==null||(Double.isFinite(od)&&od>0&&od<=1000));
        if(od!=null)return false;
        var a=e.get(0);var b=e.get(1);
        if("Back".equals(a.wall())||"Back".equals(b.wall()))return false;
        boolean same=a.wall().equals(b.wall()),opposite=Map.of("Left","Right","Right","Left","Top","Bottom","Bottom","Top").get(a.wall()).equals(b.wall());
        return switch(d.mode()){
            case "straight"->opposite;
            case "angle"->!same&&!opposite;
            case "u"->same&&(a.row()!=b.row()||a.col()!=b.col());
            default->false;
        };
    }
    record Suggestion(String toolId, String reason, Draft draft, BoxDraft boxDraft, FillDraft fillDraft, CircuitDraft circuitDraft, TransformerDraft transformerDraft, MotorDraft motorDraft, PullBoxDraft pullBoxDraft) {
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft,FillDraft fillDraft,CircuitDraft circuitDraft,TransformerDraft transformerDraft,MotorDraft motorDraft){this(toolId,reason,draft,boxDraft,fillDraft,circuitDraft,transformerDraft,motorDraft,null);}
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft,FillDraft fillDraft,CircuitDraft circuitDraft,TransformerDraft transformerDraft){this(toolId,reason,draft,boxDraft,fillDraft,circuitDraft,transformerDraft,null);}
        public Suggestion(String toolId,String reason,Draft draft){this(toolId,reason,draft,null,null,null,null);}
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft){this(toolId,reason,draft,boxDraft,null,null,null);}
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft,FillDraft fillDraft){this(toolId,reason,draft,boxDraft,fillDraft,null,null);}
    }
    record Recommendation(String message, List<Suggestion> suggestions) {}
    Recommendation recommend(String request);
}
