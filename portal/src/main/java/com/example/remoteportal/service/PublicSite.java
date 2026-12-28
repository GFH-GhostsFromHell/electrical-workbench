package com.example.remoteportal.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The pages anyone can read without an account, for search engines. Everything else needs a sign-in. */
public final class PublicSite {
  /** The address search engines should show. */
  public static final String ADDRESS = ProductionOrigins.CANONICAL;
  public static final List<String> PAGES = List.of("/", "/downloads", "/support", "/privacy", "/terms");
  private static final Map<String, String> SAME_PAGE = new LinkedHashMap<>();
  static {
    PAGES.forEach(page -> SAME_PAGE.put(page, page));
    SAME_PAGE.put("/index.html", "/");
    PAGES.stream().filter(page -> page.length() > 1).forEach(page -> SAME_PAGE.put(page + ".html", page));
  }

  private PublicSite() {}

  /** The one full address for a public page, or null when the page is not for search engines. */
  public static String canonical(String path) {
    String page = SAME_PAGE.get(path);
    return page == null ? null : ADDRESS + page;
  }
}
