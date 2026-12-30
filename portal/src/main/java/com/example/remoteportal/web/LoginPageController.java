package com.example.remoteportal.web;

import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Controller
public class LoginPageController {
  private static final String ACCOUNT_LINKS = """
    <nav class="account-links" aria-label="Account help">
      <a href="/account.html#signup">Create account</a>
      <a href="/account.html#verify">Verify email</a>
      <a href="/account.html#forgot-password">Reset password</a>
      <a href="/account.html#forgot-username">Find username</a>
    </nav>
    """;

  private static final String SUPPORT_LINK = "<a href=\"/support.html\">Help";
  private static final String BLOG_LINK = "<a href=\"/blog\">Blog</a> · ";

  private final Resource index;
  private final BlogAddress blog;

  public LoginPageController(ResourceLoader resources, BlogAddress blog) {
    this.blog = blog;
    this.index = resources.getResource("classpath:/static/index.html");
  }

  @GetMapping(value={"/","/index.html"}, produces=MediaType.TEXT_HTML_VALUE)
  @ResponseBody
  public String login() throws IOException {
    String html = index.getContentAsString(StandardCharsets.UTF_8);
    if (!html.contains("/account.html#signup")) {
      html = html.replace("</form>", "</form>\n" + ACCOUNT_LINKS);
    }
    // The link appears only once the blog is on, so it never leads back to this page.
    return blog.isOn() ? html.replace(SUPPORT_LINK, BLOG_LINK + SUPPORT_LINK) : html;
  }
}
