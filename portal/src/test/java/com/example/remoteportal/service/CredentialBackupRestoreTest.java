package com.example.remoteportal.service;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Assumptions;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import static org.junit.jupiter.api.Assertions.*;

class CredentialBackupRestoreTest {
  static void run(List<String> cmd,Path input,Path output)throws Exception{
    ProcessBuilder pb=new ProcessBuilder(cmd);pb.redirectError(ProcessBuilder.Redirect.INHERIT);
    if(input!=null)pb.redirectInput(input.toFile());
    if(output!=null)pb.redirectOutput(output.toFile());else pb.redirectOutput(ProcessBuilder.Redirect.INHERIT);
    Process process=pb.start();if(!process.waitFor(30,TimeUnit.SECONDS)){process.destroyForcibly();fail("Backup command timed out");}
    assertEquals(0,process.exitValue());
  }
  @Test void disposablePostgresEncryptedRestoreWithSeparateKey()throws Exception{
    String container=System.getenv("EWB_CREDENTIAL_TEST_PG_CONTAINER"),url=System.getenv("EWB_CREDENTIAL_TEST_POSTGRES");
    Assumptions.assumeTrue(container!=null&&!container.isBlank()&&url!=null&&url.startsWith("jdbc:postgresql://127.0.0.1:"));
    assertTrue(container.matches("[a-f0-9]{12,64}"));
    var db=new JdbcTemplate(new DriverManagerDataSource(url,"credential_test","credential_test"));
    String schema="backup_"+UUID.randomUUID().toString().replace("-","");
    String restore="restore_"+UUID.randomUUID().toString().replace("-","");
    Path dump=Files.createTempFile("synthetic-vault-",".dump");
    byte[] key=new byte[32];new java.security.SecureRandom().nextBytes(key);
    String config="backup-key:"+Base64.getEncoder().encodeToString(key);
    var vault=new CredentialVault(true,"backup-key",config,3310,false,"","",false);
    byte[] sample="synthetic backup certificate — no personal information".getBytes(StandardCharsets.UTF_8);
    try{
      db.execute("create schema "+schema);
      db.execute("create table "+schema+".credential_fixture (id text primary key, owner_name text not null, media_type text not null, key_id text not null, ciphertext text not null)");
      var encrypted=vault.encrypt("fixture","test-worker","application/pdf",sample);
      db.update("insert into "+schema+".credential_fixture values(?,?,?,?,?)","fixture","test-worker","application/pdf",encrypted.keyId(),encrypted.ciphertext());
      run(List.of("docker","exec",container,"pg_dump","-U","credential_test","-d","credential_test","-Fc","--schema",schema),null,dump);
      run(List.of("docker","exec",container,"createdb","-U","credential_test",restore),null,null);
      run(List.of("docker","exec","-i",container,"pg_restore","-U","credential_test","-d",restore,"--exit-on-error"),dump,null);
      String restoredUrl=url.substring(0,url.lastIndexOf('/')+1)+restore;
      var restored=new JdbcTemplate(new DriverManagerDataSource(restoredUrl,"credential_test","credential_test"));
      var row=restored.queryForMap("select * from "+schema+".credential_fixture");
      assertEquals(encrypted.ciphertext(),row.get("ciphertext"));
      assertArrayEquals(sample,vault.decrypt((String)row.get("key_id"),(String)row.get("ciphertext"),"fixture","test-worker","application/pdf"));
      var wrong=new CredentialVault(true,"backup-key","backup-key:"+Base64.getEncoder().encodeToString(new byte[32]),3310,false,"","",false);
      assertThrows(org.springframework.web.server.ResponseStatusException.class,()->wrong.decrypt((String)row.get("key_id"),(String)row.get("ciphertext"),"fixture","test-worker","application/pdf"));
    }finally{
      Arrays.fill(key,(byte)0);Files.deleteIfExists(dump);
      db.execute("drop schema if exists "+schema+" cascade");
      run(List.of("docker","exec",container,"dropdb","-U","credential_test","--if-exists",restore),null,null);
    }
  }
}
