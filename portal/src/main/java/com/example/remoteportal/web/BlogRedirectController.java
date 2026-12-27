package com.example.remoteportal.web;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

import java.util.regex.Pattern;

/**
 * Sends /blog to the technical blog, which runs on its own address so that WordPress
 * never shares an origin with signed-in accounts. Without EWB_BLOG_URL, /blog leads to the
 * home page as it did before the blog existed.
 */
@Controller
public class BlogRedirectController {
  private static final Pattern BLOG = Pattern.compile("https://blog\\.electricalworkbench\\.ca/?");
  private final String blog;

  public BlogRedirectController(@Value("${EWB_BLOG_URL:}") String configured) {
    String value = configured == null ? "" : configured.trim();
    // A mistyped setting turns the blog link off. It must not stop the whole app from starting.
    if (!value.isEmpty() && !BLOG.matcher(value).matches()) {
      LoggerFactory.getLogger(BlogRedirectController.class)
          .error("EWB_BLOG_URL is ignored: it must be https://blog.electricalworkbench.ca");
      value = "";
    }
    blog = value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
  }

  @GetMapping({"/blog", "/blog/**"})
  public ResponseEntity<Void> blog(HttpServletRequest request) {
    String target = "/";
    if (!blog.isEmpty()) {
      // Both parts stay percent-encoded, exactly as the browser sent them.
      String path = request.getRequestURI().substring((request.getContextPath() + "/blog").length());
      String query = request.getQueryString();
      target = blog + (path.isEmpty() ? "/" : path) + (query == null ? "" : "?" + query);
    }
    // Temporary, so that turning the blog off again takes effect at once.
    return ResponseEntity.status(HttpStatus.FOUND)
        .header(HttpHeaders.LOCATION, target)
        .header(HttpHeaders.CACHE_CONTROL, "no-store")
        .build();
  }
}
