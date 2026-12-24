package com.example.desktop;

import javafx.scene.Node;
import javafx.scene.control.Label;
import javafx.scene.web.WebEngine;
import javafx.scene.web.WebView;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The website's worksheets and CEC arithmetic from this app's own files. Nothing here needs a connection. */
final class PackagedWorksheets {
    private static final String ROOT = "/visual-tools/";
    private static final Pattern TAG = Pattern.compile("<(?:script|link)\\b[^>]*>", Pattern.CASE_INSENSITIVE);
    private static final Pattern FILE = Pattern.compile("(\\b(?:src|href)\\s*=\\s*\")/?([a-z0-9-]+\\.(?:js|css))(?:\\?[^\"]*)?\"");
    private static WebEngine calculator;

    private PackagedWorksheets() {}

    static String page(String route) { return route.replaceFirst("^/", "").split("[?#]", 2)[0]; }

    static boolean has(String route) {
        String page = page(route);
        return page.matches("[a-z0-9-]+\\.html") && PackagedWorksheets.class.getResource(ROOT + page) != null;
    }

    static String text(String name) throws IOException {
        try (InputStream in = PackagedWorksheets.class.getResourceAsStream(ROOT + name)) {
            if (in == null) throw new IOException("Packaged file missing: " + name);
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    /** True when the CEC arithmetic for this endpoint is packaged. */
    static boolean calculates(String endpoint) {
        return Boolean.TRUE.equals(engine().executeScript("EWBOfflineCalculators.routes.includes(" + quoted(route(endpoint)) + ")"));
    }

    /** Runs one worksheet. Call on the JavaFX thread. An entry that cannot be used gives a readable message. */
    static String calculate(String endpoint, String request) {
        String answer = String.valueOf(engine().executeScript("(function(){try{return 'A'+JSON.stringify(EWBOfflineCalculators.calculate(" + quoted(route(endpoint)) + ",JSON.parse(" + quoted(request) + ")))}catch(e){return 'E'+e.message}})()"));
        if (answer.startsWith("A")) return answer.substring(1);
        throw new IllegalArgumentException(answer.substring(1));
    }

    private static String route(String endpoint) { return endpoint.trim().replaceFirst("^/?(?:api/calculators/)?", ""); }

    private static String quoted(String value) {
        try { return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(value).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"); }
        catch (IOException e) { throw new IllegalStateException(e); }
    }

    private static WebEngine engine() {
        if (calculator == null) try {
            WebEngine engine = new WebEngine();
            engine.executeScript(text("offline-calculators.js"));
            calculator = engine;
        } catch (IOException e) { throw new IllegalStateException(e); }
        return calculator;
    }

    /** Opens a packaged worksheet. Links to pages that are not packaged go to {@code elsewhere}. */
    static Node open(String route, Consumer<String> elsewhere) {
        try {
            Path folder = Path.of(System.getProperty("user.home"), ".electrical-workbench", "worksheets");
            Files.createDirectories(folder);
            unpack(page(route), folder, new HashSet<>());
            WebView web = new WebView();
            WebEngine engine = web.getEngine();
            engine.setUserDataDirectory(folder.resolve("web-data").toFile());
            engine.locationProperty().addListener((o, was, now) -> {
                if (now == null || !now.startsWith("file:") || now.startsWith(folder.toUri().toString())) return;
                // A worksheet link such as /circuit-sizing.html points at the disk root here.
                URI link = URI.create(now);
                String next = "/" + Path.of(link.getPath()).getFileName() + (link.getRawQuery() == null ? "" : "?" + link.getRawQuery()) + (link.getRawFragment() == null ? "" : "#" + link.getRawFragment());
                javafx.application.Platform.runLater(() -> { engine.getLoadWorker().cancel(); elsewhere.accept(next); });
            });
            WorksheetOutput.attach(web, new WorksheetOutput(web), text("app-output.js"));
            engine.load(folder.toUri() + route.replaceFirst("^/", ""));
            return web;
        } catch (IOException e) { return new Label("Worksheet unavailable: " + e.getMessage()); }
    }

    private static void unpack(String name, Path folder, Set<String> done) throws IOException {
        if (!done.add(name)) return;
        String body = text(name);
        if (name.endsWith(".html")) {
            StringBuilder local = new StringBuilder();
            Matcher tags = TAG.matcher(body);
            while (tags.find()) {
                Matcher file = FILE.matcher(tags.group());
                String tag = tags.group();
                if (file.find()) { unpack(file.group(2), folder, done); tag = file.replaceFirst(Matcher.quoteReplacement(file.group(1) + file.group(2) + "\"")); }
                tags.appendReplacement(local, Matcher.quoteReplacement(tag));
            }
            body = tags.appendTail(local).toString();
        }
        Files.writeString(folder.resolve(name), body);
    }
}
