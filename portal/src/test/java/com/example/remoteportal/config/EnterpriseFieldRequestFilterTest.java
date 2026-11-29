package com.example.remoteportal.config;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;
import jakarta.servlet.http.HttpServletRequest;
import static org.junit.jupiter.api.Assertions.*;
class EnterpriseFieldRequestFilterTest {
 private final EnterpriseFieldRequestFilter filter=new EnterpriseFieldRequestFilter();
 private MockHttpServletRequest request(String path,byte[] data){var r=new MockHttpServletRequest("POST",path);r.setContentType("application/json");r.setContent(data);return r;}
 @Test void normalRequestIsBoundedAndPreserved() throws Exception{
  var r=request("/api/enterprise/field/tasks","{\"title\":\"demo\"}".getBytes());var res=new MockHttpServletResponse();
  filter.doFilter(r,res,(req,response)->assertEquals("{\"title\":\"demo\"}",new String(req.getInputStream().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8)));
  assertEquals("no-store",res.getHeader("Cache-Control"));
 }
 @Test void oversizedAndCompressedRequestsRejected() throws Exception{
  var r=request("/api/enterprise/field/tasks",new byte[EnterpriseFieldRequestFilter.NORMAL_LIMIT+1]);var res=new MockHttpServletResponse();
  filter.doFilter(r,res,(a,b)->fail("Oversized request reached controller"));assertEquals(413,res.getStatus());
  var photo=request("/api/enterprise/field/tasks/x/nameplate-ocr",new byte[EnterpriseFieldRequestFilter.PHOTO_LIMIT+1]);var res2=new MockHttpServletResponse();
  filter.doFilter(photo,res2,(a,b)->fail("Oversized image reached controller"));assertEquals(413,res2.getStatus());
  var compressed=request("/api/enterprise/field/tasks",new byte[2]);compressed.addHeader("Content-Encoding","gzip");var res3=new MockHttpServletResponse();
  filter.doFilter(compressed,res3,(a,b)->fail("Compressed request reached controller"));assertEquals(415,res3.getStatus());
 }
 @Test void existingCalculatorsUnaffected() throws Exception{
  var r=request("/api/calculators/test",new byte[EnterpriseFieldRequestFilter.NORMAL_LIMIT+1]);var res=new MockHttpServletResponse();var chain=new MockFilterChain();filter.doFilter(r,res,chain);assertNotNull(chain.getRequest());assertNull(res.getHeader("Cache-Control"));
 }
 @Test void chunkedBodyIsBounded() throws Exception {
  var r=new MockHttpServletRequest("POST","/api/enterprise/field/tasks"){
    @Override public long getContentLengthLong(){return -1;}
    @Override public int getContentLength(){return -1;}
  };
  r.setContentType("application/json");r.setContent(new byte[EnterpriseFieldRequestFilter.NORMAL_LIMIT+1]);var res=new MockHttpServletResponse();filter.doFilter(r,res,(a,b)->fail("Oversized stream reached controller"));assertEquals(413,res.getStatus());
 }
}
