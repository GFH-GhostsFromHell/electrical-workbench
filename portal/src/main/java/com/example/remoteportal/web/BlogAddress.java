package com.example.remoteportal.web;

import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.regex.Pattern;

/** Where the technical blog is, or empty while it is switched off. Set EWB_BLOG_URL to switch it on. */
@Component
public class BlogAddress {
  private static final Pattern BLOG = Pattern.compile("https://blog\\.electricalworkbench\\.ca/?");
  private final String origin;

  public BlogAddress(@Value("${EWB_BLOG_URL:}") String configured) {
    String value = configured == null ? "" : configured.trim();
    // A mistyped setting turns the blog off. It must not stop the whole app from starting.
    if (!value.isEmpty() && !BLOG.matcher(value).matches()) {
      LoggerFactory.getLogger(BlogAddress.class)
          .error("EWB_BLOG_URL is ignored: it must be https://blog.electricalworkbench.ca");
      value = "";
    }
    origin = value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
  }

  boolean isOn() { return !origin.isEmpty(); }

  /** The address without a final slash. */
  String origin() { return origin; }
}
