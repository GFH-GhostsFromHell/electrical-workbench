package com.example.remoteportal.web;

import com.example.remoteportal.service.ChatGptWebService;
import com.example.remoteportal.service.PortalStore;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.view.RedirectView;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.util.*;

@RestController
public class ChatGptWebResource {
  private static final String OFF="Ask ChatGPT is turned off for this account.";
  private final ChatGptWebService chatgpt;
  private final PortalStore portal;

  public ChatGptWebResource(ChatGptWebService chatgpt,PortalStore portal){this.chatgpt=chatgpt;this.portal=portal;}

  /** The same ASK_CHATGPT feature the account page and iPhone app already read. On for every tier unless an administrator turned it off. */
  private boolean allowed(Principal principal){return Boolean.TRUE.equals(portal.effective(principal.getName()).get("ASK_CHATGPT"));}
  private void require(Principal principal){if(!allowed(principal))throw new ResponseStatusException(HttpStatus.FORBIDDEN,OFF);}

  @GetMapping("/api/chatgpt/status")
  public ChatGptWebService.WebStatus status(Principal principal){
    ChatGptWebService.WebStatus s=chatgpt.status(principal.getName());
    // A connected person can still see the connection, so they can disconnect it.
    return allowed(principal)?s:new ChatGptWebService.WebStatus(s.configured(),s.planSharingConfigured(),s.connected(),false,s.name(),s.email(),OFF,s.manageUsageUrl());
  }

  @GetMapping("/api/chatgpt/connect")
  public RedirectView connect(Principal principal,HttpSession session){
    if(!allowed(principal))return new RedirectView("/chatgpt.html?error="+encode(OFF));
    try{return new RedirectView(chatgpt.begin(principal.getName(),session.getId()).toString());}
    catch(Exception ex){return new RedirectView("/chatgpt.html?error="+encode(message(ex)));}
  }

  @GetMapping("/api/chatgpt/callback")
  public RedirectView callback(
      Principal principal,
      HttpSession session,
      @RequestParam(required=false) String state,
      @RequestParam(required=false) String code,
      @RequestParam(required=false) String error){
    if(!allowed(principal))return new RedirectView("/chatgpt.html?error="+encode(OFF));
    try{
      chatgpt.complete(principal.getName(),session.getId(),state,code,error);
      return new RedirectView("/chatgpt.html?connected=1");
    }catch(Exception ex){
      return new RedirectView("/chatgpt.html?error="+encode(message(ex)));
    }
  }

  @GetMapping("/api/chatgpt/models")
  public Map<String,Object> models(Principal principal){
    require(principal);
    try{return Map.of("models",chatgpt.models(principal.getName()));}
    catch(Exception ex){throw apiError(ex);}
  }

  public record RespondRequest(String model,List<ChatGptWebService.ChatLine> messages){}

  @PostMapping("/api/chatgpt/respond")
  public Map<String,Object> respond(Principal principal,@RequestBody RespondRequest request){
    require(principal);
    try{return Map.of("text",chatgpt.respond(principal.getName(),request.model(),request.messages()));}
    catch(Exception ex){throw apiError(ex);}
  }

  @PostMapping("/api/chatgpt/disconnect")
  public Map<String,Object> disconnect(Principal principal){chatgpt.disconnect(principal.getName());return Map.of("disconnected",true);}

  private static ResponseStatusException apiError(Exception ex){return new ResponseStatusException(HttpStatus.BAD_REQUEST,message(ex));}
  private static String message(Throwable err){Throwable c=err;while(c.getCause()!=null)c=c.getCause();return c.getMessage()==null?c.toString():c.getMessage();}
  private static String encode(String value){return URLEncoder.encode(value,StandardCharsets.UTF_8);}
}
