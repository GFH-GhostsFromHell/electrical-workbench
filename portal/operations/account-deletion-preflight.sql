-- Read-only preflight. Run on an authorized database connection:
-- psql -X -v ON_ERROR_STOP=1 -v username='<verified exact account>' -f account-deletion-preflight.sql
-- Does not return names, email addresses, tokens, payment identifiers or record contents.
BEGIN TRANSACTION READ ONLY;
WITH target AS (
  SELECT * FROM client_account WHERE username=:'username'
), refs AS (
  SELECT 'enterprise ownership' AS review, count(*) AS records FROM enterprise_account WHERE lower(owner_username)=lower(:'username')
  UNION ALL SELECT 'enterprise membership',count(*) FROM enterprise_member WHERE lower(:'username') IN (lower(owner_username),lower(member_username))
  UNION ALL SELECT 'shared task references',count(*) FROM ewb_field_task WHERE lower(:'username') IN (lower(owner_name),lower(created_by),lower(assigned_to))
  UNION ALL SELECT 'project manager references',count(*) FROM ewb_project_manager WHERE lower(:'username') IN (lower(owner_name),lower(member_name),lower(granted_by))
  UNION ALL SELECT 'project access history',count(*) FROM ewb_project_access_event WHERE lower(:'username') IN (lower(owner_name),lower(member_name),lower(actor))
  UNION ALL SELECT 'design revisions',count(*) FROM ewb_design_revision WHERE lower(:'username') IN (lower(owner_name),lower(author_name))
  UNION ALL SELECT 'operational history',count(*) FROM ewb_operational_event WHERE lower(actor)=lower(:'username')
  UNION ALL SELECT 'field messages',count(*) FROM ewb_field_message WHERE lower(actor)=lower(:'username')
  UNION ALL SELECT 'field evidence',count(*) FROM ewb_field_evidence WHERE lower(actor)=lower(:'username')
  UNION ALL SELECT 'field history',count(*) FROM ewb_field_event WHERE lower(actor)=lower(:'username')
  UNION ALL SELECT 'shared credentials',count(*) FROM trade_credential WHERE lower(shared_owner)=lower(:'username') OR (username=:'username' AND shared_owner IS NOT NULL)
  UNION ALL SELECT 'other-subject credential audit',count(*) FROM trade_credential_audit WHERE lower(actor_username)=lower(:'username') AND subject_username<>:'username'
  UNION ALL SELECT 'other-owner recovery history',count(*) FROM device_security_recovery_requests WHERE lower(decided_by)=lower(:'username') AND owner_username<>:'username'
  UNION ALL SELECT 'other-owner escrow history',count(*) FROM device_security_escrow_release WHERE lower(decided_by)=lower(:'username') AND owner_username<>:'username'
  UNION ALL SELECT 'other-owner feature overrides',count(*) FROM user_feature_override WHERE lower(updated_by)=lower(:'username') AND username<>:'username'
)
SELECT 'matching account' AS review,count(*) AS records FROM target
UNION ALL SELECT 'authenticated deletion request',count(*) FROM account_deletion_request WHERE username=:'username'
UNION ALL SELECT 'unresolved Stripe provider profile',count(*) FROM target WHERE stripe_customer_id IS NOT NULL OR stripe_subscription_id IS NOT NULL OR stripe_checkout_session_id IS NOT NULL
UNION ALL SELECT 'unresolved Play purchase',count(*) FROM target WHERE play_purchase_reserved OR play_granted_tier IS NOT NULL
UNION ALL SELECT 'unresolved Apple purchase',count(*) FROM target WHERE apple_purchase_reserved OR apple_granted_tier IS NOT NULL OR apple_grant_until IS NOT NULL
UNION ALL SELECT 'linked identity provider',count(*) FROM target WHERE auth_provider IS DISTINCT FROM 'PASSWORD' OR google_subject IS NOT NULL
UNION ALL SELECT 'linked ChatGPT connection',count(*) FROM chatgpt_web_connection WHERE lower(username)=lower(:'username')
UNION ALL SELECT 'non-free base tier',count(*) FROM target WHERE subscription_tier IS DISTINCT FROM 'TIER_1'
UNION ALL SELECT review,records FROM refs;
ROLLBACK;
