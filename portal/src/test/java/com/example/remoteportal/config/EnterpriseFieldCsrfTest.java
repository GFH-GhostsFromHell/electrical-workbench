package com.example.remoteportal.config;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import static org.junit.jupiter.api.Assertions.*;

class EnterpriseFieldCsrfTest {
  private MockHttpServletRequest req(String path){return new MockHttpServletRequest("POST",path);}
  @Test void fieldRoutesNeverReceiveLegacyExemption(){
    assertTrue(SecurityConfig.legacyApiCsrfExempt(req("/api/profile")));
    assertFalse(SecurityConfig.legacyApiCsrfExempt(req("/api/enterprise/field/tasks")));
    assertFalse(SecurityConfig.legacyApiCsrfExempt(req("/api/enterprise/field")));
    assertFalse(SecurityConfig.legacyApiCsrfExempt(req("/api/enterprise/field;foo/tasks")));
    assertFalse(SecurityConfig.legacyApiCsrfExempt(req("/api/enterprise/%66ield/tasks")));
    var context=req("/portal/api/enterprise/field/tasks");context.setContextPath("/portal");
    assertFalse(SecurityConfig.legacyApiCsrfExempt(context));
  }
  @Test void missingTokenRejectedAndValidSessionTokenAccepted() throws Exception {
    var repo=new HttpSessionCsrfTokenRepository();var filter=new CsrfFilter(repo);
    filter.setRequestHandler(new CsrfTokenRequestAttributeHandler());
    filter.setRequireCsrfProtectionMatcher(r->CsrfFilter.DEFAULT_CSRF_MATCHER.matches(r)&&!SecurityConfig.legacyApiCsrfExempt(r));
    var denied=req("/api/enterprise/field/tasks");var response=new MockHttpServletResponse();
    filter.doFilter(denied,response,new MockFilterChain());assertEquals(403,response.getStatus());
    var allowed=req("/api/enterprise/field/tasks");var ok=new MockHttpServletResponse();var token=repo.generateToken(allowed);repo.saveToken(token,allowed,ok);allowed.addHeader(token.getHeaderName(),token.getToken());var chain=new MockFilterChain();
    filter.doFilter(allowed,ok,chain);assertNotNull(chain.getRequest());
  }
}
