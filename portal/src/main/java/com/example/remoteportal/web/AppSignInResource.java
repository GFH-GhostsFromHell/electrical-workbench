package com.example.remoteportal.web;

import com.example.remoteportal.service.AppSignInService;
import com.example.remoteportal.service.ClientAccountStore;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.net.URI;
import java.security.Principal;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.HtmlUtils;

/** The website's half of Continue with Google in the installed apps. See docs/GOOGLE_SIGNIN_SETUP.md. */
@RestController
public class AppSignInResource {
  static final String CHALLENGE = "appSignInChallenge", STATE = "appSignInState", ISSUED = "appSignInIssuedAt", KEEP = "appSignInKeepSession";
  public static final String FINISH = "/app-signed-in";
  private static final long WAIT_SECONDS = 600;
  private final AppSignInService apps;
  private final ClientAccountStore accounts;
  private final ClientRegistrationRepository registrations;

  public AppSignInResource(AppSignInService apps, ClientAccountStore accounts, ClientRegistrationRepository registrations) {
    this.apps = apps; this.accounts = accounts; this.registrations = registrations;
  }

  /** The app opens this in the phone's browser. */
  @GetMapping("/app-sign-in")
  public ResponseEntity<Void> start(@RequestParam String challenge, @RequestParam String state, Principal signedIn, HttpServletRequest request) {
    if (!AppSignInService.validChallenge(challenge) || !AppSignInService.validState(state)) return to("/?googleError=expired");
    if (registrations.findByRegistrationId("google") == null) return to("/?googleError=setup");
    HttpSession session = request.getSession(true);
    session.setAttribute(CHALLENGE, challenge);
    session.setAttribute(STATE, state);
    session.setAttribute(ISSUED, Instant.now().getEpochSecond());
    session.setAttribute(KEEP, signedIn != null);
    return to("/oauth2/authorization/google");
  }

  /** True while an app waits for this browser's sign-in. */
  public static boolean waiting(HttpSession session) {
    if (session == null || !(session.getAttribute(CHALLENGE) instanceof String) || !(session.getAttribute(ISSUED) instanceof Long issued)) return false;
    long age = Instant.now().getEpochSecond() - issued;
    return age >= 0 && age <= WAIT_SECONDS;
  }

  /** The person sees whose account it is and presses the button; nothing opens the app by itself. */
  @GetMapping(FINISH)
  public ResponseEntity<String> finish(Authentication signedIn, HttpServletRequest request) {
    HttpSession session = request.getSession(false);
    boolean client = signedIn != null && signedIn.getAuthorities().stream().anyMatch(a -> "ROLE_CLIENT".equals(a.getAuthority()));
    boolean ready = client && waiting(session);
    String challenge = ready ? (String) session.getAttribute(CHALLENGE) : null, state = ready ? (String) session.getAttribute(STATE) : null;
    boolean keep = session != null && Boolean.TRUE.equals(session.getAttribute(KEEP));
    if (session != null) for (String name : new String[] {CHALLENGE, STATE, ISSUED, KEEP}) session.removeAttribute(name);
    if (!ready) return ResponseEntity.status(HttpStatus.FOUND).location(URI.create("/portal.html")).build();
    Map<String, Object> account = accounts.get(signedIn.getName());
    String code = apps.issueCode((String) account.get("username"), challenge);
    // Naming the package means no other app on the phone can receive the code.
    String open = "intent://google-sign-in?code=" + code + "&state=" + state
        + "#Intent;scheme=com.gfh.electricalworkbench;package=com.gfh.electricalworkbench;end";
    Object email = account.get("email");
    String who = HtmlUtils.htmlEscape(String.valueOf(email == null ? account.get("username") : email));
    // The browser was not signed in before, so it is not left signed in on what may be a shared phone.
    if (!keep) session.invalidate();
    return ResponseEntity.ok().contentType(MediaType.TEXT_HTML).cacheControl(CacheControl.noStore())
        .header("Referrer-Policy", "no-referrer").header("X-Robots-Tag", "noindex").body(PAGE.formatted(who, HtmlUtils.htmlEscape(open)));
  }

  public record Exchange(String code, String verifier) {}

  @PostMapping("/api/public/app-sign-in/exchange")
  public ResponseEntity<Map<String, String>> exchange(@RequestBody Exchange request) {
    try {
      var signedIn = apps.exchange(request.code(), request.verifier());
      return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("username", signedIn.username(), "key", signedIn.key()));
    } catch (IllegalArgumentException refused) {
      return ResponseEntity.badRequest().body(Map.of("message", refused.getMessage()));
    }
  }

  public record End(String key) {}

  @PostMapping("/api/public/app-sign-in/end")
  public ResponseEntity<Void> end(@RequestBody End request) {
    apps.end(request.key());
    return ResponseEntity.noContent().build();
  }

  /** For a lost phone. The header cannot be sent by a form on another website. */
  @PostMapping("/api/profile/app-sign-ins/end-all")
  public ResponseEntity<Void> endAll(Principal signedIn, @RequestHeader(value = "X-Requested-With", required = false) String requestedWith) {
    if (!"XMLHttpRequest".equals(requestedWith)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
    accounts.endAppSignIns(signedIn.getName());
    return ResponseEntity.noContent().build();
  }

  private static ResponseEntity<Void> to(String path) { return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(path)).build(); }

  private static final String PAGE = """
      <!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Return to the app · Electrical Workbench</title><link rel="icon" href="/favicon.svg">
      <script>try{document.documentElement.dataset.ewbTheme=localStorage.getItem("ewb.theme.v1")||"daylight"}catch(e){}</script><link rel="stylesheet" href="/workbench-themes.css">
      <style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;box-sizing:border-box;font-family:Inter,system-ui,sans-serif;background:var(--ewb-bg,#f3f6fa);color:var(--ewb-text,#142a3e)}
      main{width:min(100%%,400px);box-sizing:border-box;padding:24px;border:2px solid var(--ewb-accent,#15597c);border-radius:16px;background:var(--ewb-surface,#fff)}
      h1{font-size:24px;line-height:1.2;margin:16px 0 8px}p{line-height:1.45;overflow-wrap:anywhere}html[data-ewb-theme] body main a#open,a#open{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:10px;background:var(--ewb-accent,#15597c)!important;color:var(--ewb-accent-text,#fff)!important;font-weight:650;text-decoration:none}</style></head>
      <body><main><img src="/favicon.svg" alt="" width="48" height="48"><h1>Open the app to finish</h1>
      <p>Sign in to the Electrical Workbench app as <strong>%s</strong>?</p><a id="open" href="%s">Open Electrical Workbench</a>
      <p>If you did not start this from the app, close this page.</p></main></body></html>
      """;
}
