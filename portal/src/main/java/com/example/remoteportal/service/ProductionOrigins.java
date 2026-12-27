package com.example.remoteportal.service;

import java.util.Set;

/**
 * Public addresses of the one production service. The Render address stays valid because
 * installed apps, saved links and existing Stripe webhooks still use it.
 */
final class ProductionOrigins {
  private static final Set<String> ORIGINS = Set.of(
      "https://electricalworkbench.ca",
      "https://remote-javafx-portal.onrender.com");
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
