package com.example.desktop;

import javafx.application.Platform;
import javafx.scene.Scene;
import javafx.scene.control.Button;
import javafx.scene.image.WritableImage;
import javafx.scene.layout.HBox;
import org.junit.jupiter.api.Test;

import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RetirementNoticeTest {
    @Test void picksTheInstallerForThePc() {
        assertEquals("https://x.test/api/public/releases/windows/download?arch=x64", RetirementNotice.download("https://x.test/", "AMD64").toString());
        assertEquals("https://x.test/api/public/releases/windows/download?arch=arm64", RetirementNotice.download("https://x.test", "ARMv8 (64-bit) aarch64").toString());
        assertEquals("https://x.test/api/public/releases/windows/download?arch=x64", RetirementNotice.download("https://x.test", null).toString());
        assertTrue(RetirementNotice.details("Synced 24 account collections").contains("Sync now: Synced 24 account collections"));
    }

    @Test void showsTheNoticeAndOpensTheDownload() throws Exception {
        CompletableFuture<Void> ready = new CompletableFuture<>();
        try { Platform.startup(() -> ready.complete(null)); } catch (IllegalStateException running) { ready.complete(null); }
        ready.get(30, TimeUnit.SECONDS); Platform.setImplicitExit(false);
        CompletableFuture<BufferedImage> picture = new CompletableFuture<>(); AtomicInteger opened = new AtomicInteger();
        Platform.runLater(() -> {
            try {
                HBox bar = RetirementNotice.banner(opened::incrementAndGet); WritableImage shot = new Scene(bar, 980, 64).snapshot(null);
                ((Button) bar.getChildren().get(1)).fire();
                int w = (int) shot.getWidth(), h = (int) shot.getHeight(); BufferedImage out = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
                for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) out.setRGB(x, y, shot.getPixelReader().getArgb(x, y));
                picture.complete(out);
            } catch (Throwable ex) { picture.completeExceptionally(ex); }
        });
        BufferedImage image = picture.get(30, TimeUnit.SECONDS);
        assertEquals(1, opened.get()); assertEquals(0xffd479, image.getRGB(2, 2) & 0xffffff);
        Files.createDirectories(Path.of("target")); javax.imageio.ImageIO.write(image, "png", Path.of("target/retirement-notice.png").toFile());
    }
}
