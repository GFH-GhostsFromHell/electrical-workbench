package com.example.remoteportal.service;

import java.util.List;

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
    record Suggestion(String toolId, String reason, Draft draft, BoxDraft boxDraft, FillDraft fillDraft, CircuitDraft circuitDraft, TransformerDraft transformerDraft, MotorDraft motorDraft) {
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft,FillDraft fillDraft,CircuitDraft circuitDraft,TransformerDraft transformerDraft){this(toolId,reason,draft,boxDraft,fillDraft,circuitDraft,transformerDraft,null);}
        public Suggestion(String toolId,String reason,Draft draft){this(toolId,reason,draft,null,null,null,null);}
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft){this(toolId,reason,draft,boxDraft,null,null,null);}
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft,FillDraft fillDraft){this(toolId,reason,draft,boxDraft,fillDraft,null,null);}
    }
    record Recommendation(String message, List<Suggestion> suggestions) {}
    Recommendation recommend(String request);
}
