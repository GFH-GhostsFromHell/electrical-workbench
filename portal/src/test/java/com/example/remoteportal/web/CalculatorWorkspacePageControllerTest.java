package com.example.remoteportal.web;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mock.web.MockHttpServletResponse;
import java.nio.charset.StandardCharsets;
import static org.junit.jupiter.api.Assertions.*;

class CalculatorWorkspacePageControllerTest {
  @Test void liveControllerServesExactlyTheBrowserTestedWorkspace() throws Exception {
    var response = new MockHttpServletResponse();
    var actual = new CalculatorWorkspacePageController().calculatorWorkspace(response);
    try (var in = new ClassPathResource("static/calculators.html").getInputStream()) {
      assertEquals(new String(in.readAllBytes(), StandardCharsets.UTF_8), actual);
    }
    assertTrue(actual.contains("/calculation-results.js?v=4"));
    assertTrue(actual.contains("/calculation-results.css?v=5"));
    assertFalse(actual.contains("function enhanceMotors()"));
    assertTrue(response.getHeader("Cache-Control").contains("no-store"));
  }
}
