package com.example.remoteportal.service;
import org.junit.jupiter.api.Test;
import java.util.Base64;
import java.nio.charset.StandardCharsets;
import static org.junit.jupiter.api.Assertions.*;
class PlayNotificationTest {
    private String wrap(String payload){
        return "{\"subscription\":\"projects/test/subscriptions/play\",\"message\":{\"messageId\":\"123\",\"data\":\""+Base64.getEncoder().encodeToString(payload.getBytes(StandardCharsets.UTF_8))+"\"}}";
    }
    @Test void acceptsOnlyMatchingPackageAndSubscription(){
        String sub="projects/test/subscriptions/play";
        String payload="{\"packageName\":\"com.gfh.electricalworkbench\",\"voidedPurchaseNotification\":{\"purchaseToken\":\"fixture-token-123456\",\"orderId\":\"GPA.1234-5678-9012-34567\",\"productType\":1,\"refundType\":1}}";
        var d=PlayNotification.parse(wrap(payload),sub);
        assertEquals(PlayNotification.Kind.FULL_VOID,d.notice().kind());
        assertEquals("123",d.id());
        assertEquals(PlayNotification.Kind.SUBSCRIPTION,PlayNotification.parse(wrap(payload.replace("\"refundType\":1","\"refundType\":2")),sub).notice().kind());
        assertThrows(IllegalArgumentException.class,()->PlayNotification.parse(wrap(payload),"wrong"));
        assertThrows(IllegalArgumentException.class,()->PlayNotification.parse(wrap(payload.replace("com.gfh.electricalworkbench","other.app")),sub));
    }
}
