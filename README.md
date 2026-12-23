# Egypt Trip Wallet

정적 웹 예산 장부입니다. Supabase 이메일 링크 로그인 뒤 예산과 지출을 PostgreSQL에 저장합니다. `supabase/schema.sql`과 `supabase/plans.sql`(여행 일정)을 차례로 실행하면 사용자별 Row Level Security 정책까지 설정됩니다. 일정은 오프라인에서 볼 수만 있고, 등록·수정은 인터넷에 연결돼 있어야 합니다. 테스트: `node --test` 브라우저 저장소는 오프라인 기록과 동기화 대기분을 보관합니다.

`config.js`에는 브라우저용 Supabase publishable key만 둡니다. 서비스 역할 키나 DB 비밀번호는 사이트 코드에 넣지 않습니다. Supabase Free 프로젝트는 1주일 비활성 상태면 일시 중지될 수 있습니다.

GitHub Pages 주소: https://jjiggu.github.io/egypt-budget/

로컬 확인: `python3 -m http.server 8000` 실행 후 `http://localhost:8000`을 엽니다.
