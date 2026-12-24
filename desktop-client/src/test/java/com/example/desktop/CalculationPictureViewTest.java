package com.example.desktop;

import javafx.application.Platform;
import javafx.concurrent.Worker;
import javafx.scene.web.WebView;
import org.junit.jupiter.api.Test;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CalculationPictureViewTest {
    @Test void resultTextCannotEndTheScript() {
        assertFalse(CalculationPictureView.html("", "{\"text\":\"</script><b>\"}").contains("</script><b>"));
    }

    /** JavaFX has its own browser engine, so the shared drawing file is run in it. */
    @Test void drawsInTheJavaFxBrowser() throws Exception {
        CompletableFuture<Void> ready = new CompletableFuture<>();
        try { Platform.startup(() -> ready.complete(null)); } catch (IllegalStateException running) { ready.complete(null); }
        ready.get(30, TimeUnit.SECONDS); Platform.setImplicitExit(false);
        String transformer = "{\"kind\":\"TRANSFORMER\",\"fields\":{},\"body\":{\"kva\":75,\"primaryVoltage\":600,\"secondaryVoltage\":208,\"phases\":3},"
            + "\"data\":{\"primaryCurrentA\":72.17,\"secondaryCurrentA\":208.18,\"requiredPrimaryAmpacityA\":90.21,\"requiredSecondaryAmpacityA\":260.22,\"primaryOcpdStandardA\":90,\"secondaryOcpdStandardA\":250}}";
        assertTrue(shown(transformer).contains("72.17 A"));
        assertEquals("", shown("{\"kind\":\"unknown\"}"));
    }

    private static String shown(String payload) throws Exception {
        CompletableFuture<String> text = new CompletableFuture<>();
        Platform.runLater(() -> {
            try {
                WebView web = new WebView();
                web.getEngine().getLoadWorker().stateProperty().addListener((o, was, now) -> {
                    if (now == Worker.State.FAILED) text.completeExceptionally(new AssertionError("page failed"));
                    if (now == Worker.State.SUCCEEDED) try {
                        text.complete(String.valueOf(web.getEngine().executeScript("(function(){var e=document.querySelector('.ewb-visual:not([hidden]) svg');return e&&e.querySelectorAll('rect').length>5?document.querySelector('.ewb-visual').textContent:''})()")));
                    } catch (RuntimeException ex) { text.completeExceptionally(ex); }
                });
                web.getEngine().loadContent(CalculationPictureView.html(CalculationPictureView.script(), payload), "text/html");
            } catch (Exception ex) { text.completeExceptionally(ex); }
        });
        return text.get(60, TimeUnit.SECONDS);
    }
}
