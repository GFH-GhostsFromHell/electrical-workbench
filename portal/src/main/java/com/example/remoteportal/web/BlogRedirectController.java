package com.example.remoteportal.web;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Sends /blog to the technical blog, which runs on its own address so that WordPress
 * never shares an origin with signed-in accounts. Without EWB_BLOG_URL, /blog leads to the
 * home page as it did before the blog existed.
 */
@Controller
public class BlogRedirectController {
  private final BlogAddress blog;

  public BlogRedirectController(BlogAddress blog) { this.blog = blog; }

  @GetMapping({"/blog", "/blog/**"})
  public ResponseEntity<Void> blog(HttpServletRequest request) {
    String target = "/";
    if (blog.isOn()) {
      // Both parts stay percent-encoded, exactly as the browser sent them.
      String path = request.getRequestURI().substring((request.getContextPath() + "/blog").length());
      String query = request.getQueryString();
      target = blog.origin() + (path.isEmpty() ? "/" : path) + (query == null ? "" : "?" + query);
    }
    // Temporary, so that turning the blog off again takes effect at once.
    return ResponseEntity.status(HttpStatus.FOUND)
        .header(HttpHeaders.LOCATION, target)
        .header(HttpHeaders.CACHE_CONTROL, "no-store")
        .build();
  }
}
