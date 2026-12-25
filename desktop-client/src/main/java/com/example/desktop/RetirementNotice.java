package com.example.desktop;

import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.control.Button;
import javafx.scene.control.Label;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Priority;
import javafx.scene.layout.Region;

import java.net.URI;
import java.util.Locale;

/** This app was retired on 2026-12-24 at the owner's request. It keeps working and points to the new Windows app. */
final class RetirementNotice {
    static final String TEXT = "This app is retired and won't get new features. The new Electrical Workbench for Windows replaces it.";
    private RetirementNotice() {}

    /** The portal sends this address to the newest installer for the PC's processor. */
    static URI download(String portal, String processor) {
        String arch = processor != null && processor.toLowerCase(Locale.ROOT).matches(".*(arm64|aarch64).*") ? "arm64" : "x64";
        return URI.create(portal.replaceAll("/+$", "") + "/api/public/releases/windows/download?arch=" + arch);
    }

    /** What to know before switching. The sync line is the app's own live status. */
    static String details(String syncStatus) {
        return """
            1. Install the new app and sign in with the same account.
            2. Check that your saved records are there.
            3. Then remove this app from Windows Settings.

            Saved records move through your account. Favourites, colour theme and anything not yet synced do not.

            Sync now: %s

            The installer is not code-signed yet, so Windows may show a warning.""".formatted(syncStatus);
    }

    static HBox banner(Runnable open) {
        Label text = new Label(TEXT);
        text.setWrapText(true); text.setMinHeight(Region.USE_PREF_SIZE); text.setMaxWidth(Double.MAX_VALUE);
        text.setStyle("-fx-text-fill:#3b2500;-fx-font-size:14px;-fx-font-weight:bold;"); HBox.setHgrow(text, Priority.ALWAYS);
        Button get = new Button("Get the new app");
        get.setMinWidth(Region.USE_PREF_SIZE); get.setMinHeight(44); get.setOnAction(e -> open.run());
        get.setStyle("-fx-background-color:#3b2500;-fx-text-fill:#ffffff;-fx-font-weight:bold;-fx-background-radius:8;-fx-padding:8 16;");
        HBox bar = new HBox(16, text, get);
        bar.setAlignment(Pos.CENTER_LEFT); bar.setPadding(new Insets(8, 18, 8, 18)); bar.setStyle("-fx-background-color:#ffd479;");
        return bar;
    }
}
