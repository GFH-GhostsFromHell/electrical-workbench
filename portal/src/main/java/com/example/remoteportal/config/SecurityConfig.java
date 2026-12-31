package com.example.remoteportal.config;

import com.example.remoteportal.service.AppSignInService;
import com.example.remoteportal.service.ClientAccountStore;
import com.example.remoteportal.service.GoogleAccountException;
import com.example.remoteportal.web.AppSignInResource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.client.registration.*;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.oidc.user.*;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import jakarta.servlet.http.HttpSession;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;

import java.util.*;

@Configuration
public class SecurityConfig {
  @Bean PasswordEncoder encoder(){return new BCryptPasswordEncoder();}

  @Bean
  ClientRegistrationRepository clientRegistrationRepository(
      @Value("${GOOGLE_CLIENT_ID:}") String clientId,
      @Value("${GOOGLE_CLIENT_SECRET:}") String clientSecret) {
    if (clientId == null || clientId.isBlank() || clientSecret == null || clientSecret.isBlank()) {
      return registrationId -> null;
    }
    ClientRegistration google = CommonOAuth2Provider.GOOGLE.getBuilder("google")
        .clientId(clientId.trim())
        .clientSecret(clientSecret.trim())
        .redirectUri("{baseUrl}/login/oauth2/code/{registrationId}")
        .scope("openid", "profile", "email")
        .build();
    return new InMemoryClientRegistrationRepository(google);
  }

  @Bean
  OAuth2UserService<OidcUserRequest, OidcUser> googleOidcUserService(ClientAccountStore accounts) {
    OidcUserService delegate = new OidcUserService();
    return request -> {
      OidcUser google = delegate.loadUser(request);
      if (!Boolean.TRUE.equals(google.getEmailVerified())
          || google.getEmail() == null || google.getEmail().isBlank()) {
        throw new OAuth2AuthenticationException(new OAuth2Error("unverified_email"),
            "The Google account must provide a verified email address.");
      }

      String localUsername;
      try {
        HttpSession session = null;
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes webRequest)
          session = webRequest.getRequest().getSession(false);

        String pending = session == null ? null : (String) session.getAttribute("googleLinkAccount");
        Long issued = session == null ? null : (Long) session.getAttribute("googleLinkIssuedAt");
        if (pending != null) {
          // Single-use link request made after the user re-entered their password.
          session.removeAttribute("googleLinkAccount");
          session.removeAttribute("googleLinkIssuedAt");
          if (issued == null || issued > Instant.now().getEpochSecond()
              || Instant.now().getEpochSecond() - issued > 300)
            throw new GoogleAccountException(GoogleAccountException.Reason.EXPIRED,"The Google linking request expired. Start again from your profile.");
          localUsername = accounts.linkGoogleAccount(pending, google.getEmail(), google.getSubject());
        } else {
          GooglePending.clear(session);
          try {
            localUsername = accounts.ensureGoogleAccount(google.getEmail(), google.getFullName(), google.getSubject(), google.getClaimAsString("hd"));
          } catch (GoogleAccountException refused) {
            if (refused.reason() == GoogleAccountException.Reason.CONFIRM)
              GooglePending.remember(session, google.getEmail(), google.getSubject());
            throw refused;
          }
        }
      } catch (RuntimeException failure) {
        throw new OAuth2AuthenticationException(new OAuth2Error("google_account_unavailable"),
            "Google sign-in could not be completed. If you have a password account, sign in first and connect Google from your profile.",
            failure);
      }

      Set<GrantedAuthority> authorities = new LinkedHashSet<>(google.getAuthorities());
      authorities.add(new SimpleGrantedAuthority("ROLE_CLIENT"));
      // Spring's default Google principal name is the OIDC subject or email.
      // All existing portal APIs use the LOCAL username as their account key.
      // Expose the local username while preserving signed Google ID token claims.
      if (google.getUserInfo() != null)
        return new LocalOidcUser(authorities, google.getIdToken(), google.getUserInfo(), localUsername);
      return new LocalOidcUser(authorities, google.getIdToken(), localUsername);
    };
  }

  /**
   * A finished Google sign-in waiting for the password of the account that has the same email.
   * It stays in this server session only, for ten minutes, and is used once.
   */
  static final class GooglePending {
    static final String EMAIL = "googlePendingEmail", SUBJECT = "googlePendingSubject", ISSUED = "googlePendingIssuedAt";
    static void remember(HttpSession session, String email, String subject) {
      if (session == null) return;
      session.setAttribute(EMAIL, email);
      session.setAttribute(SUBJECT, subject);
      session.setAttribute(ISSUED, Instant.now().getEpochSecond());
    }
    static void clear(HttpSession session) {
      if (session == null) return;
      session.removeAttribute(EMAIL);
      session.removeAttribute(SUBJECT);
      session.removeAttribute(ISSUED);
    }
    /** After a correct password. The store connects it only if this account has that same email. Never stops the sign-in. */
    static void connect(HttpSession session, org.springframework.security.core.Authentication signedIn, ClientAccountStore accounts) {
      if (session == null || !(session.getAttribute(SUBJECT) instanceof String subject)) return;
      String email = (String) session.getAttribute(EMAIL);
      Long issued = (Long) session.getAttribute(ISSUED);
      clear(session);
      long age = issued == null ? -1 : Instant.now().getEpochSecond() - issued;
      if (age < 0 || age > 600 || signedIn.getAuthorities().stream().noneMatch(a -> "ROLE_CLIENT".equals(a.getAuthority()))) return;
      try {
        accounts.linkGoogleAccount(signedIn.getName(), email, subject);
      } catch (RuntimeException refused) {
        LOG.warn("Google was not connected after the password: {}", refused instanceof GoogleAccountException g ? g.reason() : refused.getClass().getSimpleName());
      }
    }
  }

  /** Lets an installed app sign in with its own key where a password goes. Anything else is left to the password check. */
  static final class AppKeyProvider implements org.springframework.security.authentication.AuthenticationProvider {
    private final AppSignInService apps;
    AppKeyProvider(AppSignInService apps) { this.apps = apps; }
    @Override public org.springframework.security.core.Authentication authenticate(org.springframework.security.core.Authentication given) {
      if (!(given.getCredentials() instanceof String key) || !key.startsWith(AppSignInService.KEY_PREFIX)) return null;
      UserDetails account = apps.signIn(given.getName(), key);
      if (account == null) return null;
      var signedIn = org.springframework.security.authentication.UsernamePasswordAuthenticationToken.authenticated(account, null, account.getAuthorities());
      signedIn.setDetails(given.getDetails());
      return signedIn;
    }
    @Override public boolean supports(Class<?> type) {
      return org.springframework.security.authentication.UsernamePasswordAuthenticationToken.class.isAssignableFrom(type);
    }
  }

  /** Phones often hold several Google accounts, so Google asks which one when an app started the sign-in. */
  static final class ChooseAccountForApps implements OAuth2AuthorizationRequestResolver {
    private final DefaultOAuth2AuthorizationRequestResolver usual;
    ChooseAccountForApps(ClientRegistrationRepository registrations) {
      usual = new DefaultOAuth2AuthorizationRequestResolver(registrations, "/oauth2/authorization");
    }
    @Override public OAuth2AuthorizationRequest resolve(jakarta.servlet.http.HttpServletRequest request) { return ask(request, usual.resolve(request)); }
    @Override public OAuth2AuthorizationRequest resolve(jakarta.servlet.http.HttpServletRequest request, String id) { return ask(request, usual.resolve(request, id)); }
    private static OAuth2AuthorizationRequest ask(jakarta.servlet.http.HttpServletRequest request, OAuth2AuthorizationRequest made) {
      if (made == null || !AppSignInResource.waiting(request.getSession(false))) return made;
      return OAuth2AuthorizationRequest.from(made).additionalParameters(p -> p.put("prompt", "select_account")).build();
    }
  }

  static final class LocalOidcUser extends DefaultOidcUser {
    private final String localUsername;
    LocalOidcUser(Collection<? extends GrantedAuthority> authorities,
        org.springframework.security.oauth2.core.oidc.OidcIdToken idToken,
        org.springframework.security.oauth2.core.oidc.OidcUserInfo info,
        String localUsername) {
      super(authorities, idToken, info, "sub");
      this.localUsername=localUsername;
    }
    LocalOidcUser(Collection<? extends GrantedAuthority> authorities,
        org.springframework.security.oauth2.core.oidc.OidcIdToken idToken, String localUsername) {
      super(authorities, idToken, "sub");
      this.localUsername=localUsername;
    }
    @Override public String getName() { return localUsername; }
  }

  @Bean
  UserDetailsService users(
      @Value("${app.admin.username:admin}") String adminUser,
      @Value("${app.admin.password:change-me-now}") String adminPassword,
      PasswordEncoder encoder,
      ClientAccountStore clientAccounts) {
    UserDetails admin = User.withUsername(adminUser)
        .password(encoder.encode(adminPassword))
        .roles("ADMIN")
        .build();
    return username -> {
      // A fresh copy each time: Spring Security clears the password on the account it has just signed in.
      if (adminUser.equalsIgnoreCase(username)) return User.withUserDetails(admin).build();
      return clientAccounts.loadUserByUsername(username);
    };
  }

  private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(SecurityConfig.class);
  /** Google's own short code, such as invalid_client. Its description can hold details, so it is left out. */
  static String googleErrorCode(Exception failure) {
    String code = failure instanceof OAuth2AuthenticationException oauth ? oauth.getError().getErrorCode() : failure.getClass().getSimpleName();
    return code == null ? "none" : code.replaceAll("[^A-Za-z0-9_.-]", "").transform(c -> c.substring(0, Math.min(60, c.length())));
  }
  /** One fixed word for the sign-in page. "setup" means the server's Google settings, not the person's account. */
  static String googleFailure(Exception failure) {
    if (failure.getCause() instanceof GoogleAccountException account) return account.reason().name().toLowerCase(Locale.ROOT);
    return switch (googleErrorCode(failure)) {
      case "access_denied" -> "cancelled";
      case "authorization_request_not_found", "invalid_state_parameter" -> "expired";
      case "unverified_email" -> "unverified";
      case "invalid_token_response", "invalid_client", "unauthorized_client", "invalid_id_token", "client_registration_not_found" -> "setup";
      default -> "unavailable";
    };
  }

  static boolean legacyApiCsrfExempt(jakarta.servlet.http.HttpServletRequest request){
    String uri=request.getRequestURI(),context=request.getContextPath();
    String path=uri.substring(context.length());
    // Do not grant legacy API exemption for ambiguous encoded or matrix-parameter routes.
    if(path.indexOf('%')>=0||path.indexOf(';')>=0||path.contains("//")||path.contains("/../")||path.contains("/./"))return false;
    return path.startsWith("/api/")&&!path.equals("/api/enterprise/field")&&!path.startsWith("/api/enterprise/field/");
  }

  @Bean
  SecurityFilterChain filter(HttpSecurity http, OAuth2UserService<OidcUserRequest, OidcUser> googleOidcUserService, ClientAccountStore accounts,
      ClientRegistrationRepository registrations, AppSignInService apps) throws Exception {
    var toPortal = new org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler("/portal.html");
    toPortal.setAlwaysUseDefaultTargetUrl(true);
    // An app that is waiting for this sign-in gets its own last page instead of the dashboard.
    org.springframework.security.web.authentication.AuthenticationSuccessHandler onward = (request, response, signedIn) -> {
      if (AppSignInResource.waiting(request.getSession(false))) response.sendRedirect(request.getContextPath() + AppSignInResource.FINISH);
      else toPortal.onAuthenticationSuccess(request, response, signedIn);
    };
    http.authenticationProvider(new AppKeyProvider(apps));
    http.csrf(csrf->csrf.ignoringRequestMatchers(SecurityConfig::legacyApiCsrfExempt, new org.springframework.security.web.util.matcher.AntPathRequestMatcher("/login"), new org.springframework.security.web.util.matcher.AntPathRequestMatcher("/logout")))
      .authorizeHttpRequests(a->a
        .requestMatchers(org.springframework.http.HttpMethod.GET, "/favicon.svg", "/favicon.ico", "/apple-touch-icon.png", "/sign-in-scene.webp", "/sign-in-scene-midnight.webp", "/sign-in-scene-workshop.webp").permitAll()
        .requestMatchers(org.springframework.http.HttpMethod.HEAD, "/favicon.svg", "/favicon.ico", "/apple-touch-icon.png", "/sign-in-scene.webp", "/sign-in-scene-midnight.webp", "/sign-in-scene-workshop.webp").permitAll()
        .requestMatchers("/", "/index.html", "/account.html", "/account-deletion.html", "/privacy.html", "/support.html", "/terms.html", "/downloads.html", "/testers.html", "/move-work.html", "/site-move.js", "/usage.js", "/robots.txt", "/sitemap.xml", "/google9a69fff20bf05fc6.html", "/fbb3bdf0a578e932fd3f2475a05a8cbb.txt", "/privacy", "/support", "/terms", "/downloads", "/testers", "/workbench-theme.js", "/workbench-sidebar.js", "/workbench-themes.css", "/management/health", "/actuator/health", "/api/public/**", "/oauth2/**", "/login/oauth2/**").permitAll()
        .requestMatchers(org.springframework.http.HttpMethod.GET, "/tools", "/tools/*").permitAll()
        .requestMatchers(org.springframework.http.HttpMethod.HEAD, "/tools", "/tools/*").permitAll()
        .requestMatchers(org.springframework.http.HttpMethod.GET, "/blog", "/blog/**", "/app-sign-in").permitAll()
        .requestMatchers(org.springframework.http.HttpMethod.HEAD, "/blog", "/blog/**").permitAll()
        .requestMatchers("/api/admin/**").hasRole("ADMIN")
        .requestMatchers("/api/client/**", "/api/profile/**", "/portal.html").hasAnyRole("CLIENT", "ADMIN")
        .anyRequest().authenticated())
      .formLogin(f->f
        .loginPage("/")
        .loginProcessingUrl("/login")
        .successHandler((request, response, signedIn) -> {
          GooglePending.connect(request.getSession(false), signedIn, accounts);
          onward.onAuthenticationSuccess(request, response, signedIn);
        })
        .failureUrl("/?error=1")
        .permitAll())
      .oauth2Login(o->o
        .loginPage("/")
        .authorizationEndpoint(e->e.authorizationRequestResolver(new ChooseAccountForApps(registrations)))
        .userInfoEndpoint(u->u.oidcUserService(googleOidcUserService))
        .successHandler(onward)
        .failureHandler((request, response, failure) -> {
          String why = googleFailure(failure);
          LOG.warn("Google sign-in did not finish: {} ({})", why, googleErrorCode(failure));
          response.sendRedirect(request.getContextPath() + "/?googleError=" + why);
        }))
      .logout(l->l.logoutUrl("/logout").logoutSuccessUrl("/").permitAll())
      // Native apps send Basic credentials up front. Answer 401 without a WWW-Authenticate
      // challenge, which would make browsers open their own username/password popup.
      .httpBasic(b->b.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)));
    return http.build();
  }
}
