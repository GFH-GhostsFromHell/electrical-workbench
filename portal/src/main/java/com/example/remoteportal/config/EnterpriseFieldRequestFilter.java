package com.example.remoteportal.config;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Component
@Order(Ordered.LOWEST_PRECEDENCE - 10)
public class EnterpriseFieldRequestFilter extends OncePerRequestFilter {
  static final int NORMAL_LIMIT=512_000,PHOTO_LIMIT=2_900_000;
  private static String path(HttpServletRequest request){return request.getRequestURI().substring(request.getContextPath().length());}
  @Override protected boolean shouldNotFilter(HttpServletRequest request){
    String path=path(request);
    return !path.startsWith("/api/enterprise/field/")&&!path.equals("/field-operations.html")&&!path.equals("/enterprise-system-designer.html")&&!path.equals("/enterprise-field-demo.html");
  }
  @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain) throws ServletException,IOException{
    response.setHeader("Cache-Control","no-store");
    response.setHeader("Pragma","no-cache");
    response.setHeader("X-Content-Type-Options","nosniff");
    if(!"POST".equals(request.getMethod())){chain.doFilter(request,response);return;}
    String type=request.getContentType(),encoding=request.getHeader("Content-Encoding");
    if(type==null||!type.split(";",2)[0].trim().toLowerCase(Locale.ROOT).equals("application/json")||(encoding!=null&&!encoding.equalsIgnoreCase("identity"))){
      response.sendError(415,"Only uncompressed application/json is supported");return;
    }
    String p=path(request);int limit=p.endsWith("/evidence")||p.endsWith("/nameplate-ocr")?PHOTO_LIMIT:NORMAL_LIMIT;
    if(request.getContentLengthLong()>limit){response.sendError(413,"Enterprise request too large");return;}
    // Bound both declared-length and chunked requests before JSON deserialization.
    byte[] body=request.getInputStream().readNBytes(limit+1);
    if(body.length>limit){response.sendError(413,"Enterprise request too large");return;}
    var wrapper=new HttpServletRequestWrapper(request){
      @Override public int getContentLength(){return body.length;}
      @Override public long getContentLengthLong(){return body.length;}
      @Override public ServletInputStream getInputStream(){
        var in=new ByteArrayInputStream(body);
        return new ServletInputStream(){
          @Override public int read(){return in.read();}
          @Override public int read(byte[] bytes,int off,int len){return in.read(bytes,off,len);}
          @Override public boolean isFinished(){return in.available()==0;}
          @Override public boolean isReady(){return true;}
          @Override public void setReadListener(ReadListener listener){throw new UnsupportedOperationException("Blocking JSON requests only");}
        };
      }
      @Override public BufferedReader getReader(){return new BufferedReader(new InputStreamReader(getInputStream(),StandardCharsets.UTF_8));}
    };
    chain.doFilter(wrapper,response);
  }
}
