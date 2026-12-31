package com.example.remoteportal.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import org.springframework.context.annotation.DependsOn;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

/**
 * Signs an installed app in after the person has signed in on the website, so an app never handles Google's
 * page or needs a Workbench password. The website gives the app a code that works once; the app exchanges it,
 * with a secret only that app has (PKCE, RFC 7636), for a key of its own. The app sends the key where it would
 * send a password. Only hashes of codes and keys are kept. A key is not a password: it cannot change the
 * password, connect Google or pass any other check that asks for the password again.
 */
@Service
@DependsOn("clientAccountStore")
public class AppSignInService {
  public static final String KEY_PREFIX = "ewbapp_";
  static final Duration CODE_LIFE = Duration.ofMinutes(5), KEY_IDLE_LIFE = Duration.ofDays(180);
  private final JdbcTemplate db;
  private final ClientAccountStore accounts;
  private final SecureRandom random = new SecureRandom();

  public AppSignInService(JdbcTemplate db, ClientAccountStore accounts) { this.db = db; this.accounts = accounts; }

  public static boolean validChallenge(String value) { return value != null && value.matches("[A-Za-z0-9_-]{43}"); }
  public static boolean validState(String value) { return value != null && value.matches("[A-Za-z0-9_-]{22,86}"); }

  public String issueCode(String username, String challenge) {
    if (!validChallenge(challenge)) throw new IllegalArgumentException("Invalid app sign-in request.");
    db.update("delete from app_sign_in_code where expires_at<?", Timestamp.from(Instant.now()));
    String code = secret();
    db.update("insert into app_sign_in_code(code_hash,username,challenge,expires_at) values(?,?,?,?)",
        hash(code), username, challenge, Timestamp.from(Instant.now().plus(CODE_LIFE)));
    return code;
  }

  public record AppSignIn(String username, String key) {}

  /** The code is used up by the first attempt, right or wrong. */
  public AppSignIn exchange(String code, String verifier) {
    if (!validState(code) || verifier == null || !verifier.matches("[A-Za-z0-9_-]{43,128}")) throw refused();
    String codeHash = hash(code);
    List<Waiting> found = db.query("select username,challenge,expires_at from app_sign_in_code where code_hash=?",
        (rs, row) -> new Waiting(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant()), codeHash);
    if (db.update("delete from app_sign_in_code where code_hash=?", codeHash) != 1 || found.isEmpty()) throw refused();
    Waiting waiting = found.getFirst();
    if (Instant.now().isAfter(waiting.expiresAt()) || !same(waiting.challenge(), sha256(verifier))) throw refused();
    if (!accounts.loadUserByUsername(waiting.username()).isEnabled()) throw refused();
    String key = KEY_PREFIX + secret();
    Timestamp now = Timestamp.from(Instant.now());
    db.update("delete from app_sign_in_key where last_used_at<?", Timestamp.from(Instant.now().minus(KEY_IDLE_LIFE)));
    db.update("insert into app_sign_in_key(key_hash,username,created_at,last_used_at) values(?,?,?,?)", hash(key), waiting.username(), now, now);
    return new AppSignIn(waiting.username(), key);
  }

  /** The account this key belongs to, or null. The name sent with it must be that account's own. */
  public UserDetails signIn(String username, String key) {
    if (username == null || key == null || !key.startsWith(KEY_PREFIX)) return null;
    String keyHash = hash(key);
    List<Issued> found = db.query("select username,last_used_at from app_sign_in_key where key_hash=?",
        (rs, row) -> new Issued(rs.getString(1), rs.getTimestamp(2).toInstant()), keyHash);
    if (found.isEmpty() || !found.getFirst().username().equalsIgnoreCase(username)) return null;
    Instant now = Instant.now(), used = found.getFirst().lastUsed();
    if (used.isBefore(now.minus(KEY_IDLE_LIFE))) return null;
    try {
      UserDetails account = accounts.loadUserByUsername(found.getFirst().username());
      if (!account.isEnabled()) return null;
      if (used.isBefore(now.minus(Duration.ofDays(1))))
        db.update("update app_sign_in_key set last_used_at=? where key_hash=?", Timestamp.from(now), keyHash);
      return account;
    } catch (UsernameNotFoundException gone) { return null; }
  }

  /** Signing out in the app. Holding the key is enough to end it. */
  public void end(String key) {
    if (key != null && key.startsWith(KEY_PREFIX)) db.update("delete from app_sign_in_key where key_hash=?", hash(key));
  }

  private String secret() {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }
  private static String hash(String value) { return sha256(value); }
  static String sha256(String value) {
    try {
      return Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
  }
  private static boolean same(String a, String b) { return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8)); }
  private static IllegalArgumentException refused() { return new IllegalArgumentException("That sign-in was already used or took too long. Try again."); }
  private record Waiting(String username, String challenge, Instant expiresAt) {}
  private record Issued(String username, Instant lastUsed) {}
}
