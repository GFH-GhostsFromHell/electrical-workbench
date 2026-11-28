package com.example.desktop;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.jna.platform.win32.Crypt32Util;
import java.nio.file.*;
import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/** Windows DPAPI CurrentUser storage; no plaintext credential files or command arguments. */
final class RememberedDesktopSession {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String FILE = "remembered-session-v1.dpapi";
    record Saved(String username, String password, JsonNode bootstrap) {}
    private RememberedDesktopSession() {}
    private static boolean windows() {
        return System.getProperty("os.name", "").toLowerCase(Locale.ROOT).startsWith("windows");
    }
    private static Path path() {
        String local = System.getenv("LOCALAPPDATA");
        if (local == null || local.isBlank()) throw new IllegalStateException("Local app data unavailable");
        return Path.of(local, "ElectricalWorkbench", FILE);
    }
    static JsonNode verifiedBootstrap(JsonNode node) {
        if (node == null || !node.path("user").isObject()
            || node.path("user").path("username").asText("").isBlank()
            || !node.path("user").path("enabled").asBoolean(true))
            throw new IllegalArgumentException("Invalid account response");
        return node;
    }
    static synchronized Optional<Saved> load(String origin) {
        if (!windows()) return Optional.empty();
        byte[] plain = null;
        try {
            Path file = path();
            if (!Files.isRegularFile(file) || Files.size(file) > 4_000_000) return Optional.empty();
            plain = Crypt32Util.cryptUnprotectData(Files.readAllBytes(file));
            JsonNode item = JSON.readTree(plain);
            if (!origin.equals(item.path("origin").asText()) || !origin.startsWith("https://")) return Optional.empty();
            String name = item.path("username").asText(""), password = item.path("password").asText("");
            JsonNode profile = verifiedBootstrap(item.path("bootstrap"));
            if (name.isBlank() || password.isEmpty() || !name.equals(profile.path("user").path("username").asText())) return Optional.empty();
            return Optional.of(new Saved(name, password, profile));
        } catch (Exception | LinkageError ex) { return Optional.empty(); }
        finally { if (plain != null) Arrays.fill(plain, (byte)0); }
    }
    static synchronized boolean save(String origin, String user, String password, JsonNode bootstrap) {
        if (!windows() || !origin.startsWith("https://")) return false;
        Path temp = null;
        byte[] plain = null;
        try {
            verifiedBootstrap(bootstrap);
            if (!user.equals(bootstrap.path("user").path("username").asText()) || password.isEmpty()) return false;
            plain = JSON.writeValueAsBytes(JSON.createObjectNode().put("origin",origin)
                .put("username",user).put("password",password).set("bootstrap",bootstrap));
            byte[] encrypted = Crypt32Util.cryptProtectData(plain);
            Path target = path();
            Files.createDirectories(target.getParent());
            temp = Files.createTempFile(target.getParent(), "session-", ".tmp");
            Files.write(temp, encrypted);
            try { Files.move(temp,target,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING); }
            catch (AtomicMoveNotSupportedException ex) { Files.move(temp,target,StandardCopyOption.REPLACE_EXISTING); }
            return true;
        } catch (Exception | LinkageError ex) { return false; }
        finally {
            if (plain != null) Arrays.fill(plain,(byte)0);
            if (temp != null) try { Files.deleteIfExists(temp); } catch (Exception ignored) {}
        }
    }
    static synchronized void clear() {
        if (!windows()) return;
        try { Files.deleteIfExists(path()); } catch (Exception ignored) {}
    }
}
