package com.example.remoteportal;

import com.example.remoteportal.web.ReleaseResourceFixture;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ReleaseResourceTest {
    private static final String SITE = "https://github.com/GFH-GhostsFromHell/electrical-workbench/releases";

    private static String release(String tag, String... names) {
        StringBuilder assets = new StringBuilder();
        for (String name : names) assets.append(assets.isEmpty() ? "" : ",").append("{\"name\":\"" + name + "\",\"browser_download_url\":\"" + SITE + "/download/" + tag + "/" + name + "\",\"digest\":\"sha256:ab\",\"size\":5}");
        return "{\"html_url\":\"" + SITE + "/tag/" + tag + "\",\"published_at\":\"2026-12-25T00:00:00Z\",\"assets\":[" + assets + "]}";
    }
    private static String tags(String... names) {
        StringBuilder out = new StringBuilder();
        for (String name : names) out.append(out.isEmpty() ? "" : ",").append("{\"ref\":\"refs/tags/" + name + "\"}");
        return "[" + out + "]";
    }
    private static String location(ResponseEntity<Void> answer) { assertEquals(302, answer.getStatusCode().value()); return String.valueOf(answer.getHeaders().getLocation()); }

    @Test void windowsDownloadIsTheHighestPublishedVersion() {
        var releases = new ReleaseResourceFixture(Map.of(
            "git/matching-refs/tags/windows-v", tags("windows-v0.8.9", "windows-v0.8.10", "windows-v0.8.11", "windows-vNext"),
            "releases/tags/windows-v0.8.10", release("windows-v0.8.10", "ElectricalWorkbench-0.8.10-x64.msi", "ElectricalWorkbench-0.8.10-arm64.msi"),
            "releases/tags/windows-v0.8.9", release("windows-v0.8.9", "ElectricalWorkbench-0.8.9-x64.msi")));
        assertEquals(SITE + "/download/windows-v0.8.10/ElectricalWorkbench-0.8.10-x64.msi", location(releases.windowsDownload("x64")));
        assertEquals(SITE + "/download/windows-v0.8.10/ElectricalWorkbench-0.8.10-arm64.msi", location(releases.windowsDownload("ARM64")));
        int asked = releases.calls; releases.windowsDownload("anything"); assertEquals(asked, releases.calls, "answers are kept");
    }

    @Test void windowsDownloadFallsBackToTheReleasePage() {
        var releases = new ReleaseResourceFixture(Map.of());
        assertEquals(SITE, location(releases.windowsDownload("x64")));
        int asked = releases.calls; assertEquals(SITE, location(releases.windowsDownload("x64"))); assertEquals(asked, releases.calls, "a failure is not repeated at once");
        var elsewhere = new ReleaseResourceFixture(Map.of("git/matching-refs/tags/windows-v", tags("windows-v1.0.0"),
            "releases/tags/windows-v1.0.0", release("windows-v1.0.0", "ElectricalWorkbench-1.0.0-x64.msi").replace("https://github.com/GFH-GhostsFromHell/", "https://github.com/other/")));
        assertEquals(SITE, location(elsewhere.windowsDownload("x64")));
    }

    @Test void oldJavaFxCopiesStillFindTheLastRelease() {
        var releases = new ReleaseResourceFixture(Map.of("git/matching-refs/tags/client-v", tags("client-v0.1.99", "client-v0.1.618"),
            "releases/tags/client-v0.1.618", release("client-v0.1.618", "RemoteJavaFXClient-Setup.msi")));
        Map<?, ?> body = (Map<?, ?>) releases.desktop("stable").getBody();
        assertEquals("0.1.618", body.get("version")); assertEquals("ab", body.get("sha256")); assertEquals("stable", body.get("channel"));
        assertEquals(SITE + "/download/client-v0.1.618/RemoteJavaFXClient-Setup.msi", body.get("downloadUrl"));
    }
}
