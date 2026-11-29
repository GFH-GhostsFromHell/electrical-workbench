package com.example.remoteportal.service;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

class CredentialVaultTest {
  static final String KEY="v1:"+Base64.getEncoder().encodeToString(new byte[32]);
  static CredentialVault vault(int port){return new CredentialVault(true,"v1",KEY,port,true,"","",false);}
  @Test void encryptionAuthenticatesOwnerIdAndTypeAndUsesFreshNonce(){
    var v=vault(3310);byte[] data="synthetic credential".getBytes(StandardCharsets.UTF_8);
    var a=v.encrypt("id","worker","application/pdf",data);
    var b=v.encrypt("id","worker","application/pdf",data);
    assertNotEquals(a.ciphertext(),b.ciphertext());
    assertArrayEquals(data,v.decrypt(a.keyId(),a.ciphertext(),"id","worker","application/pdf"));
    assertThrows(ResponseStatusException.class,()->v.decrypt(a.keyId(),a.ciphertext(),"id","other","application/pdf"));
    assertThrows(ResponseStatusException.class,()->v.decrypt(a.keyId(),a.ciphertext(),"other","worker","application/pdf"));
    assertThrows(ResponseStatusException.class,()->v.decrypt(a.keyId(),a.ciphertext(),"id","worker","image/jpeg"));
    byte[] corrupt=Base64.getDecoder().decode(a.ciphertext());corrupt[corrupt.length-1]^=1;
    assertThrows(ResponseStatusException.class,()->v.decrypt(a.keyId(),Base64.getEncoder().encodeToString(corrupt),"id","worker","application/pdf"));
    assertThrows(ResponseStatusException.class,()->v.decrypt("unknown",a.ciphertext(),"id","worker","application/pdf"));
    var rotated=new CredentialVault(true,"v2",KEY+",v2:"+Base64.getEncoder().encodeToString(new byte[32]),3310,true,"","",false);
    assertArrayEquals(data,rotated.decrypt(a.keyId(),a.ciphertext(),"id","worker","application/pdf"));
    assertEquals("v2",rotated.encrypt("id","worker","application/pdf",data).keyId());
  }
  @Test void failClosedUntilSecurityPrerequisitesAndProductionMfa(){
    assertFalse(new CredentialVault(false,"v1",KEY,3310,true,"","",false).available());
    assertFalse(new CredentialVault(true,"v1","",3310,true,"","",false).available());
    assertFalse(new CredentialVault(true,"v1",KEY,0,true,"","",false).available());
    assertFalse(new CredentialVault(true,"v1",KEY,3310,true,"postgres://example","",true).available());
    assertFalse(new CredentialVault(true,"v1",KEY,3310,true,"postgres://example","verify-full",false).available());
    var prod=new CredentialVault(true,"v1",KEY,3310,true,"postgres://example","verify-full",true);
    assertTrue(prod.available());assertTrue(prod.enterpriseAvailable()); // Resource additionally requires authenticator step-up.
    assertThrows(IllegalStateException.class,()->new CredentialVault(true,"v1","v1:bad",3310,true,"","",false));
  }
  @Test void scannerProtocolAcceptsOnlyCleanResponses()throws Exception{
    for(String reply:List.of("stream: OK","stream: Test FOUND","stream: size limit exceeded ERROR","unknown")){
      byte[] fixture="synthetic document".getBytes(StandardCharsets.UTF_8);
      try(ServerSocket server=new ServerSocket(0,1,InetAddress.getByName("127.0.0.1"));var executor=Executors.newVirtualThreadPerTaskExecutor()){
        var task=executor.submit(()->{
          try(Socket socket=server.accept()){
            socket.setSoTimeout(3000);
            var in=new DataInputStream(socket.getInputStream());
            assertArrayEquals("zINSTREAM\0".getBytes(StandardCharsets.US_ASCII),in.readNBytes(10));
            ByteArrayOutputStream received=new ByteArrayOutputStream();
            int n;while((n=in.readInt())!=0){assertTrue(n>0&&n<=65536);received.write(in.readNBytes(n));}
            assertArrayEquals(fixture,received.toByteArray());
            socket.getOutputStream().write((reply+"\0").getBytes(StandardCharsets.US_ASCII));
          }return null;
        });
        var v=vault(server.getLocalPort());
        if(reply.equals("stream: OK"))assertDoesNotThrow(()->v.scan(fixture));
        else assertEquals(reply.endsWith("FOUND")?HttpStatus.UNPROCESSABLE_ENTITY:HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,()->v.scan(fixture)).getStatusCode());
        task.get(5,TimeUnit.SECONDS);
      }
    }
  }
}
