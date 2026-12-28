package com.example.remoteportal.config;

import com.example.remoteportal.service.PublicSite;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * The same pages answer at the Render address and with .html. This tells search engines which address to show,
 * so they are not listed twice. The installed apps ignore it.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class SearchEngineHeaders extends OncePerRequestFilter {
  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String canonical = PublicSite.canonical(request.getRequestURI().substring(request.getContextPath().length()));
    if (canonical != null) response.setHeader("Link", "<" + canonical + ">; rel=\"canonical\"");
    chain.doFilter(request, response);
  }
}
