package com.example.remoteportal.service;

import jakarta.annotation.PostConstruct;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class EnterpriseAccountService {
  static final int INVITATION_DAYS = 14, MAX_WAITING = 50;
  private static final List<String> MEMBER_TIERS = List.of("TIER_1", "TIER_2", "TIER_3");

  private final JdbcTemplate db;
  private final ClientAccountStore accounts;

  public EnterpriseAccountService(JdbcTemplate db, ClientAccountStore accounts) {
    this.db = db;
    this.accounts = accounts;
  }

  @PostConstruct
  void init() {
    db.execute("alter table client_account add column if not exists requested_tier varchar(20) default 'TIER_1'");
    db.execute("alter table client_account add column if not exists stripe_subscription_status varchar(40)");
    db.execute("create table if not exists enterprise_account (owner_username varchar(255) primary key, business_name varchar(255) not null, created_at timestamp not null, updated_at timestamp not null)");
    db.execute("create table if not exists ewb_project_manager (owner_name varchar(255) not null, project_name varchar(160) not null, member_name varchar(255) not null, granted_by varchar(255) not null, granted_at varchar(40) not null, primary key(owner_name,project_name,member_name))");
    db.execute("create table if not exists enterprise_member (member_username varchar(255) primary key, owner_username varchar(255) not null, assigned_tier varchar(20) not null, prior_tier varchar(20) not null, role_label varchar(120), added_at timestamp not null, updated_at timestamp not null)");
    db.execute("create table if not exists enterprise_invitation (id varchar(36) primary key, owner_username varchar(255) not null, member_username varchar(255) not null, assigned_tier varchar(20) not null, role_label varchar(120), state varchar(12) not null, created_at timestamp not null, expires_at timestamp not null)");
    db.execute("create unique index if not exists enterprise_invitation_pair on enterprise_invitation(owner_username,member_username)");
  }

  public Map<String,Object> dashboard(String ownerUsername) {
    requireEnterpriseOwner(ownerUsername);
    ensureEnterpriseAccount(ownerUsername);
    Map<String,Object> result = new LinkedHashMap<>();
    result.put("ownerUsername", ownerUsername);
    result.put("businessName", businessName(ownerUsername));
    List<Map<String,Object>> members = members(ownerUsername);
    result.put("members", members);
    result.put("invitations", sentInvitations(ownerUsername));
    result.put("seatCount", members.size());
    result.put("tier1Count", countTier(members, "TIER_1"));
    result.put("tier2Count", countTier(members, "TIER_2"));
    result.put("tier3Count", countTier(members, "TIER_3"));
    return result;
  }

  public Map<String,Object> membership(String username) {
    List<Map<String,Object>> rows = db.query(
        "select em.owner_username,em.assigned_tier,em.prior_tier,em.role_label,ea.business_name from enterprise_member em left join enterprise_account ea on lower(ea.owner_username)=lower(em.owner_username) where lower(em.member_username)=lower(?)",
        (rs,row) -> {
          Map<String,Object> m = new LinkedHashMap<>();
          m.put("managed", true);
          m.put("ownerUsername", rs.getString("owner_username"));
          m.put("assignedTier", rs.getString("assigned_tier"));
          m.put("planAfterLeaving", normalizePriorTier(rs.getString("prior_tier")));
          m.put("roleLabel", Objects.toString(rs.getString("role_label"), ""));
          m.put("businessName", Objects.toString(rs.getString("business_name"), rs.getString("owner_username")));
          return m;
        }, username);
    if (rows.isEmpty()) return Map.of("managed", false);
    return rows.getFirst();
  }

  public Map<String,Object> renameBusiness(String ownerUsername, String businessName) {
    requireEnterpriseOwner(ownerUsername);
    ensureEnterpriseAccount(ownerUsername);
    String name = clean(businessName);
    if (name.isBlank()) throw new IllegalArgumentException("Business name is required.");
    if (name.length() > 255) throw new IllegalArgumentException("Business name is too long.");
    db.update("update enterprise_account set business_name=?,updated_at=? where lower(owner_username)=lower(?)",
        name, Timestamp.from(Instant.now()), ownerUsername);
    return dashboard(ownerUsername);
  }

  /**
   * Invites someone. They join, and their plan changes, only when they accept. For a person already on this team it updates the seat.
   * What the owner is told here says nothing about the person's own plan, payments or other employer; those are checked when they accept.
   */
  @Transactional
  public Map<String,Object> addMember(String ownerUsername, String memberUsername, String assignedTier, String roleLabel) {
    requireEnterpriseOwner(ownerUsername);
    ensureEnterpriseAccount(ownerUsername);
    String member = clean(memberUsername);
    if (member.isBlank()) throw new IllegalArgumentException("Member username is required.");
    if (ownerUsername.equalsIgnoreCase(member)) throw new IllegalArgumentException("The enterprise owner cannot be added as a managed seat.");
    String tier = normalizeMemberTier(assignedTier);
    String role = normalizeRole(roleLabel);
    try { member = String.valueOf(accounts.get(member).get("username")); }
    catch (UsernameNotFoundException ex) { throw new IllegalArgumentException("That user account could not be found."); }

    if (ownerUsername.equalsIgnoreCase(managingOwner(member))) {
      updateMemberTier(ownerUsername, member, tier);
      return updateMemberRole(ownerUsername, member, role);
    }
    Instant now = Instant.now();
    db.update("delete from enterprise_invitation where expires_at<?", Timestamp.from(now));
    List<String> state = db.query("select state from enterprise_invitation where lower(owner_username)=lower(?) and lower(member_username)=lower(?)", (rs,row) -> rs.getString(1), ownerUsername, member);
    if (state.contains("DECLINED")) throw new IllegalArgumentException("This person declined your invitation. You can invite them again 30 days after they declined.");
    Integer waiting = db.queryForObject("select count(*) from enterprise_invitation where lower(owner_username)=lower(?) and state='PENDING' and lower(member_username)<>lower(?)", Integer.class, ownerUsername, member);
    if (waiting != null && waiting >= MAX_WAITING) throw new IllegalArgumentException("You have " + MAX_WAITING + " invitations waiting. Cancel some before sending more.");
    // A changed offer gets a new id, so nobody can accept terms they have not seen.
    db.update("delete from enterprise_invitation where lower(owner_username)=lower(?) and lower(member_username)=lower(?)", ownerUsername, member);
    db.update("insert into enterprise_invitation(id,owner_username,member_username,assigned_tier,role_label,state,created_at,expires_at) values(?,?,?,?,?,?,?,?)",
        UUID.randomUUID().toString(), ownerUsername, member, tier, role, "PENDING", Timestamp.from(now), Timestamp.from(now.plus(Duration.ofDays(INVITATION_DAYS))));
    return dashboard(ownerUsername);
  }

  /** Invitations waiting for this person. */
  public List<Map<String,Object>> invitationsFor(String username) {
    List<Map<String,Object>> found = db.query(
        "select i.id,i.owner_username,i.assigned_tier,i.role_label,i.expires_at,ea.business_name from enterprise_invitation i left join enterprise_account ea on lower(ea.owner_username)=lower(i.owner_username) where lower(i.member_username)=lower(?) and i.state='PENDING' and i.expires_at>? order by i.created_at",
        (rs,row) -> {
          Map<String,Object> m = new LinkedHashMap<>();
          m.put("id", rs.getString("id"));
          m.put("ownerUsername", rs.getString("owner_username"));
          m.put("businessName", Objects.toString(rs.getString("business_name"), rs.getString("owner_username")));
          m.put("assignedTier", rs.getString("assigned_tier"));
          m.put("roleLabel", Objects.toString(rs.getString("role_label"), ""));
          m.put("expiresAt", rs.getTimestamp("expires_at").toInstant().toString());
          return m;
        }, username, Timestamp.from(Instant.now()));
    return found.stream().filter(m -> activeOwner(String.valueOf(m.get("ownerUsername")))).toList();
  }

  @Transactional
  public Map<String,Object> acceptInvitation(String username, String id) {
    Map<String,Object> offer = waitingInvitation(username, id);
    String owner = String.valueOf(offer.get("ownerUsername")), tier = String.valueOf(offer.get("assignedTier"));
    Map<String,Object> account = accounts.get(username);
    String member = String.valueOf(account.get("username")), currentTier = Objects.toString(account.get("subscriptionTier"), "TIER_1");
    if ("TIER_4".equalsIgnoreCase(currentTier)) throw new IllegalArgumentException("Your account is a Tier 4 business itself, so it cannot join another business.");
    if (isManagedMember(member)) throw new IllegalArgumentException("You are already on a business team. Ask that business to remove you first.");
    String stripeStatus = firstString("select coalesce(stripe_subscription_status,'') from client_account where lower(username)=lower(?)", member);
    if (List.of("active", "trialing").contains(stripeStatus.toLowerCase(Locale.ROOT)))
      throw new IllegalArgumentException("You are paying for your own plan. Cancel it first so you are not charged for it while the business manages your plan.");
    Timestamp now = Timestamp.from(Instant.now());
    // Only one request can use the invitation, and a person can only be on one team.
    if (db.update("delete from enterprise_invitation where id=? and state='PENDING'", id) != 1) throw new IllegalArgumentException("This invitation is no longer available.");
    try {
      db.update("insert into enterprise_member(member_username,owner_username,assigned_tier,prior_tier,role_label,added_at,updated_at) values(?,?,?,?,?,?,?)",
          member, owner, tier, normalizePriorTier(currentTier), String.valueOf(offer.get("roleLabel")), now, now);
    } catch (DuplicateKeyException ex) { throw new IllegalArgumentException("You are already on a business team."); }
    db.update("update client_account set subscription_tier=?,requested_tier=? where lower(username)=lower(?)", tier, tier, member);
    return membership(member);
  }

  /** The declined row stays for 30 days so the same business cannot keep asking. */
  @Transactional
  public void declineInvitation(String username, String id) {
    waitingInvitation(username, id);
    db.update("update enterprise_invitation set state='DECLINED',expires_at=? where id=? and state='PENDING'", Timestamp.from(Instant.now().plus(Duration.ofDays(30))), id);
  }

  public Map<String,Object> cancelInvitation(String ownerUsername, String id) {
    requireEnterpriseOwner(ownerUsername);
    if (db.update("delete from enterprise_invitation where id=? and lower(owner_username)=lower(?) and state='PENDING'", id, ownerUsername) != 1)
      throw new IllegalArgumentException("That invitation is no longer waiting.");
    return dashboard(ownerUsername);
  }

  private Map<String,Object> waitingInvitation(String username, String id) {
    return invitationsFor(username).stream().filter(m -> m.get("id").equals(id)).findFirst()
        .orElseThrow(() -> new IllegalArgumentException("This invitation has expired, was changed or was withdrawn. Refresh to see the current ones."));
  }

  private boolean activeOwner(String owner) {
    try { return Boolean.TRUE.equals(accounts.get(owner).get("enabled")) && "TIER_4".equalsIgnoreCase(accounts.tier(owner)); }
    catch (UsernameNotFoundException ex) { return false; }
  }

  private List<Map<String,Object>> sentInvitations(String ownerUsername) {
    return db.query("select id,member_username,assigned_tier,role_label,state,created_at,expires_at from enterprise_invitation where lower(owner_username)=lower(?) and expires_at>? order by created_at",
        (rs,row) -> {
          Map<String,Object> m = new LinkedHashMap<>();
          m.put("id", rs.getString("id"));
          m.put("username", rs.getString("member_username"));
          m.put("subscriptionTier", rs.getString("assigned_tier"));
          m.put("roleLabel", Objects.toString(rs.getString("role_label"), ""));
          m.put("state", rs.getString("state"));
          m.put("changedAt", rs.getTimestamp("created_at").toInstant().toString());
          m.put("expiresAt", rs.getTimestamp("expires_at").toInstant().toString());
          return m;
        }, ownerUsername, Timestamp.from(Instant.now()));
  }

  public Map<String,Object> updateMemberTier(String ownerUsername, String memberUsername, String assignedTier) {
    requireEnterpriseOwner(ownerUsername);
    String tier = normalizeMemberTier(assignedTier);
    requireOwnedMember(ownerUsername, memberUsername);
    Timestamp now = Timestamp.from(Instant.now());
    db.update("update enterprise_member set assigned_tier=?,updated_at=? where lower(member_username)=lower(?) and lower(owner_username)=lower(?)",
        tier, now, memberUsername, ownerUsername);
    db.update("update client_account set subscription_tier=?,requested_tier=? where lower(username)=lower(?)", tier, tier, memberUsername);
    return dashboard(ownerUsername);
  }

  public Map<String,Object> updateMemberRole(String ownerUsername, String memberUsername, String roleLabel) {
    requireEnterpriseOwner(ownerUsername);
    requireOwnedMember(ownerUsername, memberUsername);
    db.update("update enterprise_member set role_label=?,updated_at=? where lower(member_username)=lower(?) and lower(owner_username)=lower(?)",
        normalizeRole(roleLabel), Timestamp.from(Instant.now()), memberUsername, ownerUsername);
    return dashboard(ownerUsername);
  }

  @Transactional
  public Map<String,Object> removeMember(String ownerUsername, String memberUsername) {
    requireEnterpriseOwner(ownerUsername);
    endMembership(ownerUsername, memberUsername);
    return dashboard(ownerUsername);
  }

  /** A person can always leave, whatever plan the business is on. The owner sees for 30 days that they left. */
  @Transactional
  public Map<String,Object> leaveTeam(String username, String expectedOwner) {
    String owner = managingOwner(username);
    if (owner.isBlank()) throw new IllegalArgumentException("You are not on a business team.");
    if (!owner.equalsIgnoreCase(clean(expectedOwner))) throw new IllegalArgumentException("Your team has changed. Refresh and check which team you are leaving.");
    String member = String.valueOf(accounts.get(username).get("username"));
    endMembership(owner, member);
    db.update("delete from enterprise_invitation where lower(owner_username)=lower(?) and lower(member_username)=lower(?)", owner, member);
    Instant now = Instant.now();
    db.update("insert into enterprise_invitation(id,owner_username,member_username,assigned_tier,role_label,state,created_at,expires_at) values(?,?,?,?,?,?,?,?)",
        UUID.randomUUID().toString(), owner, member, "TIER_1", "", "LEFT", Timestamp.from(now), Timestamp.from(now.plus(Duration.ofDays(30))));
    return membership(member);
  }

  private void endMembership(String ownerUsername, String memberUsername) {
    List<String> prior = db.query(
        "select prior_tier from enterprise_member where lower(member_username)=lower(?) and lower(owner_username)=lower(?)",
        (rs,row) -> rs.getString(1), memberUsername, ownerUsername);
    if (prior.isEmpty()) throw new IllegalArgumentException("That user is not part of this business account.");
    String restoreTier = normalizePriorTier(prior.getFirst());
    db.update("delete from ewb_project_manager where member_name=lower(?) and owner_name=lower(?)",memberUsername,ownerUsername);
    db.update("delete from enterprise_member where lower(member_username)=lower(?) and lower(owner_username)=lower(?)", memberUsername, ownerUsername);
    db.update("update client_account set subscription_tier=?,requested_tier=? where lower(username)=lower(?)", restoreTier, restoreTier, memberUsername);
  }

  /** Whether anyone else can currently work in this company. */
  public boolean hasActiveMembers(String ownerUsername) {
    Integer count = db.queryForObject("select count(*) from enterprise_member em join client_account ca on lower(ca.username)=lower(em.member_username) where lower(em.owner_username)=lower(?) and ca.enabled=true", Integer.class, ownerUsername);
    return count != null && count > 0;
  }

  public boolean isManagedMember(String username) {
    Integer count = db.queryForObject("select count(*) from enterprise_member where lower(member_username)=lower(?)", Integer.class, username);
    return count != null && count > 0;
  }

  public String managingOwner(String username) {
    return firstString("select owner_username from enterprise_member where lower(member_username)=lower(?)", username);
  }

  private List<Map<String,Object>> members(String ownerUsername) {
    return db.query(
        "select em.member_username,em.assigned_tier,em.role_label,em.added_at,ca.display_name,ca.email,ca.enabled,ca.auth_provider from enterprise_member em join client_account ca on lower(ca.username)=lower(em.member_username) where lower(em.owner_username)=lower(?) order by coalesce(ca.display_name,ca.username),ca.username",
        (rs,row) -> {
          Map<String,Object> m = new LinkedHashMap<>();
          m.put("username", rs.getString("member_username"));
          m.put("displayName", Objects.toString(rs.getString("display_name"), rs.getString("member_username")));
          m.put("email", Objects.toString(rs.getString("email"), ""));
          m.put("subscriptionTier", rs.getString("assigned_tier"));
          m.put("roleLabel", Objects.toString(rs.getString("role_label"), ""));
          m.put("enabled", rs.getBoolean("enabled"));
          m.put("authProvider", Objects.toString(rs.getString("auth_provider"), "PASSWORD"));
          Timestamp added = rs.getTimestamp("added_at");
          m.put("addedAt", added == null ? "" : added.toInstant().toString());
          return m;
        }, ownerUsername);
  }

  private void requireEnterpriseOwner(String username) {
    String tier;
    try { tier = accounts.tier(username); }
    catch (Exception ex) { throw new IllegalStateException("Enterprise account could not be verified."); }
    if (!"TIER_4".equalsIgnoreCase(tier)) throw new IllegalStateException("A Tier 4 Business / Enterprise account is required.");
  }

  private void ensureEnterpriseAccount(String ownerUsername) {
    Integer count = db.queryForObject("select count(*) from enterprise_account where lower(owner_username)=lower(?)", Integer.class, ownerUsername);
    if (count != null && count > 0) return;
    Map<String,Object> owner = accounts.get(ownerUsername);
    String display = Objects.toString(owner.get("displayName"), ownerUsername);
    String defaultName = display + " Team";
    Timestamp now = Timestamp.from(Instant.now());
    db.update("insert into enterprise_account(owner_username,business_name,created_at,updated_at) values(?,?,?,?)",
        ownerUsername, defaultName, now, now);
  }

  private String businessName(String ownerUsername) {
    String name = firstString("select business_name from enterprise_account where lower(owner_username)=lower(?)", ownerUsername);
    return name.isBlank() ? ownerUsername : name;
  }

  private void requireOwnedMember(String ownerUsername, String memberUsername) {
    Integer count = db.queryForObject(
        "select count(*) from enterprise_member where lower(owner_username)=lower(?) and lower(member_username)=lower(?)",
        Integer.class, ownerUsername, memberUsername);
    if (count == null || count == 0) throw new IllegalArgumentException("That user is not part of this business account.");
  }

  private String firstString(String sql, String value) {
    List<String> rows = db.query(sql, (rs,row) -> Objects.toString(rs.getString(1), ""), value);
    return rows.isEmpty() ? "" : rows.getFirst();
  }

  private static long countTier(List<Map<String,Object>> members, String tier) {
    return members.stream().filter(m -> tier.equals(m.get("subscriptionTier"))).count();
  }

  private static String normalizeMemberTier(String tier) {
    String t = clean(tier).toUpperCase(Locale.ROOT);
    if (!MEMBER_TIERS.contains(t)) throw new IllegalArgumentException("Enterprise seats can only be assigned Tier 1, Tier 2, or Tier 3.");
    return t;
  }

  private static String normalizePriorTier(String tier) {
    String t = clean(tier).toUpperCase(Locale.ROOT);
    return MEMBER_TIERS.contains(t) ? t : "TIER_1";
  }

  private static String normalizeRole(String role) {
    String value = clean(role);
    if (value.length() > 120) throw new IllegalArgumentException("Role label is too long.");
    return value;
  }

  private static String clean(String value) { return value == null ? "" : value.trim(); }
}
