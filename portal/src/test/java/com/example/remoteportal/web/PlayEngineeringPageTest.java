package com.example.remoteportal.web;

import com.example.remoteportal.service.PortalStore;
import java.util.Map;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PlayEngineeringPageTest {
  @Test void servesOnlyEntitledAccountsAndRemovesPortalNavigation() {
    var store = mock(PortalStore.class);
    var controller = new EngineeringPowerPageController(store);
    assertEquals(403, controller.playEngineeringPower(null).getStatusCode().value());
    assertEquals(403, controller.playEngineeringPower(() -> "free").getStatusCode().value());
    when(store.effective("subscriber")).thenReturn(Map.of("ENGINEERING_POWER_SYSTEMS", true));
    var response = controller.playEngineeringPower(() -> "subscriber");
    assertEquals(200, response.getStatusCode().value());
    var doc = Jsoup.parse(response.getBody());
    assertFalse(doc.select("script").isEmpty());
    assertTrue(doc.select("a, form, iframe, script[src], link, base").isEmpty());
    assertTrue(doc.text().contains("Power-System Analysis Workbench"));
  }
}
