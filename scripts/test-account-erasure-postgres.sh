#!/usr/bin/env bash
# Exclusively for the disposable PostgreSQL CI instance, never production.
set -euo pipefail
test -n "$EWB_DELETION_TEST_CONTAINER"
psql_test(){ docker exec -i "$EWB_DELETION_TEST_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U deletion_test -d deletion_test "$@"; }
scalar(){ psql_test -Atc "$1"; }
expect(){ local got; got="$(scalar "$1")"; [[ "$got" == "$2" ]] || { echo "Unexpected test result: $got (expected $2)"; exit 1; }; }
erase(){ local name="$1"; shift; psql_test -v username="$name" -v seed_username=deletion-seed -v admin_username=deletion-admin "$@" < portal/operations/erase-personal-account.sql; }
refuse(){ local name="$1"; shift; if erase "$name" "$@" > /tmp/ewb-delete-refusal.txt 2>&1; then echo "Unsafe erasure unexpectedly succeeded"; exit 1; fi; expect "select count(*) from client_account where username='$name'" 1; }
psql_test <<'SQL'
INSERT INTO client_account(username,display_name,password_hash,enabled,subscription_tier,auth_provider)
 SELECT n,n,'fixture-only',true,'TIER_1','PASSWORD' FROM unnest(ARRAY['free-fixture','stripe-terminal','stripe-active','play-terminal','play-active','play-abandoned','apple-fixture','apple-terminal','enterprise-fixture','other-fixture']) n;
INSERT INTO account_deletion_request(username,requested_at)
 SELECT username,now() FROM client_account WHERE username LIKE '%-fixture' OR username LIKE 'stripe-%' OR username LIKE 'play-%' OR username LIKE 'apple-%';
UPDATE client_account SET stripe_customer_id='cus_fixture',stripe_subscription_id='sub_terminal',stripe_subscription_status='canceled' WHERE username='stripe-terminal';
UPDATE client_account SET stripe_customer_id='cus_fixture2',stripe_subscription_id='sub_active',stripe_subscription_status='active' WHERE username='stripe-active';
UPDATE client_account SET play_purchase_reserved=true WHERE username LIKE 'play-%';
UPDATE client_account SET apple_purchase_reserved=true WHERE username in ('apple-fixture','apple-terminal');
INSERT INTO enterprise_member(member_username,owner_username,assigned_tier,prior_tier,added_at,updated_at)
 VALUES ('enterprise-fixture','other-fixture','TIER_2','TIER_1',now(),now());
INSERT INTO account_sync_record(username,bucket,record_id,revision,payload,deleted,updated_at) VALUES
 ('free-fixture','projects','own',1,'{}',false,now()),('other-fixture','projects','other',1,'{}',false,now());
-- Explicit simulated provider evidence, not a Google API response.
CREATE TABLE billing_account_binding(username varchar(255) primary key references client_account(username) on delete cascade,account_id varchar(64) not null unique);
CREATE TABLE billing_purchase_reservation(username varchar(255) primary key references billing_account_binding(username) on delete cascade,provider varchar(10) not null,attempt_id varchar(36) not null unique,created_at timestamp not null);
CREATE TABLE play_subscription_ledger(token_fingerprint varchar(64) primary key,account_id varchar(64) not null references billing_account_binding(account_id) on delete cascade,token_envelope text not null,product_id varchar(80) not null,subscription_state varchar(80) not null,expires_at timestamp not null,acknowledged boolean not null,test_purchase boolean not null,verified_at timestamp not null,order_fingerprint varchar(64));
CREATE TABLE play_token_replacement(old_fingerprint varchar(64) primary key,account_id varchar(64) not null references billing_account_binding(account_id) on delete cascade,new_fingerprint varchar(64) not null);
CREATE TABLE apple_subscription_ledger(original_id varchar(40) primary key,username varchar(255) not null references billing_account_binding(username) on delete cascade,transaction_id varchar(40) not null,tier varchar(20) not null,expires_at timestamp not null,eligible boolean not null,verified_at timestamp not null,provider_state varchar(40) not null);
INSERT INTO billing_account_binding VALUES ('play-terminal',repeat('a',64)),('play-active',repeat('b',64)),('play-abandoned',repeat('c',64));
INSERT INTO billing_purchase_reservation SELECT username,'PLAY',gen_random_uuid()::text,now() FROM billing_account_binding;
INSERT INTO billing_account_binding VALUES ('apple-terminal',repeat('f',64));
INSERT INTO billing_purchase_reservation VALUES ('apple-terminal','APPLE',gen_random_uuid()::text,now());
INSERT INTO apple_subscription_ledger VALUES ('12345','apple-terminal','12346','TIER_2',now()-interval '1 day',false,now(),'EXPIRED');
INSERT INTO play_subscription_ledger(token_fingerprint,account_id,token_envelope,product_id,subscription_state,expires_at,acknowledged,test_purchase,verified_at) VALUES
 (repeat('d',64),repeat('a',64),'fixture','ewb_tier2_monthly','SUBSCRIPTION_STATE_EXPIRED',now()-interval '1 day',true,true,now()),
 (repeat('e',64),repeat('b',64),'fixture','ewb_tier2_monthly','SUBSCRIPTION_STATE_ACTIVE',now()+interval '1 day',true,true,now());
SQL
psql_test -v username=enterprise-fixture < portal/operations/account-deletion-preflight.sql
refuse enterprise-fixture -v provider_approval=VERIFIED_TERMINAL_STRIPE_AND_PLAY
refuse stripe-terminal
refuse stripe-active -v provider_approval=VERIFIED_TERMINAL_STRIPE
refuse play-terminal
refuse play-active -v provider_approval=VERIFIED_TERMINAL_PLAY
refuse play-abandoned -v provider_approval=VERIFIED_TERMINAL_PLAY
refuse apple-fixture -v provider_approval=VERIFIED_TERMINAL_ALL
refuse apple-terminal
psql_test -c "update apple_subscription_ledger set provider_state='BILLING_RETRY' where username='apple-terminal'"
refuse apple-terminal -v provider_approval=VERIFIED_TERMINAL_APPLE
psql_test -c "update apple_subscription_ledger set provider_state='EXPIRED' where username='apple-terminal'"
psql_test -c "update play_subscription_ledger set verified_at=now()-interval '2 hours' where account_id=repeat('a',64)"
refuse play-terminal -v provider_approval=VERIFIED_TERMINAL_PLAY
psql_test -c "update play_subscription_ledger set verified_at=now() where account_id=repeat('a',64)"
erase free-fixture
erase stripe-terminal -v provider_approval=VERIFIED_TERMINAL_STRIPE
erase play-terminal -v provider_approval=VERIFIED_TERMINAL_PLAY
erase apple-terminal -v provider_approval=VERIFIED_TERMINAL_APPLE
expect "select count(*) from client_account where username in ('free-fixture','stripe-terminal','play-terminal','apple-terminal')" 0
expect "select count(*) from account_sync_record where username='free-fixture'" 0
expect "select count(*) from account_sync_record where username='other-fixture'" 1
expect "select count(*) from enterprise_member where member_username='enterprise-fixture'" 1
expect "select count(*) from billing_account_binding where username='play-terminal'" 0
expect "select count(*) from play_subscription_ledger where account_id=repeat('a',64)" 0
expect "select count(*) from apple_subscription_ledger where username='apple-terminal'" 0
expect "select count(*) from erased_account_receipt" 4
if psql_test -c "insert into client_account(username,display_name,password_hash,enabled) values('FREE-FIXTURE','fixture','fixture',true)" >/dev/null 2>&1; then
 echo "Retired username was reused";exit 1
fi
echo "Disposable PostgreSQL deletion guards, terminal provider approvals, isolation and receipts passed."
