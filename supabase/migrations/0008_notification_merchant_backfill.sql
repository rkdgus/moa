-- 0008: 카드 알림으로 들어온 내역 중 가맹점이 비어 있는 것을 채운다 (한 번 실행, 다시 실행해도 안전)
-- 1) 알림 제목이 카드사·안내 문구가 아니면 제목이 가맹점 (예: 롯데카드 LOCA 앱 "땅스부대찌개 외도점")
-- 2) 아니면 본문 첫 줄이 금액·승인·카드 문구가 아닐 때 그 줄 (예: "주식회사 트레일월드 ...\n100,000원 승인")
with src as (
  select r.transaction_id as id,
    case
      when btrim(r.title) <> '' and r.title !~* '(카드|card|승인|취소|결제|알림|pay|페이|안내|광고)' then btrim(r.title)
      when split_part(r.body, E'\n', 1) !~* '(원|승인|취소|카드|card|발신)' then nullif(btrim(split_part(r.body, E'\n', 1)), '')
    end as merchant
  from raw_notifications r
  where r.transaction_id is not null and r.package_name <> 'com.kakao.talk'
)
update transactions t
set merchant = s.merchant
from src s
where t.id = s.id and s.merchant is not null and coalesce(t.merchant, '') = '';
