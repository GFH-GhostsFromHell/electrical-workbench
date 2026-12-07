package com.example.remoteportal.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Base64;

/** Strict Pub/Sub wrapper and Google Play package validation. */
public record PlayNotification(Kind kind,String token,String orderId) {
    public enum Kind { TEST,SUBSCRIPTION,FULL_VOID,IGNORED }
    public record Delivery(String id,PlayNotification notice){}
    private static final ObjectMapper JSON=new ObjectMapper();
    public static Delivery parse(String body,String subscription) {
        try{
            if(body==null||body.length()>65536)throw new IllegalArgumentException();
            JsonNode root=JSON.readTree(body),msg=root.path("message");
            if(!subscription.equals(root.path("subscription").asText()))throw new IllegalArgumentException();
            String id=msg.path("messageId").asText("");
            if(!id.matches("[A-Za-z0-9_-]{1,160}"))throw new IllegalArgumentException();
            byte[] raw=Base64.getDecoder().decode(msg.path("data").asText(""));
            if(raw.length>32768)throw new IllegalArgumentException();
            JsonNode data=JSON.readTree(raw);
            if(!PlayPurchasePolicy.PACKAGE.equals(data.path("packageName").asText()))throw new IllegalArgumentException();
            if(data.hasNonNull("testNotification"))return new Delivery(id,new PlayNotification(Kind.TEST,"",""));
            if(data.hasNonNull("subscriptionNotification")){
                String token=data.path("subscriptionNotification").path("purchaseToken").asText("");
                validate(token);
                return new Delivery(id,new PlayNotification(Kind.SUBSCRIPTION,token,""));
            }
            if(data.hasNonNull("voidedPurchaseNotification")){
                var v=data.path("voidedPurchaseNotification");
                if(v.path("productType").asInt()!=1)return new Delivery(id,new PlayNotification(Kind.IGNORED,"",""));
                String token=v.path("purchaseToken").asText(""),order=v.path("orderId").asText("");
                validate(token);
                if(!order.matches("[A-Za-z0-9._~-]{10,200}"))throw new IllegalArgumentException();
                // Full refund only; partial refunds trigger current-state verification.
                return new Delivery(id,new PlayNotification(v.path("refundType").asInt()==1?Kind.FULL_VOID:Kind.SUBSCRIPTION,token,order));
            }
            return new Delivery(id,new PlayNotification(Kind.IGNORED,"",""));
        }catch(Exception rejected){throw new IllegalArgumentException("Invalid Play notification");}
    }
    private static void validate(String token){
        if(!token.matches("[A-Za-z0-9._~-]{10,4096}"))throw new IllegalArgumentException();
    }
}
