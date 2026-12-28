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
    <div style="margin-top:16px;text-align:center;font-size:13px;line-height:1.8">
      <a href="/account.html#signup" style="display:inline-block;padding:10px 2px;color:var(--ewb-accent,#0e7490);font-weight:800;text-decoration:none">Create account</a>
      <span aria-hidden="true" style="color:#cbd5e1;margin:0 7px">•</span>
      <a href="/account.html#forgot-password" style="display:inline-block;padding:10px 2px;color:var(--ewb-muted,#475569);text-decoration:none">Forgot password?</a>
      <span aria-hidden="true" style="color:#cbd5e1;margin:0 7px">•</span>
      <a href="/account.html#forgot-username" style="display:inline-block;padding:10px 2px;color:var(--ewb-muted,#475569);text-decoration:none">Forgot username?</a>
    </div>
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
