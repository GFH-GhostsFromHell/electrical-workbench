package com.example.remoteportal.service;

import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import java.time.LocalDate;
import java.time.Instant;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import static org.junit.jupiter.api.Assertions.*;

class ElectricalNewsServiceTest {
    private static final String BASE = "https://esasafe.com/electrical-products/bulletins/";
    private static final String LISTING = """
      <table><tr><th></th><th>Bulletin Number</th><th>Bulletin Title/Description</th><th>Release Date</th></tr>
      <tr><td>2-03</td><td><a href="/assets/02-03-1.pdf">Download 02-03-*</a></td><td>Notification guidance</td><td>2025-05</td></tr>
      <tr><td>10-22</td><td><a href="/assets/10-22-1.pdf">Download 10-22-*</a></td><td>Grounding requirements</td><td>2026-10</td></tr>
      <tr><td>99-99</td><td><a href="https://untrusted.example/test.pdf">Download</a></td><td>External</td><td>2026-11</td></tr>
      </table>
      """;
    @Test void currentAndLegacyListingsPreserveOfficialMetadata() {
        var service = new ElectricalNewsService(url -> Jsoup.parse("", url));
        try {
            var items = service.parsePublicBulletins(Jsoup.parse(LISTING, BASE));
            assertEquals(2, items.size());
            assertEquals("10-22", items.get(1).bulletinNumber());
            assertEquals("Grounding requirements", items.get(1).title());
            assertEquals(LocalDate.of(2026,10,1), items.get(1).sortDate());
            assertEquals("October 2026", items.get(1).dateLabel());
            assertFalse(items.get(1).severityOfficial());
            assertEquals("https://esasafe.com/assets/10-22-1.pdf", items.get(1).url());
            var legacy = service.parsePublicBulletins(Jsoup.parse("<table><tr><td><a href='/02-21-7.pdf'>Download</a></td><td>Legacy title</td></tr></table>", BASE));
            assertEquals(1, legacy.size());
            assertNull(legacy.getFirst().sortDate());
            assertEquals("2-21-7", legacy.getFirst().bulletinNumber());
        } finally { service.close(); }
    }
    @Test void failedOrEmptyListingRetainsPreviousEntriesAndReportsFailure() {
        var fail = new AtomicBoolean(false);
        var service = new ElectricalNewsService(url -> Jsoup.parse(url.equals(BASE) && !fail.get() ? LISTING : "", url));
        try {
            service.refreshSafely();
            var initial = service.current();
            assertEquals(2, initial.items().size());
            assertEquals("10-22", initial.items().getFirst().bulletinNumber());
            fail.set(true);
            service.refreshSafely();
            var after = service.current();
            assertEquals(initial.items(), after.items());
            assertTrue(after.status().contains("previously retrieved"));
        } finally { service.close(); }
    }
    @Test void initialRequestReturnsWithoutWaitingForNetwork() throws Exception {
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var service = new ElectricalNewsService(url -> {
            entered.countDown();
            try { release.await(5, TimeUnit.SECONDS); }
            catch (InterruptedException ex) { Thread.currentThread().interrupt(); }
            return Jsoup.parse(LISTING, url);
        });
        try {
            var first = service.current();
            assertEquals(Instant.EPOCH, first.polledAt());
            assertTrue(entered.await(2, TimeUnit.SECONDS));
            assertEquals(Instant.EPOCH, service.current().polledAt());
        } finally { release.countDown(); service.close(); }
    }
}
