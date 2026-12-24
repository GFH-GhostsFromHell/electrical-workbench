package com.example.desktop;

import javafx.application.Platform;
import javafx.scene.web.WebView;
import org.junit.jupiter.api.Test;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PackagedWorksheetsTest {
    @Test void onlyPackagedPagesOpenHere() {
        assertTrue(PackagedWorksheets.has("/calculators.html?section=s28&tab=0"));
        assertTrue(PackagedWorksheets.has("/power-design.html#generator"));
        for (String route : new String[]{"/portal.html", "/../secret.html", "/news.html", "https://example.com/calculators.html"}) assertFalse(PackagedWorksheets.has(route), route);
    }

    @Test void calculatesAndDrawsWithoutTheServer() throws Exception {
        CompletableFuture<Void> ready = new CompletableFuture<>();
        try { Platform.startup(() -> ready.complete(null)); } catch (IllegalStateException running) { ready.complete(null); }
        ready.get(30, TimeUnit.SECONDS); Platform.setImplicitExit(false);
        String answer = onFx(() -> { assertTrue(PackagedWorksheets.calculates("/motor")); assertFalse(PackagedWorksheets.calculates("catalog")); return PackagedWorksheets.calculate("/motor", "{\"flc\":20}"); });
        assertTrue(answer.contains("\"requiredConductorAmpacityA\":25"), answer);
        assertEquals("Motor FLC must be finite and greater than zero", onFx(() -> { try { return PackagedWorksheets.calculate("motor", "{}"); } catch (IllegalArgumentException e) { return e.getMessage(); } }));

        WebView[] web = new WebView[1];
        onFx(() -> { web[0] = (WebView) PackagedWorksheets.open("/calculators.html?section=s28&tab=0", route -> {}); return ""; });
        String state = "";
        for (int i = 0; i < 100 && !state.equals("ready"); i++) { Thread.sleep(100); state = onFx(() -> String.valueOf(web[0].getEngine().executeScript("typeof post==='function'&&window.EWBOfflineCalculators&&window.EWBVisuals?'ready':document.readyState"))); }
        assertEquals("ready", state);
    }

    private interface Work { String run() throws Exception; }
    private static String onFx(Work work) throws Exception {
        CompletableFuture<String> done = new CompletableFuture<>();
        Platform.runLater(() -> { try { done.complete(work.run()); } catch (Throwable e) { done.completeExceptionally(e); } });
        return done.get(30, TimeUnit.SECONDS);
    }
}
