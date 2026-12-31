package com.example.remoteportal.service;

/** Why a Google sign-in was refused. The reason goes in the address of the sign-in page and in the log, so it never holds personal details. */
public class GoogleAccountException extends IllegalStateException {
  public enum Reason { EXISTS, CONFIRM, PENDING, DISABLED, TAKEN, MISMATCH, EXPIRED, UNAVAILABLE }
  private final Reason reason;
  public GoogleAccountException(Reason reason, String message) { super(message); this.reason = reason; }
  public Reason reason() { return reason; }
}
