package com.example.remoteportal.web;

import com.example.remoteportal.service.PublicSite;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** What search engines read first. Tools need a sign-in, so only the public pages are offered. */
@RestController
public class SearchEngineController {
  @GetMapping(value = "/robots.txt", produces = MediaType.TEXT_PLAIN_VALUE)
  public String robots() {
    return "User-agent: *\nDisallow: /api/\nDisallow: /login\nDisallow: /oauth2/\n\nSitemap: " + PublicSite.ADDRESS + "/sitemap.xml\n";
  }

  /** Proves to Google Search Console who owns the site. Without it, ownership lapses. */
  @GetMapping(value = "/google9a69fff20bf05fc6.html", produces = MediaType.TEXT_HTML_VALUE)
  public String googleOwnership() { return "google-site-verification: google9a69fff20bf05fc6.html"; }

  @GetMapping(value = "/sitemap.xml", produces = MediaType.APPLICATION_XML_VALUE)
  public String sitemap() {
    return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n"
        + PublicSite.PAGES.stream().map(page -> "  <url><loc>" + PublicSite.ADDRESS + page + "</loc><lastmod>" + PublicSite.UPDATED + "</lastmod></url>\n").collect(Collectors.joining())
        + "</urlset>\n";
  }
}
