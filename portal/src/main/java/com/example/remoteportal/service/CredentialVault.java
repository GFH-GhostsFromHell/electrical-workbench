package com.example.remoteportal.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import java.security.GeneralSecurityException;
import java.util.concurrent.Semaphore;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeoutException;

/** Fail-closed vault. Never fall back to storing plaintext or unscanned files. */
@Component
public class CredentialVault {
  private final boolean enabled;
  private final String activeKey;
  private final Map<String,SecretKeySpec> keys;
  private final int scannerPort;
  private final boolean enterpriseEnabled;
  private final boolean productionReady,renderDatabase;
  private final Semaphore scans=new Semaphore(2);
  private final SecureRandom random=new SecureRandom();
  public CredentialVault(@Value("${app.credentials.enabled:false}") boolean enabled,
    @Value("${app.credentials.active-key:}") String activeKey,
    @Value("${app.credentials.keys:}") String configuredKeys,
    @Value("${app.credentials.scanner-port:0}") int scannerPort,
    @Value("${app.credentials.enterprise-enabled:false}") boolean enterpriseEnabled,
    @Value("${database.url:}") String databaseUrl,
    @Value("${app.render-db.sslmode:}") String sslmode,
    @Value("${app.credentials.privacy-ready:false}") boolean privacyReady){
    this.enabled=enabled;this.activeKey=activeKey;this.scannerPort=scannerPort;this.enterpriseEnabled=enterpriseEnabled;
    this.renderDatabase=!databaseUrl.isBlank();
    this.productionReady=!renderDatabase||(privacyReady&&"verify-full".equals(sslmode));
    Map<String,SecretKeySpec> parsed=new HashMap<>();
    if(!configuredKeys.isBlank())for(String entry:configuredKeys.split(",")){
      String[] pair=entry.split(":",2);
      if(pair.length!=2||!pair[0].matches("[A-Za-z0-9_-]{1,32}"))throw new IllegalStateException("Invalid credential key configuration.");
      byte[] key;
      try{key=Base64.getDecoder().decode(pair[1]);}catch(IllegalArgumentException e){throw new IllegalStateException("Invalid credential key encoding.");}
      if(key.length!=32||parsed.putIfAbsent(pair[0],new SecretKeySpec(key,"AES"))!=null)throw new IllegalStateException("Invalid credential key length or duplicate ID.");
      Arrays.fill(key,(byte)0);
    }
    keys=Map.copyOf(parsed);
  }
  public boolean available(){return enabled&&productionReady&&keys.containsKey(activeKey)&&scannerPort>0&&scannerPort<=65535;}
  public boolean enterpriseAvailable(){return available()&&enterpriseEnabled&&!renderDatabase; // Production employer access awaits a genuine MFA/step-up gate.}
  public void requireAvailable(){if(!available())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Credential storage is not enabled or security configuration is incomplete.");}
  public void requireEnterprise(){requireAvailable();if(!enterpriseAvailable())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Enterprise credential access has not been enabled.");}
  private byte[] aad(String id,String user,String type){return ("ewb-credential-v1\0"+id+"\0"+user+"\0"+type).getBytes(StandardCharsets.UTF_8);}
  public record Encrypted(String keyId,String ciphertext){}
  public Encrypted encrypt(String id,String user,String type,byte[] bytes){
    requireAvailable();
    byte[] nonce=new byte[12];random.nextBytes(nonce);
    try{
      Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,keys.get(activeKey),new GCMParameterSpec(128,nonce));cipher.updateAAD(aad(id,user,type));
      byte[] encrypted=cipher.doFinal(bytes),combined=new byte[nonce.length+encrypted.length];
      System.arraycopy(nonce,0,combined,0,nonce.length);System.arraycopy(encrypted,0,combined,nonce.length,encrypted.length);
      return new Encrypted(activeKey,Base64.getEncoder().encodeToString(combined));
    }catch(Exception e){throw unavailable();}
  }
  public byte[] decrypt(String keyId,String ciphertext,String id,String user,String type){
    requireAvailable();
    try{
      SecretKeySpec key=keys.get(keyId);if(key==null)throw new GeneralSecurityException();
      byte[] combined=Base64.getDecoder().decode(ciphertext);
      if(combined.length<28)throw new GeneralSecurityException();
      Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOf(combined,12)));cipher.updateAAD(aad(id,user,type));
      return cipher.doFinal(combined,12,combined.length-12);
    }catch(Exception e){throw unavailable();}
  }
  private static ResponseStatusException unavailable(){return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Credential security service unavailable.");}
  /** Local clamd INSTREAM only. No third-party document uploads. Accept only an explicit clean result. */
  public void scan(byte[] bytes){
    requireAvailable();
    if(!scans.tryAcquire())throw unavailable();
    try(Socket socket=new Socket();var executor=Executors.newVirtualThreadPerTaskExecutor()){
      var task=executor.submit(()->{scanSocket(socket,bytes);return null;});
      try{task.get(12,TimeUnit.SECONDS);}
      catch(TimeoutException e){socket.close();task.cancel(true);throw unavailable();}
      catch(InterruptedException e){socket.close();task.cancel(true);Thread.currentThread().interrupt();throw unavailable();}
      catch(ExecutionException e){if(e.getCause() instanceof ResponseStatusException response)throw response;throw unavailable();}
    }catch(IOException ex){throw unavailable();}
    finally{scans.release();}
  }
  private void scanSocket(Socket socket,byte[] bytes)throws IOException{
      socket.connect(new InetSocketAddress(InetAddress.getLoopbackAddress(),scannerPort),1500);socket.setSoTimeout(10000);
      DataOutputStream out=new DataOutputStream(new BufferedOutputStream(socket.getOutputStream()));
      out.write("zINSTREAM\0".getBytes(StandardCharsets.US_ASCII));
      for(int offset=0;offset<bytes.length;offset+=65536){int n=Math.min(65536,bytes.length-offset);out.writeInt(n);out.write(bytes,offset,n);}
      out.writeInt(0);out.flush();
      ByteArrayOutputStream response=new ByteArrayOutputStream();InputStream in=socket.getInputStream();
      for(int i=0;i<1024;i++){int b=in.read();if(b<0||b==0||b=='\n')break;response.write(b);}
      String result=response.toString(StandardCharsets.US_ASCII).trim();
      if(result.equals("stream: OK"))return;
      if(result.startsWith("stream: ")&&result.endsWith(" FOUND"))throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,"Document rejected by malware screening.");
      throw unavailable();
  }
}
