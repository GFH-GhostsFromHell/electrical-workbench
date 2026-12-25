package com.example.desktop;

import javafx.application.Platform;
import javafx.concurrent.Worker;
import javafx.print.PrinterJob;
import javafx.scene.control.Alert;
import javafx.scene.control.ButtonType;
import javafx.scene.web.WebView;
import javafx.stage.FileChooser;
import netscape.javascript.JSObject;

import java.awt.Desktop;
import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.file.Files;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import java.util.function.BiConsumer;
import java.util.function.Predicate;

/**
 * Gives a packaged worksheet a save window, a print window and visible questions. JavaFX's page view has none of them,
 * so Export and Print did nothing, warnings were hidden and every question was answered No.
 * Public because the page calls it. It cannot read files or choose where they go.
 */
public final class WorksheetOutput {
    private static final Set<String> KINDS = Set.of("xlsx", "xml", "csv", "json", "svg", "png", "txt", "pdf");
    private static final int MAX_BASE64 = 40_000_000;
    private final BiConsumer<String, byte[]> keep;
    private final Runnable paper;
    private final Predicate<URI> browser;

    WorksheetOutput(WebView web) { this((name, bytes) -> choose(web, name, bytes), () -> paper(web), WorksheetOutput::browse); }

    WorksheetOutput(BiConsumer<String, byte[]> keep, Runnable paper, Predicate<URI> browser) { this.keep = keep; this.paper = paper; this.browser = browser; }

    /** Called by app-output.js. The window opens after the page's own code has finished. */
    public void save(String name, String mime, String base64) {
        String file = fileName(name);
        if (file == null || base64 == null || base64.length() > MAX_BASE64) return;
        byte[] bytes;
        try { bytes = Base64.getDecoder().decode(base64); } catch (IllegalArgumentException e) { return; }
        Platform.runLater(() -> keep.accept(file, bytes));
    }

    /** Called by app-output.js. */
    public void print(String title) { Platform.runLater(paper); }

    /** Called by app-output.js for a link to another website. False when no browser could be asked, so the page shows the address. */
    public boolean open(String address) {
        URI site = website(address);
        return site != null && browser.test(site);
    }

    /** An ordinary website address, or null for a file, a script or anything else. */
    static URI website(String address) {
        try {
            URI site = new URI(address == null ? "" : address);
            String scheme = site.getScheme();
            return ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) && site.getHost() != null && site.getRawUserInfo() == null ? site : null;
        } catch (URISyntaxException e) { return null; }
    }

    private static boolean browse(URI site) {
        if (!Desktop.isDesktopSupported() || !Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) return false;
        // Asking the system can take a moment, so the window is not held up.
        Thread ask = new Thread(() -> { try { Desktop.getDesktop().browse(site); } catch (IOException | RuntimeException ignored) { } }, "open-website");
        ask.setDaemon(true);
        ask.start();
        return true;
    }

    /** A plain file name of a kind the worksheets make, or null. */
    static String fileName(String raw) {
        String name = raw == null ? "" : raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-").replaceAll("^[ .]+|[ .]+$", "");
        int dot = name.lastIndexOf('.');
        if (dot < 1 || name.substring(0, dot).isBlank() || !KINDS.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT))) return null;
        return name.length() <= 120 ? name : name.substring(0, 120 - (name.length() - dot)) + name.substring(dot);
    }

    static void attach(WebView web, WorksheetOutput output, String script) {
        // The page only holds a weak reference, so the view keeps this alive.
        web.getProperties().put(WorksheetOutput.class, output);
        web.getEngine().getLoadWorker().stateProperty().addListener((o, was, now) -> {
            // Only this app's own pages get the save and print windows.
            String address = web.getEngine().getLocation();
            if (now != Worker.State.SUCCEEDED || (address != null && address.startsWith("http"))) return;
            ((JSObject) web.getEngine().executeScript("window")).setMember("EWBFiles", output);
            web.getEngine().executeScript(script);
        });
        web.getEngine().setOnAlert(e -> dialog(web, Alert.AlertType.INFORMATION, e.getData()).showAndWait());
        web.getEngine().setConfirmHandler(question -> dialog(web, Alert.AlertType.CONFIRMATION, question).showAndWait().filter(ButtonType.OK::equals).isPresent());
    }

    private static Alert dialog(WebView web, Alert.AlertType type, String text) {
        Alert alert = new Alert(type, text);
        alert.setHeaderText(null);
        if (web.getScene() != null) alert.initOwner(web.getScene().getWindow());
        return alert;
    }

    private static void choose(WebView web, String name, byte[] bytes) {
        FileChooser chooser = new FileChooser();
        chooser.setInitialFileName(name);
        String kind = name.substring(name.lastIndexOf('.') + 1);
        chooser.getExtensionFilters().add(new FileChooser.ExtensionFilter(kind.toUpperCase(Locale.ROOT) + " file", "*." + kind));
        File file = chooser.showSaveDialog(web.getScene() == null ? null : web.getScene().getWindow());
        if (file == null) return;
        try { Files.write(file.toPath(), bytes); }
        catch (IOException e) { dialog(web, Alert.AlertType.ERROR, "The file was not saved: " + e.getMessage()).showAndWait(); }
    }

    private static void paper(WebView web) {
        PrinterJob job = PrinterJob.createPrinterJob();
        if (job == null) { dialog(web, Alert.AlertType.INFORMATION, "No printer was found on this computer.").showAndWait(); return; }
        if (!job.showPrintDialog(web.getScene() == null ? null : web.getScene().getWindow())) { job.cancelJob(); return; }
        web.getEngine().print(job);
        job.endJob();
    }
}
