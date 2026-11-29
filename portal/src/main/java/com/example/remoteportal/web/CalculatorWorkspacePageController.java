package com.example.remoteportal.web;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Controller
public class CalculatorWorkspacePageController {

  @GetMapping(value = "/calculators.html", produces = MediaType.TEXT_HTML_VALUE)
  @ResponseBody
  public String calculatorWorkspace(HttpServletResponse response) throws IOException {
    response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    response.setHeader("Pragma", "no-cache");
    response.setDateHeader("Expires", 0);

    // The canonical workspace now owns all motor, tap, box-fill and bending
    // navigation. Do not append the obsolete, separately maintained JS
    // calculators: they can replace canonical result nodes after page load.
    ClassPathResource resource = new ClassPathResource("static/calculators.html");
    try (var in = resource.getInputStream()) {
      return new String(in.readAllBytes(), StandardCharsets.UTF_8);
    }
  }
}
