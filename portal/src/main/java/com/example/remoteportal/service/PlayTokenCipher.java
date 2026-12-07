package com.example.remoteportal.service;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** Separate keys for token lookup and authenticated encryption. Never log tokens. */
public final class PlayTokenCipher {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final SecretKeySpec encryptionKey;
    private final SecretKeySpec lookupKey;
    private final String domain;
    public record Sealed(String fingerprint, String envelope) {}

    public PlayTokenCipher(byte[] masterKey, String domain) {
        if (masterKey == null || masterKey.length != 32) throw new IllegalArgumentException("A 256-bit billing key is required");
        if (!"test".equals(domain) && !"live".equals(domain)) throw new IllegalArgumentException("Invalid billing domain");
        this.domain = domain;
        this.encryptionKey = new SecretKeySpec(hmac(new SecretKeySpec(masterKey,"HmacSHA256"),"ewb:play:v1:"+domain+":encryption"),"AES");
        this.lookupKey = new SecretKeySpec(hmac(new SecretKeySpec(masterKey,"HmacSHA256"),"ewb:play:v1:"+domain+":lookup"),"HmacSHA256");
    }
    public String fingerprint(String token) {
        validateToken(token);
        return HexFormat.of().formatHex(hmac(lookupKey,token));
    }
    public Sealed seal(String accountId, String token) {
        String fingerprint = fingerprint(token);
        byte[] nonce = new byte[12]; RANDOM.nextBytes(nonce);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE,encryptionKey,new GCMParameterSpec(128,nonce));
            cipher.updateAAD(aad(accountId,fingerprint));
            byte[] ciphertext = cipher.doFinal(token.getBytes(StandardCharsets.US_ASCII));
            return new Sealed(fingerprint,"v1."+encode(nonce)+"."+encode(ciphertext));
        } catch (GeneralSecurityException e) { throw new IllegalStateException("Token encryption unavailable"); }
    }
    public String open(String accountId, Sealed sealed) {
        if (sealed==null || sealed.envelope()==null || sealed.envelope().length()>5600) throw new IllegalArgumentException("Invalid token envelope");
        try {
            String[] fields=sealed.envelope().split("\\.",-1);
            if(fields.length!=3 || !"v1".equals(fields[0])) throw new IllegalArgumentException("Invalid token envelope");
            byte[] nonce=Base64.getUrlDecoder().decode(fields[1]);
            if(nonce.length!=12) throw new IllegalArgumentException("Invalid token envelope");
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,encryptionKey,new GCMParameterSpec(128,nonce));
            cipher.updateAAD(aad(accountId,sealed.fingerprint()));
            String token=new String(cipher.doFinal(Base64.getUrlDecoder().decode(fields[2])),StandardCharsets.US_ASCII);
            if(!MessageDigest.isEqual(fingerprint(token).getBytes(StandardCharsets.US_ASCII),sealed.fingerprint().getBytes(StandardCharsets.US_ASCII)))
                throw new IllegalArgumentException("Invalid token fingerprint");
            return token;
        } catch(GeneralSecurityException | IllegalArgumentException e) { throw new IllegalArgumentException("Token envelope authentication failed"); }
    }
    private byte[] aad(String accountId,String fingerprint) {
        if(accountId==null || !accountId.matches("[a-f0-9]{64}") || fingerprint==null || !fingerprint.matches("[a-f0-9]{64}"))
            throw new IllegalArgumentException("Invalid token binding");
        return ("ewb:play:v1:"+domain+":"+accountId+":"+fingerprint).getBytes(StandardCharsets.US_ASCII);
    }
    private static void validateToken(String token) {
        if(token==null || !token.matches("[A-Za-z0-9._~-]{10,4096}")) throw new IllegalArgumentException("Invalid purchase token");
    }
    private static byte[] hmac(SecretKeySpec key,String input) {
        try { Mac mac=Mac.getInstance("HmacSHA256"); mac.init(key); return mac.doFinal(input.getBytes(StandardCharsets.US_ASCII)); }
        catch(GeneralSecurityException e) { throw new IllegalStateException("Token key derivation unavailable"); }
    }
    private static String encode(byte[] bytes) { return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
}
