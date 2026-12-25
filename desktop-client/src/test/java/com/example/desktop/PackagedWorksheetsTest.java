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
        assertTrue(PackagedWorksheets.has("/unit-conversions.html"));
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

    @Test void exportAndPrintButtonsReachTheApp() throws Exception {
        CompletableFuture<Void> ready = new CompletableFuture<>();
        try { Platform.startup(() -> ready.complete(null)); } catch (IllegalStateException running) { ready.complete(null); }
        ready.get(30, TimeUnit.SECONDS); Platform.setImplicitExit(false);
        CompletableFuture<String> saved = new CompletableFuture<>(), printed = new CompletableFuture<>(), opened = new CompletableFuture<>();
        String script = PackagedWorksheets.text("app-output.js");
        WebView[] web = new WebView[1];
        onFx(() -> {
            web[0] = new WebView();
            WorksheetOutput.attach(web[0], new WorksheetOutput((name, bytes) -> saved.complete(name + "=" + new String(bytes, java.nio.charset.StandardCharsets.UTF_8)), () -> printed.complete("yes"), site -> opened.complete(site.toString())), script);
            web[0].getEngine().loadContent("<title>Rack</title><button id=b>x</button><p data-browser-only id=w>x</p><a id=l target=_blank href='https://esasafe.com/role/oesc/'>OESC</a>");
            return "";
        });
        String state = "";
        for (int i = 0; i < 100 && !state.equals("true"); i++) { Thread.sleep(100); state = onFx(() -> String.valueOf(web[0].getEngine().executeScript("!!window.EWBAppOutput&&document.getElementById('w').hidden"))); }
        assertEquals("true", state);
        onFx(() -> { web[0].getEngine().executeScript("var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['{\"feet\":10}'],{type:'application/json'}));a.download='cut/list.json';a.click();window.print();"); return ""; });
        assertEquals("cut-list.json={\"feet\":10}", saved.get(30, TimeUnit.SECONDS));
        assertEquals("yes", printed.get(30, TimeUnit.SECONDS));
        onFx(() -> { web[0].getEngine().executeScript("document.getElementById('l').click()"); return ""; });
        assertEquals("https://esasafe.com/role/oesc/", opened.get(30, TimeUnit.SECONDS));
        assertEquals("Rack", onFx(() -> String.valueOf(web[0].getEngine().executeScript("document.title"))), "the worksheet stays open");
    }

    @Test void onlyWebsitesAreOpened() {
        assertEquals("https://esasafe.com/role/oesc/", WorksheetOutput.website("https://esasafe.com/role/oesc/").toString());
        for (String address : new String[]{"javascript:alert(1)", "file:///etc/hosts", "https://", "https://esasafe.com@evil.invalid/", "not a url", "", null}) org.junit.jupiter.api.Assertions.assertNull(WorksheetOutput.website(address), address);
    }

    @Test void onlyKnownKindsOfFilesAreSaved() {
        assertEquals("Plant 2.xlsx", WorksheetOutput.fileName("Plant 2.xlsx"));
        assertEquals("Plant 2.xml", WorksheetOutput.fileName("Plant 2.xml"));
        assertEquals("-secret.json", WorksheetOutput.fileName("../secret.json"));
        for (String name : new String[]{"run.exe", "page.html", ".xlsx", "", null, "noextension"}) org.junit.jupiter.api.Assertions.assertNull(WorksheetOutput.fileName(name), name);
        assertEquals(120, WorksheetOutput.fileName("a".repeat(300) + ".csv").length());
    }

    private interface Work { String run() throws Exception; }
    private static String onFx(Work work) throws Exception {
        CompletableFuture<String> done = new CompletableFuture<>();
        Platform.runLater(() -> { try { done.complete(work.run()); } catch (Throwable e) { done.completeExceptionally(e); } });
        return done.get(30, TimeUnit.SECONDS);
    }
}
