package com.example.remoteportal.service;

import org.junit.jupiter.api.Test;
import java.security.SecureRandom;
import java.util.Base64;
import static org.junit.jupiter.api.Assertions.*;

class PlayTokenCipherTest {
    @Test void tokenIsBoundToAccountKeyAndDomainAndCannotBeTampered() {
        byte[] key=new byte[32];new SecureRandom().nextBytes(key);
        var cipher=new PlayTokenCipher(key,"test");
        var live=new PlayTokenCipher(key,"live");
        String account="a".repeat(64),token="test-purchase-token-123456789";
        var first=cipher.seal(account,token);
        var next=cipher.seal(account,token);
        assertEquals(token,cipher.open(account,first));
        assertEquals(first.fingerprint(),next.fingerprint());
        assertNotEquals(first.envelope(),next.envelope());
        assertFalse(first.envelope().contains(token));
        assertNotEquals(first.fingerprint(),live.fingerprint(token));
        assertThrows(IllegalArgumentException.class,()->cipher.open("b".repeat(64),first));
        assertThrows(IllegalArgumentException.class,()->live.open(account,first));
        var parts=first.envelope().split("\\.");
        byte[] bytes=Base64.getUrlDecoder().decode(parts[2]);bytes[0]^=1;
        var changed=new PlayTokenCipher.Sealed(first.fingerprint(),parts[0]+"."+parts[1]+"."+Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
        assertThrows(IllegalArgumentException.class,()->cipher.open(account,changed));
        assertThrows(IllegalArgumentException.class,()->cipher.open(account,new PlayTokenCipher.Sealed("c".repeat(64),first.envelope())));
        assertThrows(IllegalArgumentException.class,()->cipher.seal(account,"../bad/path"));
        assertThrows(IllegalArgumentException.class,()->new PlayTokenCipher(new byte[31],"test"));
    }
}
