package com.example.remoteportal.service;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.scheduling.annotation.Scheduled;
import java.io.*;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;

@Service
@ConditionalOnProperty(name="app.apple.billing.sandbox-enabled",havingValue="true")
public class AppleBillingSandboxService {
    private final JdbcTemplate db;
    private final ClientAccountStore accounts;
    private final TierCheckoutService stripeSchemaDependency;
    private final AppleBillingLedger ledger;
    private final String origin,serviceId,roots,key,keyId,issuer,group;
    private AppleSandboxVerifier verifier;
    public AppleBillingSandboxService(JdbcTemplate db,ClientAccountStore accounts,TierCheckoutService stripeSchemaDependency,
        PlatformTransactionManager manager,@Value("${APP_BASE_URL:}") String origin,
        @Value("${RENDER_SERVICE_ID:}") String serviceId,@Value("${APPLE_ROOT_CA_DIRECTORY:}") String roots,
        @Value("${APPLE_IAP_PRIVATE_KEY:}") String key,@Value("${APPLE_IAP_KEY_ID:}") String keyId,
        @Value("${APPLE_IAP_ISSUER_ID:}") String issuer,@Value("${APPLE_SUBSCRIPTION_GROUP_ID:}") String group){
        this.db=db;this.accounts=accounts;this.stripeSchemaDependency=stripeSchemaDependency;this.ledger=new AppleBillingLedger(db,manager);
        this.origin=origin;this.serviceId=serviceId;this.roots=roots;this.key=key;this.keyId=keyId;this.issuer=issuer;this.group=group;
    }
    @PostConstruct void init() throws IOException {
        if(!PlayBillingSandboxService.sandboxAllowed(origin,serviceId,db.queryForObject("select current_schema",String.class))||
            List.of(roots,key,keyId,issuer,group).stream().anyMatch(String::isBlank))throw new IllegalStateException("Apple billing requires isolated sandbox configuration");
        Set<InputStream> trusted=new HashSet<>();
        try(var paths=Files.list(Path.of(roots))){
            for(var path:paths.filter(p->p.getFileName().toString().endsWith(".cer")&&Files.isRegularFile(p)).toList())
                trusted.add(new ByteArrayInputStream(Files.readAllBytes(path)));
            verifier=new AppleSandboxVerifier(trusted,key,keyId,issuer,group);
        }finally{for(var input:trusted)input.close();}
        ledger.initialize();
    }
    private String canonical(String user){
        var account=accounts.get(user);
        if(!Boolean.TRUE.equals(account.get("enabled")))throw new IllegalStateException("Account disabled");
        return (String)account.get("username");
    }
    public Map<String,Object> options(String user){
        String name=canonical(user);
        return Map.of("enabled",true,"testOnly",true,"currentTier",accounts.tier(name),"productIds",ApplePurchasePolicy.PRODUCTS.keySet());
    }
    public Map<String,Object> reserve(String user,UUID attempt){
        return Map.of("testOnly",true,"accountToken",ledger.reserve(canonical(user),attempt).toString());
    }
    public Map<String,Object> verify(String user,String jws){
        String name=canonical(user);
        boolean eligible=ledger.reconcile(name,id->verifier.verify(jws,id));
        return Map.of("testOnly",true,"accepted",true,"eligible",eligible,"currentTier",accounts.tier(name));
    }
    public void notification(String jws){
        var notice=verifier.notification(jws);
        if(notice==null)return;
        String owner=ledger.owner(notice.originalId());
        if(owner==null)return; // Device purchase/restore must establish initial ownership.
        ledger.reconcile(owner,id->{
            if(!id.equals(notice.account()))throw new IllegalArgumentException("Notification account mismatch");
            return verifier.refresh(notice.originalId(),id);
        });
    }
    @Scheduled(fixedDelay=300000,initialDelay=90000)
    public void poll(){
        for(var row:ledger.due(Instant.now().minusSeconds(300))){
            try{ledger.reconcile(row.username(),id->verifier.refresh(row.originalId(),id));}
            catch(RuntimeException failure){/* Leased access expires; retry next poll. Never log signed payloads. */}
        }
    }
}
