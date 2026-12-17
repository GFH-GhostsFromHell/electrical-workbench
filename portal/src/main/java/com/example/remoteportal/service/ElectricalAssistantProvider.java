package com.example.remoteportal.service;

import java.util.List;

/** A provider may recommend approved tools and propose editable input drafts.
 * It must not execute a calculation, persist a project, or authorize an installation. */
public interface ElectricalAssistantProvider {
    record Draft(String kind, double rise, String unit) {}
    record BoxDraft(int count, int awg) {}
    record FillDraft(int count,int awg,int tradeMm) {}
    record Suggestion(String toolId, String reason, Draft draft, BoxDraft boxDraft, FillDraft fillDraft) {
        public Suggestion(String toolId,String reason,Draft draft){this(toolId,reason,draft,null,null);}
        public Suggestion(String toolId,String reason,Draft draft,BoxDraft boxDraft){this(toolId,reason,draft,boxDraft,null);}
    }
    record Recommendation(String message, List<Suggestion> suggestions) {}
    Recommendation recommend(String request);
}
