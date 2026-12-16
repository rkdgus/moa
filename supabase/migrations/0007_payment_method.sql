-- 결제수단: 현금 / 카드 (카드는 card_id·card_issuer로 어느 카드인지)
alter table transactions
  add column payment_method text check (payment_method in ('cash', 'card'));

-- 카드 알림으로 생긴 기존 내역은 카드 결제
update transactions set payment_method = 'card' where source = 'notification';
