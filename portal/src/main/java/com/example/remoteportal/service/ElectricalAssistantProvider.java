package com.example.remoteportal.service;

import java.util.List;

/** A provider may recommend approved tools and propose editable input drafts.
 * It must not execute a calculation, persist a project, or authorize an installation. */
public interface ElectricalAssistantProvider {
    record Draft(String kind, double rise, String unit) {}
    record Suggestion(String toolId, String reason, Draft draft) {}
    record Recommendation(String message, List<Suggestion> suggestions) {}
    Recommendation recommend(String request);
}
