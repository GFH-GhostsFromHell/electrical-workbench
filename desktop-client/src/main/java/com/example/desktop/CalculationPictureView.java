package com.example.desktop;

import com.fasterxml.jackson.databind.ObjectMapper;
import javafx.animation.KeyFrame;
import javafx.animation.Timeline;
import javafx.concurrent.Worker;
import javafx.scene.Node;
import javafx.scene.Parent;
import javafx.scene.control.CheckBox;
import javafx.scene.control.ChoiceBox;
import javafx.scene.control.ComboBox;
import javafx.scene.control.Label;
import javafx.scene.control.TextInputControl;
import javafx.scene.layout.VBox;
import javafx.scene.web.WebView;
import javafx.util.Duration;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/** Draws a calculated result as equipment with the same bundled file the website uses. No network content is loaded. */
final class CalculationPictureView extends VBox {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final Label changed = new Label("Inputs changed. Calculate again to update this picture.");
    private WebView web;
    private long edits;

    CalculationPictureView() {
        changed.setStyle("-fx-text-fill:#844200;-fx-font-weight:bold;");
        clear();
    }

    /** Nothing is drawn for an unsupported or incomplete result; the written result always stays. */
    void show(String kind, String text, Map<String, ?> fields, Object data, Object body) {
        clear();
        if (kind == null || kind.isBlank()) return;
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("kind", kind); payload.put("text", text == null ? "" : text); payload.put("fields", fields == null ? Map.of() : fields);
            payload.put("data", data == null ? Map.of() : data); payload.put("body", body == null ? Map.of() : body);
            String page = html(script(), JSON.writeValueAsString(payload));
            if (web == null) {
                web = new WebView(); web.setContextMenuEnabled(false); web.setPrefHeight(10);
                web.getEngine().getLoadWorker().stateProperty().addListener((o, was, now) -> {
                    if (now == Worker.State.SUCCEEDED) { Timeline sizing = new Timeline(new KeyFrame(Duration.millis(120), e -> fit())); sizing.setCycleCount(4); sizing.play(); }
                });
                web.widthProperty().addListener((o, a, b) -> fit());
            }
            web.getEngine().loadContent(page, "text/html");
            getChildren().setAll(web); setManaged(true); setVisible(true);
        } catch (Exception ex) { clear(); }
    }

    void clear() { getChildren().clear(); setManaged(false); setVisible(false); }

    /** Removes the picture as soon as any of these inputs changes, so an old answer is never shown beside new values. */
    void watch(Node inputs) {
        if (inputs instanceof TextInputControl t) t.textProperty().addListener((o, a, b) -> stale());
        else if (inputs instanceof ChoiceBox<?> c) c.valueProperty().addListener((o, a, b) -> stale());
        else if (inputs instanceof ComboBox<?> c) c.valueProperty().addListener((o, a, b) -> stale());
        else if (inputs instanceof CheckBox c) c.selectedProperty().addListener((o, a, b) -> stale());
        else if (inputs instanceof Parent p) p.getChildrenUnmodifiable().forEach(this::watch);
    }

    /** Counts input changes, so an answer that arrives after an edit is not drawn. */
    long edits() { return edits; }

    /** Same, for a list whose rows can be added and removed. */
    void watchRows(javafx.scene.layout.Pane rows) {
        rows.getChildren().forEach(this::watch);
        rows.getChildren().addListener((javafx.collections.ListChangeListener<Node>) change -> {
            while (change.next()) change.getAddedSubList().forEach(this::watch);
            stale();
        });
    }

    private void stale() { edits++; if (web != null && getChildren().contains(web)) getChildren().setAll(changed); }

    private void fit() {
        if (web == null || web.getEngine().getLoadWorker().getState() != Worker.State.SUCCEEDED) return;
        try {
            Object height = web.getEngine().executeScript("Math.ceil(document.getElementById('picture').getBoundingClientRect().height)");
            if (height instanceof Number n && n.doubleValue() > 0) web.setPrefHeight(Math.min(4000, n.doubleValue() + 4)); else clear();
        } catch (RuntimeException ignored) { /* the page is being replaced */ }
    }

    static String script() throws java.io.IOException {
        try (InputStream in = CalculationPictureView.class.getResourceAsStream("/visual-tools/worksheet-visuals.js")) {
            if (in == null) throw new java.io.IOException("Drawing file missing");
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    static String html(String script, String payload) {
        String safe = payload.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
        return "<!doctype html><html lang=\"en\" data-ewb-theme=\"daylight\"><head><meta charset=\"utf-8\"><style>html,body{margin:0;overflow:hidden;color:#14283e}.ewb-visual{margin:0!important}</style></head>"
            + "<body><main id=\"picture\"></main><script>" + script + "</script><script>EWBVisuals.render(document.getElementById('picture')," + safe + ");</script></body></html>";
    }
}
