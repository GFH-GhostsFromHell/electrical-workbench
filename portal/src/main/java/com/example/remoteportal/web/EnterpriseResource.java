package com.example.remoteportal.web;

import com.example.remoteportal.service.EnterpriseAccountService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/enterprise")
public class EnterpriseResource {
  private final EnterpriseAccountService enterprise;

  public EnterpriseResource(EnterpriseAccountService enterprise) {
    this.enterprise = enterprise;
  }

  @GetMapping
  public Map<String,Object> dashboard(Principal principal) {
    return ownerCall(() -> enterprise.dashboard(principal.getName()));
  }

  @GetMapping("/membership")
  public Map<String,Object> membership(Principal principal) {
    return enterprise.membership(principal.getName());
  }

  public record BusinessUpdate(String businessName) {}

  @PutMapping
  public Map<String,Object> renameBusiness(Principal principal, @RequestBody BusinessUpdate update) {
    return ownerCall(() -> enterprise.renameBusiness(principal.getName(), update == null ? null : update.businessName()));
  }

  public record MemberAdd(String username, String subscriptionTier, String roleLabel) {}

  @PostMapping("/members")
  public Map<String,Object> addMember(Principal principal, @RequestBody MemberAdd update) {
    return ownerCall(() -> enterprise.addMember(
        principal.getName(),
        update == null ? null : update.username(),
        update == null ? null : update.subscriptionTier(),
        update == null ? null : update.roleLabel()));
  }

  // A plain web form cannot send this header, so another site cannot accept or decline on someone's behalf.
  private static final String INVITATION = "X-EWB-Invitation-Action=1";

  @GetMapping("/invitations")
  public ResponseEntity<List<Map<String,Object>>> invitations(Principal principal) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(enterprise.invitationsFor(principal.getName()));
  }

  @PostMapping(value = "/invitations/{id}/accept", headers = INVITATION)
  public Map<String,Object> accept(Principal principal, @PathVariable String id) {
    return ownerCall(() -> enterprise.acceptInvitation(principal.getName(), id));
  }

  @PostMapping(value = "/invitations/{id}/decline", headers = INVITATION)
  public Map<String,Object> decline(Principal principal, @PathVariable String id) {
    return ownerCall(() -> { enterprise.declineInvitation(principal.getName(), id); return Map.of("declined", true); });
  }

  public record Leave(String ownerUsername) {}

  @PostMapping(value = "/membership/leave", headers = INVITATION)
  public Map<String,Object> leave(Principal principal, @RequestBody Leave request) {
    return ownerCall(() -> enterprise.leaveTeam(principal.getName(), request == null ? null : request.ownerUsername()));
  }

  @DeleteMapping("/invitations/{id}")
  public Map<String,Object> cancel(Principal principal, @PathVariable String id) {
    return ownerCall(() -> enterprise.cancelInvitation(principal.getName(), id));
  }

  /** The pages show this reason, for example why an invitation cannot be accepted. */
  @ExceptionHandler(ResponseStatusException.class)
  public ResponseEntity<Map<String,Object>> refused(ResponseStatusException ex) {
    return ResponseEntity.status(ex.getStatusCode()).contentType(MediaType.APPLICATION_JSON).body(Map.of("message", ex.getReason() == null ? "Request failed" : ex.getReason()));
  }

  public record TierUpdate(String subscriptionTier) {}

  @PutMapping("/members/{username}/tier")
  public Map<String,Object> updateTier(Principal principal, @PathVariable String username, @RequestBody TierUpdate update) {
    return ownerCall(() -> enterprise.updateMemberTier(principal.getName(), username, update == null ? null : update.subscriptionTier()));
  }

  public record RoleUpdate(String roleLabel) {}

  @PutMapping("/members/{username}/role")
  public Map<String,Object> updateRole(Principal principal, @PathVariable String username, @RequestBody RoleUpdate update) {
    return ownerCall(() -> enterprise.updateMemberRole(principal.getName(), username, update == null ? null : update.roleLabel()));
  }

  @DeleteMapping("/members/{username}")
  public Map<String,Object> removeMember(Principal principal, @PathVariable String username) {
    return ownerCall(() -> enterprise.removeMember(principal.getName(), username));
  }

  private Map<String,Object> ownerCall(Action action) {
    try {
      return action.run();
    } catch (IllegalStateException ex) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
    } catch (IllegalArgumentException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
    }
  }

  @FunctionalInterface
  private interface Action { Map<String,Object> run(); }
}
