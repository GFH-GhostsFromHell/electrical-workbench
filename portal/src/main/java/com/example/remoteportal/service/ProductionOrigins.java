package com.example.remoteportal.service;

import java.util.Set;

/**
 * Public addresses of the one production service. The Render address stays valid because
 * installed apps, saved links and existing Stripe webhooks still use it.
 * Every server default comes from here. Set APP_BASE_URL to override it for one deployment.
 */
final class ProductionOrigins {
  /** Where people are sent. */
  static final String CANONICAL = "https://electricalworkbench.ca";
  /** Still answers for apps installed before the move. Never disable or redirect it. */
  static final String FORMER = "https://remote-javafx-portal.onrender.com";
  private static final Set<String> ORIGINS = Set.of(CANONICAL, FORMER);
  /** Includes www, which only redirects, so a sandbox can never claim any production name. */
  private static final Set<String> HOSTS = Set.of(
      "electricalworkbench.ca",
      "www.electricalworkbench.ca",
      "remote-javafx-portal.onrender.com");

  private ProductionOrigins() {}

  static boolean isOrigin(String origin) {
    return origin != null && ORIGINS.contains(origin);
  }

  static boolean isHost(String host) {
    return host != null && HOSTS.contains(host.toLowerCase(java.util.Locale.ROOT));
  }
}
