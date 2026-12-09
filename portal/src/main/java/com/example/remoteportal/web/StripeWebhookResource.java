package com.example.remoteportal.web;

import com.example.remoteportal.service.TierCheckoutService;
import com.stripe.exception.SignatureVerificationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class StripeWebhookResource {
  private static final Logger LOG = LoggerFactory.getLogger(StripeWebhookResource.class);
  private final TierCheckoutService billing;

  public StripeWebhookResource(TierCheckoutService billing) {
    this.billing = billing;
  }

  @PostMapping(value = "/api/public/stripe/webhook", consumes = MediaType.APPLICATION_JSON_VALUE)
  public ResponseEntity<Map<String, Boolean>> webhook(@RequestBody String payload,
      @RequestHeader(value = "Stripe-Signature", required = false) String signature) {
    if (signature == null || signature.isBlank()) {
      return ResponseEntity.badRequest().body(Map.of("received", false));
    }
    try {
      billing.handleWebhook(payload, signature);
      return ResponseEntity.ok(Map.of("received", true));
    } catch (SignatureVerificationException | IllegalArgumentException ex) {
      return ResponseEntity.badRequest().body(Map.of("received", false));
    } catch (Exception ex) {
      LOG.warn("Stripe webhook processing failed (type={})", ex.getClass().getSimpleName());
      return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("received", false));
    }
  }
}
