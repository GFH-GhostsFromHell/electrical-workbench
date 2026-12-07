-- Run with psql -X -v ON_ERROR_STOP=1 and the three parameters described in the release guide.
-- The operator verifies ownership, stops portal instances and resolves external obligations first.
-- Optional provider_approval=VERIFIED_TERMINAL_STRIPE permits a previously paid standalone password account
-- ONLY after reviewing provider records and documenting cancellation/checkout/retention evidence.
\if :{?provider_approval}
\else
  \set provider_approval NOT_APPROVED
\endif
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TEMP TABLE deletion_input ON COMMIT DROP AS
  SELECT :'username'::text AS username, :'seed_username'::text AS seed_username, :'admin_username'::text AS admin_username, :'provider_approval'::text AS provider_approval;

DO $guard$
DECLARE
  u text;
  target client_account%ROWTYPE;
  other_clients integer;
  approval text;
BEGIN
  SELECT username,provider_approval INTO STRICT u,approval FROM deletion_input;
  IF EXISTS (SELECT 1 FROM deletion_input WHERE lower(u) IN (lower(seed_username),lower(admin_username))
             OR trim(seed_username)='' OR trim(admin_username)='') THEN
    RAISE EXCEPTION 'Reserved identity. Review the deployment configuration before processing.';
  END IF;
  SELECT count(*) INTO other_clients FROM pg_stat_activity
    WHERE datname=current_database() AND pid<>pg_backend_pid() AND backend_type='client backend';
  IF other_clients<>0 THEN RAISE EXCEPTION 'Stop all application instances and database clients before erasure.'; END IF;
  IF (SELECT count(*) FROM client_account WHERE lower(username)=lower(u))<>1 THEN
    RAISE EXCEPTION 'Missing or ambiguous account identity.';
  END IF;
  SELECT * INTO STRICT target FROM client_account WHERE username=u FOR UPDATE;
  PERFORM 1 FROM account_deletion_request WHERE username=u FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No authenticated request for this account.'; END IF;
  IF coalesce(target.play_purchase_reserved,false) OR target.play_granted_tier IS NOT NULL
    THEN RAISE EXCEPTION 'Play subscription/reservation requires provider reconciliation before erasure.'; END IF;
  IF target.auth_provider IS DISTINCT FROM 'PASSWORD' OR target.google_subject IS NOT NULL
    OR target.subscription_tier IS DISTINCT FROM 'TIER_1'
    OR EXISTS (SELECT FROM chatgpt_web_connection WHERE lower(username)=lower(u))
    THEN RAISE EXCEPTION 'Provider, subscription or entitlement review required.'; END IF;
  IF target.stripe_customer_id IS NOT NULL OR target.stripe_subscription_id IS NOT NULL OR target.stripe_checkout_session_id IS NOT NULL THEN
    IF approval IS DISTINCT FROM 'VERIFIED_TERMINAL_STRIPE' OR
       (target.stripe_subscription_id IS NOT NULL AND coalesce(target.stripe_subscription_status,'') NOT IN ('canceled','incomplete_expired'))
       THEN RAISE EXCEPTION 'Stripe subscription or checkout requires verified terminal provider approval.'; END IF;
  END IF;
  IF to_regclass('billing_purchase_reservation') IS NOT NULL THEN
    IF EXISTS (SELECT FROM billing_purchase_reservation WHERE username=u) THEN
      RAISE EXCEPTION 'Unresolved purchase reservation requires provider reconciliation.';
    END IF;
  END IF;
  IF to_regclass('play_subscription_ledger') IS NOT NULL THEN
    IF EXISTS (SELECT FROM play_subscription_ledger p JOIN billing_account_binding b ON b.account_id=p.account_id WHERE b.username=u) THEN
      RAISE EXCEPTION 'Play ledger history requires provider and retention review.';
    END IF;
  END IF;

  IF EXISTS (SELECT FROM enterprise_account WHERE lower(owner_username)=lower(u))
    OR EXISTS (SELECT FROM enterprise_member WHERE lower(u) IN (lower(owner_username),lower(member_username)))
    OR EXISTS (SELECT FROM ewb_field_task WHERE lower(u) IN (lower(owner_name),lower(created_by),lower(assigned_to)))
    OR EXISTS (SELECT FROM ewb_project_manager WHERE lower(u) IN (lower(owner_name),lower(member_name),lower(granted_by)))
    OR EXISTS (SELECT FROM ewb_project_access_event WHERE lower(u) IN (lower(owner_name),lower(member_name),lower(actor)))
    OR EXISTS (SELECT FROM ewb_design_revision WHERE lower(u) IN (lower(owner_name),lower(author_name)))
    OR EXISTS (SELECT FROM ewb_operational_event WHERE lower(actor)=lower(u))
    OR EXISTS (SELECT FROM ewb_field_message WHERE lower(actor)=lower(u))
    OR EXISTS (SELECT FROM ewb_field_evidence WHERE lower(actor)=lower(u))
    OR EXISTS (SELECT FROM ewb_field_event WHERE lower(actor)=lower(u))
    OR EXISTS (SELECT FROM trade_credential WHERE lower(shared_owner)=lower(u) OR (username=u AND shared_owner IS NOT NULL))
    OR EXISTS (SELECT FROM trade_credential_audit WHERE lower(actor_username)=lower(u) AND subject_username<>u)
    OR EXISTS (SELECT FROM device_security_recovery_requests WHERE lower(decided_by)=lower(u) AND owner_username<>u)
    OR EXISTS (SELECT FROM device_security_escrow_release WHERE lower(decided_by)=lower(u) AND owner_username<>u)
    OR EXISTS (SELECT FROM user_feature_override WHERE lower(updated_by)=lower(u) AND username<>u)
    THEN RAISE EXCEPTION 'Shared records require ownership and retention review.'; END IF;
END $guard$;

-- Reserve the former username to prevent offline clients restoring old records into a new account.
CREATE TABLE IF NOT EXISTS erased_account_receipt (
  username_digest bytea PRIMARY KEY, receipt uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  completed_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION reject_retired_workbench_name() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM erased_account_receipt WHERE username_digest=sha256(convert_to(lower(NEW.username),'UTF8'))) THEN
    RAISE EXCEPTION 'Account identifier is unavailable';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER prevent_erased_account_registration BEFORE INSERT OR UPDATE OF username ON client_account
  FOR EACH ROW EXECUTE FUNCTION reject_retired_workbench_name();
CREATE OR REPLACE TRIGGER prevent_erased_account_sync BEFORE INSERT OR UPDATE ON account_sync_record
  FOR EACH ROW EXECUTE FUNCTION reject_retired_workbench_name();

DO $erase$
DECLARE u text;
BEGIN
  SELECT username INTO STRICT u FROM deletion_input;
  INSERT INTO erased_account_receipt(username_digest) VALUES(sha256(convert_to(lower(u),'UTF8')));
  DELETE FROM account_action_code WHERE lower(username)=lower(u) OR lower(lookup_key)=lower(u);
  DELETE FROM account_sync_record WHERE lower(username)=lower(u);
  DELETE FROM client_configuration WHERE lower(username)=lower(u);
  DELETE FROM user_feature_override WHERE lower(username)=lower(u);
  DELETE FROM device_security_escrow_release WHERE lower(owner_username)=lower(u);
  DELETE FROM device_security_escrow WHERE lower(owner_username)=lower(u);
  DELETE FROM device_security_recovery_requests WHERE lower(owner_username)=lower(u);
  DELETE FROM device_security_chat WHERE lower(owner_username)=lower(u);
  DELETE FROM device_security_status WHERE lower(owner_username)=lower(u);
  -- Credential files, their subject audit events and MFA state reference client_account ON DELETE CASCADE.
  DELETE FROM client_account WHERE username=u;
  DELETE FROM account_deletion_request WHERE username=u;
END $erase$;
SELECT receipt,completed_at FROM erased_account_receipt JOIN deletion_input
  ON username_digest=sha256(convert_to(lower(username),'UTF8'));
COMMIT;
