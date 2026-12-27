# 이집트 여행

일정, 예약, 경비, 가 볼 곳, 준비물을 한곳에서 보는 휴대폰용 웹 앱입니다. 빌드 없이 HTML·CSS·ES 모듈로만 되어 있고 GitHub Pages 에 그대로 올라갑니다.

- 주소: https://jjiggu.github.io/egypt-budget/
- 로컬 확인: `python3 -m http.server 8000 --bind 127.0.0.1` 뒤 `http://127.0.0.1:8000`
- 화면 하나만 예시 자료로: `dev/dev.html?view=home&css=app,home&today=2030-01-05`
- 테스트: `node --test test/*.test.mjs`

## 구조

| 위치 | 하는 일 |
|---|---|
| `js/app.js` | 로그인 여부, 하단 탭, 주소(`#/plan?date=…`)에 맞는 화면 열기 |
| `js/store.js` | 저장소. 이 기기에 먼저 저장하고 뒤에서 Supabase 로 올립니다 |
| `js/logic/` | 판단과 계산(순수 함수, `test/` 에서 시험) |
| `js/model.js` | 자료 모양과 검증. `supabase/v2.sql` 의 check 와 같은 기준 |
| `js/views/` | 화면 |
| `vendor/` | Leaflet, supabase-js (버전을 고정해 앱에 넣어 둔 것) |

## 저장과 동기화

모든 등록·수정·삭제는 오프라인에서도 되고, 연결되거나 앱을 다시 열면 서버와 맞춥니다. 아직 올리지 않은 내 변경이 서버 내용보다 먼저이고, 같은 기록을 두 기기에서 고치면 나중에 올린 쪽이 남습니다. 예전 앱이 기기에 남긴 자료(`egypt-trip-wallet-v1…`)는 처음 열 때 새 형식(`egypt-trip-v2…`)으로 옮기고, 되돌릴 수 있게 옛 자료도 지우지 않습니다.

## Supabase 설정

1. SQL Editor 에서 `supabase/schema.sql` → `supabase/plans.sql` → `supabase/v2.sql` → `supabase/files.sql` → `supabase/pay-method.sql` → `supabase/extras.sql` → `supabase/check-groups.sql` 순서로 실행합니다. 이미 앞의 것을 실행한 곳은 남은 것만 실행합니다. `v2.sql`, `files.sql`, `pay-method.sql`, `extras.sql`, `check-groups.sql` 은 더하기만 하고 여러 번 실행해도 됩니다. **새 앱을 배포하기 전에** 실행하세요.
2. Authentication → URL Configuration 의 Redirect URLs 에 앱 주소를 넣습니다.
3. 메일 틀은 고치지 않아도 됩니다(SMTP 를 따로 연결해야 고칠 수 있음). 홈 화면에 추가한 아이폰 앱은 메일 링크를 누르면 Safari 로 열려 로그인되지 않으므로, 링크를 **복사해서** 로그인 화면에 붙여 넣습니다.
4. SMTP 를 연결했다면 Magic Link·Confirm signup 본문에 `{{ .Token }}` 을 넣어 숫자 코드로도 로그인할 수 있습니다(6~10자리).

기본 메일 발송은 시간당 보낼 수 있는 수가 적습니다. 여행 전에 휴대폰에서 로그인을 마쳐 두세요. Supabase Free 프로젝트는 한동안 쓰지 않으면 멈출 수 있으니 떠나기 전에 한 번 열어 확인합니다.

앱을 배포한 뒤에는 인터넷에 연결된 상태에서 **두 번** 열어 주세요. 처음 열 때 오프라인 기능이 자리 잡고, 두 번째에 화면 전체가 기기에 보관됩니다. 지도 기능(Leaflet)은 일정 화면을 한 번 열어야 보관됩니다. 지도 배경은 오프라인에서 보이지 않습니다.

`config.js` 에는 브라우저용 publishable key 만 둡니다. 서비스 역할 키나 DB 비밀번호는 넣지 않습니다.

## 예약 서류

일정마다 PDF·사진을 10개까지(하나에 10MB) 붙입니다. 파일은 Supabase Storage 의 비공개 버킷 `trip-files` 에 `<사용자 id>/<파일 id>` 로 올라가 본인만 읽을 수 있고, 로그인한 기기에도 받아 두어 오프라인에서 열립니다. 일정이나 파일을 지우면 10분 뒤 다음 동기화 때 서버에서도 지웁니다. 백업 JSON 에는 파일 이름만 들어가고 내용은 들어가지 않습니다. PDF 는 `vendor/pdfjs`(pdf.js 6.5.438 legacy, Apache-2.0)로 그립니다.

## 외부로 보내는 것

- 지도: 보는 범위의 지도 조각을 OpenStreetMap 에서 받습니다.
- 날씨: 도시 중심의 반올림한 좌표만 Open-Meteo 에 보냅니다. 숙소나 일정의 위치는 보내지 않습니다.
- 장소 찾기: 앱 목록에서 찾은 곳이 적으면 영문 장소 검색어를 Photon(komoot)에 보냅니다. 한글 검색어는 보내지 않습니다.
