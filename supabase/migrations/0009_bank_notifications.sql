-- 은행 입출금 알림: 결제수단 '계좌'(bank)와 어느 은행인지, 그리고 은행 앱 알림 받기 허용

alter table transactions drop constraint if exists transactions_payment_method_check;
alter table transactions add constraint transactions_payment_method_check
  check (payment_method in ('cash', 'card', 'bank'));

alter table transactions
  add column bank text check (bank in ('kb', 'shinhan', 'woori', 'hana', 'nh', 'ibk', 'kakaobank', 'toss'));

create or replace function ingest_notification_with_key(p_key text, p_package text, p_title text, p_body text, p_posted_at timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  d devices;
begin
  select * into d from devices
    where key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex') and revoked_at is null;
  if d.id is null then raise exception 'invalid_device_key'; end if;
  if p_package not in (
    -- allowed-packages:start (parse.ts 의 CARD_APP_PACKAGES + bank.ts 의 BANK_APP_PACKAGES + 카카오톡과 같아야 함)
    'com.kbstar.kbbank', 'com.shinhan.sbanking', 'com.wooribank.smart.npib', 'com.kebhana.hanapush',
    'nh.smart.banking', 'com.nonghyup.nhallonebank', 'com.ibk.android.ionebank', 'com.ibk.neobanking',
    'com.kakaobank.channel', 'viva.republica.toss',
    'kr.co.samsungcard.mpocket',
    'com.lcacApp', 'com.lotte.lottesmartpay',
    'com.kbcard.cxh.appcard', 'com.kbcard.kbkookmincard',
    'nh.smart.card', 'nh.smart.nhallonepay', 'com.nh.cashcardapp',
    'com.shcard.smartpay', 'com.shinhancard.smartshinhan',
    'com.hyundaicard.appcard',
    'com.wooricard.smartapp', 'com.wooricard.wpay',
    'com.hanaskcard.paycla', 'com.hanaskcard.rocomo.potal',
    'com.bccard.bcpaybooc', 'kvp.jjy.MispAndroid320',
    'com.kakao.talk'
    -- allowed-packages:end
  ) then raise exception 'package_not_allowed'; end if;
  update devices set last_seen_at = now() where id = d.id;
  return ingest_raw(d.household_id, d.user_id, p_package, p_title, p_body, p_posted_at);
end $$;
