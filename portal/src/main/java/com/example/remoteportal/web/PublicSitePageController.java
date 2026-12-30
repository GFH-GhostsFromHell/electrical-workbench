package com.example.remoteportal.web;

import com.example.remoteportal.service.PublicSite;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.server.ResponseStatusException;

/** Short public addresses. The existing .html addresses keep working for installed apps and store listings. */
@Controller
public class PublicSitePageController {
  @GetMapping("/downloads") public String downloads() { return "forward:/downloads.html"; }
  /** Pages about the calculators, made by scripts/generate-public-tool-pages.cjs. The calculators need a sign-in. */
  @GetMapping("/tools") public String tools() { return "forward:/tools/index.html"; }
  @GetMapping("/tools/{page:[a-z0-9-]+}") public String tool(@PathVariable("page") String page) {
    if (!PublicSite.PAGES.contains("/tools/" + page)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    return "forward:/tools/" + page + ".html";
  }
  @GetMapping("/testers") public String testers() { return "forward:/testers.html"; }
  @GetMapping("/privacy") public String privacy() { return "forward:/privacy.html"; }
  @GetMapping("/terms") public String terms() { return "forward:/terms.html"; }
  @GetMapping("/support") public String support() { return "forward:/support.html"; }
}
