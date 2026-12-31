package com.example.remoteportal.service;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class ClientAccountStore {
  public static final List<String> TIERS = List.of("TIER_1", "TIER_2", "TIER_3", "TIER_4");

  private final JdbcTemplate db;
  private final PasswordEncoder encoder;
  private final String seedUsername;
  private final String seedPassword;
  private final String seedDisplayName;

  public ClientAccountStore(
      JdbcTemplate db,
      PasswordEncoder encoder,
      @Value("${app.client.seed.username:bryn}") String seedUsername,
      @Value("${app.client.seed.password:CHANGE_ME_CLIENT_2026}") String seedPassword,
      @Value("${app.client.seed.display-name:Bryn Flewelling}") String seedDisplayName) {
    this.db = db;
    this.encoder = encoder;
    this.seedUsername = seedUsername;
    this.seedPassword = seedPassword;
    this.seedDisplayName = seedDisplayName;
  }

  @PostConstruct
  void init() {
    db.execute("create table if not exists client_account (username varchar(255) primary key, display_name varchar(255), password_hash varchar(255) not null, enabled boolean not null)");
    db.execute("alter table client_account add column if not exists email varchar(255)");
    db.execute("alter table client_account add column if not exists subscription_tier varchar(20) default 'TIER_1'");
    db.execute("alter table client_account add column if not exists avatar_data text");
    db.execute("alter table client_account add column if not exists play_granted_tier varchar(20)");
    db.execute("alter table client_account add column if not exists play_grant_until timestamp");
    db.execute("alter table client_account add column if not exists play_purchase_reserved boolean default false not null");
    db.execute("alter table client_account add column if not exists apple_granted_tier varchar(20)");
    db.execute("alter table client_account add column if not exists apple_grant_until timestamp");
    db.execute("alter table client_account add column if not exists apple_purchase_reserved boolean default false not null");
    db.execute("alter table client_account add column if not exists auth_provider varchar(32) default 'PASSWORD'");
    db.execute("alter table client_account add column if not exists google_subject varchar(255)");
    db.execute("alter table client_account add column if not exists email_verified boolean default false");
    // The exact address the owner proved. email_verified alone stays true when the profile address is changed.
    db.execute("alter table client_account add column if not exists verified_email varchar(255)");
    db.execute("create unique index if not exists client_account_google_subject_unique on client_account(google_subject)");
    // Sign-ins given to installed apps. AppSignInService uses these; removing the account removes them.
    db.execute("create table if not exists app_sign_in_code (code_hash varchar(64) primary key, username varchar(255) not null references client_account(username) on delete cascade, challenge varchar(64) not null, expires_at timestamp not null)");
    db.execute("create table if not exists app_sign_in_key (key_hash varchar(64) primary key, username varchar(255) not null references client_account(username) on delete cascade, created_at timestamp not null, last_used_at timestamp not null)");
    db.update("update client_account set subscription_tier='TIER_1' where subscription_tier is null or subscription_tier='' ");
    db.update("update client_account set auth_provider='PASSWORD' where auth_provider is null or auth_provider='' ");

    Integer count = db.queryForObject("select count(*) from client_account where lower(username)=lower(?)", Integer.class, seedUsername);
    if (count != null && count == 0) {
      db.update("insert into client_account(username,display_name,password_hash,enabled,email,subscription_tier,avatar_data,auth_provider,google_subject) values(?,?,?,?,?,?,?,?,?)",
          seedUsername, seedDisplayName, encoder.encode(seedPassword), true, null, "TIER_1", null, "PASSWORD", null);
    }
  }

  public UserDetails loadUserByUsername(String username) {
    List<UserDetails> users = db.query(
        "select username,password_hash,enabled from client_account where lower(username)=lower(?) or (email is not null and lower(email)=lower(?)) order by case when lower(username)=lower(?) then 0 else 1 end, username limit 1",
        (rs, row) -> User.withUsername(rs.getString("username"))
            .password(rs.getString("password_hash"))
            .roles("CLIENT")
            .disabled(!rs.getBoolean("enabled"))
            .build(), username, username, username);
    if (users.isEmpty()) throw new UsernameNotFoundException(username);
    return users.getFirst();
  }

  public String ensureGoogleAccount(String email, String displayName, String googleSubject) {
    return ensureGoogleAccount(email, displayName, googleSubject, null);
  }

  /**
   * Google identity is bound to the immutable OpenID Connect subject. The first time, it joins an
   * existing password account by itself only if that account's owner proved the same address and
   * Google runs that mailbox. Otherwise anyone could sign up with somebody else's address, wait for
   * them to use Google, and keep a working password to their account. In those cases the account
   * password is asked for once (CONFIRM).
   *
   * @param hostedDomain Google's "hd" claim, present for Google Workspace accounts
   */
  public synchronized String ensureGoogleAccount(String email, String displayName, String googleSubject, String hostedDomain) {
    String verifiedEmail = verifiedGoogleEmail(email);
    String subject = requireGoogleSubject(googleSubject);
    String name = (displayName == null || displayName.isBlank()) ? verifiedEmail : displayName.trim();

    List<GoogleAccount> matched = db.query(
        "select username,enabled from client_account where google_subject=?",
        (rs,row)->new GoogleAccount(rs.getString("username"),rs.getBoolean("enabled")),subject);
    if (!matched.isEmpty()) {
      GoogleAccount existing = matched.getFirst();
      if (!existing.enabled()) throw new GoogleAccountException(GoogleAccountException.Reason.DISABLED,"This account is disabled. Contact support.");
      Integer collision=db.queryForObject(
          "select count(*) from client_account where (lower(username)=? or (email is not null and lower(email)=?)) and username<>?",
          Integer.class,verifiedEmail,verifiedEmail,existing.username());
      if(collision!=null&&collision>0)
        throw new GoogleAccountException(GoogleAccountException.Reason.TAKEN,"This Google email is already assigned to another account. Contact support.");
      // A person who also has a password chose their own name in the profile, so Google's does not replace it.
      db.update("update client_account set display_name=case when auth_provider='PASSWORD_GOOGLE' and display_name is not null then display_name else ? end,email=?,email_verified=true,verified_email=? where username=?",
          name,verifiedEmail,verifiedEmail,existing.username());
      return existing.username();
    }

    List<SameEmail> same=db.query(
        "select username,email,enabled,auth_provider,google_subject,email_verified,verified_email from client_account where lower(username)=? or (email is not null and lower(email)=?)",
        (rs,row)->new SameEmail(rs.getString("username"),rs.getString("email"),rs.getBoolean("enabled"),rs.getString("auth_provider"),
            rs.getString("google_subject"),rs.getBoolean("email_verified"),rs.getString("verified_email")),verifiedEmail,verifiedEmail);
    if(!same.isEmpty()) return joinExisting(same,verifiedEmail,subject,hostedDomain);

    String unusablePassword=encoder.encode("GOOGLE_ONLY_"+UUID.randomUUID());
    db.update("insert into client_account(username,display_name,email,password_hash,enabled,subscription_tier,avatar_data,auth_provider,google_subject,email_verified,verified_email) values(?,?,?,?,?,?,?,?,?,?,?)",
        verifiedEmail,name,verifiedEmail,unusablePassword,true,"TIER_1",null,"GOOGLE",subject,true,verifiedEmail);
    return verifiedEmail;
  }

  private String joinExisting(List<SameEmail> same,String email,String subject,String hostedDomain) {
    SameEmail account=same.getFirst();
    if(same.size()>1||account.googleSubject()!=null)
      throw new GoogleAccountException(GoogleAccountException.Reason.TAKEN,EMAIL_TAKEN);
    if(!account.enabled())
      throw account.emailVerified()
          ? new GoogleAccountException(GoogleAccountException.Reason.DISABLED,"This account is disabled. Contact support.")
          : new GoogleAccountException(GoogleAccountException.Reason.PENDING,"This sign-up was not finished.");
    if(!"PASSWORD".equalsIgnoreCase(account.provider())||!email.equalsIgnoreCase(account.email()))
      throw new GoogleAccountException(GoogleAccountException.Reason.EXISTS,"An account with this email already exists. Sign in with its current method before connecting Google.");
    if(!email.equalsIgnoreCase(account.verifiedEmail())||!googleRunsMailbox(email,hostedDomain))
      throw new GoogleAccountException(GoogleAccountException.Reason.CONFIRM,"Enter the account password once to connect Google.");
    return linkGoogleAccount(account.username(),email,subject);
  }

  /** Google vouches for who owns the mailbox now only for Gmail and Workspace addresses. */
  static boolean googleRunsMailbox(String email,String hostedDomain) {
    return email.endsWith("@gmail.com")||email.endsWith("@googlemail.com")||(hostedDomain!=null&&!hostedDomain.isBlank());
  }

  /**
   * Called only when the person has proved both sides: Google's OIDC flow, and either the account
   * password in the same short-lived server session or the account's own confirmed address.
   */
  public synchronized String linkGoogleAccount(String localUsername, String googleEmail, String googleSubject) {
    String email=verifiedGoogleEmail(googleEmail);
    String subject=requireGoogleSubject(googleSubject);
    List<GoogleLinkTarget> targets=db.query(
        "select username,email,enabled,auth_provider from client_account where lower(username)=lower(?)",
        (rs,row)->new GoogleLinkTarget(rs.getString("username"),rs.getString("email"),
            rs.getBoolean("enabled"),rs.getString("auth_provider")),localUsername);
    if(targets.isEmpty()||!targets.getFirst().enabled())
      throw new GoogleAccountException(GoogleAccountException.Reason.UNAVAILABLE,"This account cannot be linked.");
    GoogleLinkTarget target=targets.getFirst();
    if(target.email()==null||!email.equalsIgnoreCase(target.email()))
      throw new GoogleAccountException(GoogleAccountException.Reason.MISMATCH,"The Google account email must match the email on the Electrical Workbench profile.");
    if(!"PASSWORD".equalsIgnoreCase(target.provider()) && !"PASSWORD_GOOGLE".equalsIgnoreCase(target.provider()))
      throw new GoogleAccountException(GoogleAccountException.Reason.UNAVAILABLE,"This account cannot be linked using a password.");
    Integer subjectTaken=db.queryForObject(
        "select count(*) from client_account where google_subject=? and username<>?",
        Integer.class,subject,target.username());
    if(subjectTaken!=null&&subjectTaken>0)
      throw new GoogleAccountException(GoogleAccountException.Reason.TAKEN,"This Google account is already connected to another user.");
    if(emailUsedByAnother(email,target.username()))
      throw new GoogleAccountException(GoogleAccountException.Reason.TAKEN,EMAIL_TAKEN);
    db.update("update client_account set google_subject=?,auth_provider='PASSWORD_GOOGLE',email_verified=true,verified_email=? where username=?",
        subject,email,target.username());
    return target.username();
  }

  public void requirePasswordForGoogleLink(String username,String password) {
    List<GoogleLinkTarget> targets=db.query(
        "select username,email,enabled,auth_provider from client_account where lower(username)=lower(?)",
        (rs,row)->new GoogleLinkTarget(rs.getString("username"),rs.getString("email"),
            rs.getBoolean("enabled"),rs.getString("auth_provider")),username);
    if(targets.isEmpty()||!targets.getFirst().enabled())
      throw new IllegalArgumentException("Account cannot be linked.");
    GoogleLinkTarget target=targets.getFirst();
    if(!"PASSWORD".equalsIgnoreCase(target.provider()) && !"PASSWORD_GOOGLE".equalsIgnoreCase(target.provider()))
      throw new IllegalArgumentException("Only password accounts can use this linking method.");
    if(target.email()==null||target.email().isBlank())
      throw new IllegalArgumentException("Add an email to your profile before connecting Google.");
    List<String> hashes=db.query("select password_hash from client_account where username=?",
        (rs,row)->rs.getString(1),target.username());
    if(hashes.isEmpty()||password==null||!encoder.matches(password,hashes.getFirst()))
      throw new IllegalArgumentException("The current password is incorrect.");
    // Said only after the password is right. Google would connect once and then be refused at every later sign-in.
    if(emailUsedByAnother(target.email(),target.username()))
      throw new IllegalArgumentException(EMAIL_TAKEN);
  }

  static final String EMAIL_TAKEN="Another Electrical Workbench account already uses this email address. Use Find username on the sign-in page to see which one.";
  private boolean emailUsedByAnother(String email,String username) {
    String e=email.trim().toLowerCase(Locale.ROOT);
    Integer used=db.queryForObject(
        "select count(*) from client_account where (lower(username)=? or (email is not null and lower(email)=?)) and lower(username)<>lower(?)",
        Integer.class,e,e,username);
    return used!=null&&used>0;
  }

  private static String verifiedGoogleEmail(String email) {
    String normalized=email==null?"":email.trim().toLowerCase(Locale.ROOT);
    if(normalized.isBlank()||normalized.length()>255||!normalized.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))
      throw new IllegalArgumentException("Google did not provide a valid verified email.");
    return normalized;
  }
  private static String requireGoogleSubject(String subject) {
    if(subject==null||subject.isBlank()||subject.length()>255)
      throw new IllegalArgumentException("Google did not provide a valid account identity.");
    return subject;
  }
  private record SameEmail(String username,String email,boolean enabled,String provider,String googleSubject,boolean emailVerified,String verifiedEmail) {}
  private record GoogleAccount(String username,boolean enabled) {}
  private record GoogleLinkTarget(String username,String email,boolean enabled,String provider) {}

  public List<Map<String,Object>> list() {
    return db.query("select username,display_name,email,enabled,subscription_tier,auth_provider from client_account order by username", (rs,row) -> {
      Map<String,Object> m = new LinkedHashMap<>();
      m.put("username", rs.getString("username"));
      m.put("displayName", rs.getString("display_name"));
      m.put("email", rs.getString("email"));
      m.put("enabled", rs.getBoolean("enabled"));
      m.put("subscriptionTier", rs.getString("subscription_tier"));
      m.put("authProvider", rs.getString("auth_provider"));
      return m;
    });
  }

  public Map<String,Object> get(String username) {
    return db.query("select username,display_name,email,enabled,subscription_tier,avatar_data,auth_provider,play_granted_tier,play_grant_until,apple_granted_tier,apple_grant_until from client_account where lower(username)=lower(?)", rs -> {
      if (!rs.next()) throw new UsernameNotFoundException(username);
      Map<String,Object> m = new LinkedHashMap<>();
      m.put("username", rs.getString("username"));
      m.put("displayName", rs.getString("display_name"));
      m.put("email", rs.getString("email"));
      m.put("enabled", rs.getBoolean("enabled"));
      m.put("subscriptionTier", effectiveTier(rs.getString("subscription_tier"),rs.getString("play_granted_tier"),rs.getTimestamp("play_grant_until"),rs.getString("apple_granted_tier"),rs.getTimestamp("apple_grant_until"),java.time.Instant.now()));
      m.put("avatarData", rs.getString("avatar_data"));
      m.put("authProvider", rs.getString("auth_provider"));
      return m;
    }, username);
  }

  public String tier(String username) {
    List<String> rows = db.query("select subscription_tier,play_granted_tier,play_grant_until,apple_granted_tier,apple_grant_until from client_account where lower(username)=lower(?)",
        (rs,row) -> effectiveTier(rs.getString(1),rs.getString(2),rs.getTimestamp(3),rs.getString(4),rs.getTimestamp(5),java.time.Instant.now()), username);
    if (rows.isEmpty() || rows.getFirst() == null || rows.getFirst().isBlank()) return "TIER_1";
    return rows.getFirst();
  }

  static String effectiveTier(String base,String play,java.sql.Timestamp playUntil,String apple,java.sql.Timestamp appleUntil,java.time.Instant now) {
    return effectiveTier(effectiveTier(base,play,playUntil,now),apple,appleUntil,now);
  }

  static String effectiveTier(String base,String play,java.sql.Timestamp until,java.time.Instant now) {
    String existing=TIERS.contains(base==null?"":base)?base:"TIER_1";
    if(until==null || !until.toInstant().isAfter(now) || !List.of("TIER_2","TIER_3").contains(play==null?"":play))return existing;
    return TIERS.indexOf(play)>TIERS.indexOf(existing)?play:existing;
  }

  public void upsert(String username, String displayName, String email, String password, boolean enabled, String tier) {
    String normalizedTier = normalizeTier(tier);
    Integer count = db.queryForObject("select count(*) from client_account where lower(username)=lower(?)", Integer.class, username);
    if (count != null && count > 0) {
      if (password != null && !password.isBlank()) {
        db.update("update client_account set display_name=?,email=?,password_hash=?,enabled=?,subscription_tier=?,auth_provider=case when google_subject is null then 'PASSWORD' else 'PASSWORD_GOOGLE' end where lower(username)=lower(?)",
            displayName, email, encoder.encode(password), enabled, normalizedTier, username);
        endAppSignIns(username);
      } else {
        db.update("update client_account set display_name=?,email=?,enabled=?,subscription_tier=? where lower(username)=lower(?)",
            displayName, email, enabled, normalizedTier, username);
      }
    } else {
      if (password == null || password.isBlank()) throw new IllegalArgumentException("Password required for new client account");
      db.update("insert into client_account(username,display_name,email,password_hash,enabled,subscription_tier,avatar_data,auth_provider,google_subject) values(?,?,?,?,?,?,?,?,?)",
          username, displayName, email, encoder.encode(password), enabled, normalizedTier, null, "PASSWORD", null);
    }
  }

  public void updateProfile(String username, String displayName, String email, String avatarData) {
    if (avatarData != null && avatarData.length() > 2_500_000) throw new IllegalArgumentException("Profile picture is too large");
    email = email == null || email.isBlank() ? null : email.trim();
    // An account saved earlier with a shared address can still change its name or picture.
    List<String> saved = db.query("select email from client_account where lower(username)=lower(?)", (rs,row)->rs.getString(1), username);
    if (email != null && (saved.isEmpty() || !email.equalsIgnoreCase(saved.getFirst())) && emailUsedByAnother(email, username))
      throw new IllegalArgumentException(EMAIL_TAKEN);
    int n = db.update("update client_account set display_name=?,email=?,avatar_data=? where lower(username)=lower(?)", displayName, email, avatarData, username);
    if (n == 0) throw new UsernameNotFoundException(username);
  }

  public void changePassword(String username, String currentPassword, String newPassword) {
    if (newPassword == null || newPassword.length() < 8) throw new IllegalArgumentException("New password must be at least 8 characters");
    List<String> providers = db.query("select auth_provider from client_account where lower(username)=lower(?)", (rs,row)->rs.getString(1), username);
    if (!providers.isEmpty() && "GOOGLE".equalsIgnoreCase(providers.getFirst())) {
      throw new IllegalArgumentException("This account signs in with Google. Password changes are not available for Google-only accounts.");
    }
    List<String> hashes = db.query("select password_hash from client_account where lower(username)=lower(?)", (rs,row) -> rs.getString(1), username);
    if (hashes.isEmpty()) throw new UsernameNotFoundException(username);
    if (currentPassword == null || !encoder.matches(currentPassword, hashes.getFirst())) throw new IllegalArgumentException("Current password is incorrect");
    db.update("update client_account set password_hash=? where lower(username)=lower(?)", encoder.encode(newPassword), username);
    endAppSignIns(username);
  }

  /** Signs out every installed app that signed in through the website. Apps signed in with the password stop when it changes. */
  public void endAppSignIns(String username) {
    db.update("delete from app_sign_in_code where lower(username)=lower(?)", username);
    db.update("delete from app_sign_in_key where lower(username)=lower(?)", username);
  }

  private static String normalizeTier(String tier) {
    String t = tier == null || tier.isBlank() ? "TIER_1" : tier.toUpperCase(Locale.ROOT);
    if (!TIERS.contains(t)) throw new IllegalArgumentException("Invalid subscription tier");
    return t;
  }
}
