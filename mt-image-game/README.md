# 🎉 MT 이미지게임

32명이 카카오톡 링크 하나로 접속해 각자 폰으로 익명 투표하고, 1등과 1등에게 투표한 사람 이름을 동시에 확인하는 실시간 투표 사이트.
Next.js + TypeScript + Tailwind + Supabase(PostgreSQL / Realtime) + Vercel.

> ⚠️ **현재 상태: 코드 완성 + 로컬 테스트 통과 / 인터넷 배포는 아직 안 됨.**
> Supabase·Vercel 계정 로그인이 필요해서 아래 "배포 순서"를 사용자가 한 번 따라 해야 합니다. 배포 전에는 접속 주소가 없습니다.

## 배포 순서 (초보자용, 약 15분)

### 1단계. Supabase 데이터베이스 만들기
1. https://supabase.com 접속 → 로그인 → **New project**
   - Name: `mt-vote`, Region: **Northeast Asia (Seoul)**, Database Password: 직접 정해서 **메모해두기**
2. 프로젝트가 생성되면 왼쪽 메뉴 **SQL Editor** → **New query**
3. 이 저장소의 `mt-image-game/sql/schema.sql` 파일 내용을 **전부 복사해서 붙여넣고 Run** → "Success"가 나오면 끝
   (표 만들기 + 참가자 32명 등록 + 보안(RLS) + 실시간 설정이 한 번에 됩니다. 여러 번 실행해도 안전)
4. 연결 주소 복사: 상단 **Connect** 버튼 → **Transaction pooler** (포트 6543) 문자열 복사 → `[YOUR-PASSWORD]` 자리를 1번에서 정한 비밀번호로 교체
   - 이게 `DATABASE_URL` 입니다. (비밀번호에 `@ # /` 같은 특수문자가 있으면 오류가 나니, 처음부터 영문+숫자만으로 정하는 걸 추천)
5. (선택, 실시간 반응 가속) **Project Settings → API**에서 `Project URL`과 `anon public` 키 복사. 안 넣어도 2초 이내 자동 동기화로 동작합니다.

### 2단계. Vercel에 배포
1. https://vercel.com 로그인 (GitHub 계정으로 로그인 추천) → **Add New → Project** → `wish_star` 저장소 **Import**
2. **Root Directory** 를 `mt-image-game` 으로 변경 (Edit 버튼) ← 중요
3. **Environment Variables** 에 입력
   | 이름 | 값 |
   |---|---|
   | `DATABASE_URL` | 1단계 4번에서 만든 주소 |
   | `ADMIN_PASSWORD` | MC가 쓸 비밀번호 (길게, 남이 못 맞추게) |
   | `SESSION_SECRET` | 아무 영문/숫자 32자 이상 (예: 키보드 막 두드린 문자열) |
   | `NEXT_PUBLIC_SUPABASE_URL` | (선택) Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | (선택) anon public 키 |
4. **Deploy** → 완료되면 `https://○○○.vercel.app` 주소가 생깁니다.
5. 이 작업물은 브랜치 `claude/mt-image-game-voting-5k0hkx` 에 있습니다. Vercel **Settings → Git → Production Branch** 를 이 브랜치로 바꾸거나(또는 `main`에 합친 뒤 배포), 그래야 외부 사람도 열 수 있는 정식 주소(Production)가 됩니다. (미리보기(Preview) 주소는 Vercel 로그인이 필요할 수 있어 카톡 공유용으로 쓰면 안 됩니다.)
6. 배포 후 `https://○○○.vercel.app/admin` 에서 MC 로그인 → 정상이면 완료.

## 링크
- 단톡방 공유용(참가자): `https://○○○.vercel.app`
- MC 관리자: `https://○○○.vercel.app/admin` (MC만 알기. 단톡방에 올리지 말 것)

## MT 당일 MC 진행법
1. (행사 전) `/admin` 접속·로그인해 보기. **게임 전체 초기화**로 리허설 기록 지우기.
2. 단톡방에 참가자 링크 공유 → 각자 이름 터치 → [입장하기]. MC 화면의 "현재 접속"이 32가 되는지 확인.
3. MC가 질문을 **말로** 한다. → [▶ 투표 시작] (참가자 폰이 즉시 투표 화면으로)
4. 진행 중에는 "투표 N/32"와 **아직 투표 안 한 사람 이름**만 보임(누구에게 투표했는지는 MC도 모름). 재촉할 때 이름 부르기.
5. 32명이 다 하면 **자동 마감**. 안 한 사람이 있으면 [⏹ 투표 마감]으로 마감(그 인원 기준 집계).
6. [🏆 결과 공개하기] → 모두의 폰에서 3·2·1 → 1등 → 3초 뒤 1등에게 투표한 사람 이름이 1초 간격으로 공개.
7. 다음 질문 → [⏭ 다음 라운드 시작]. 반복.

문제 상황
- **"이미 입장했어요" / 폰을 바꿈 / 브라우저 데이터 삭제** → 관리자 화면 **참가자 접속 관리 → 그 사람 이름 → 확인**. 그러면 그 사람이 다시 이름을 눌러 입장할 수 있음(이미 한 투표는 유지).
- 입장 후 **카톡 인앱 브라우저 ↔ 사파리/크롬을 바꿔 열면** 다른 기기로 인식됩니다. 같은 방식으로 계속 쓰게 안내하고, 바뀌면 위처럼 접속 초기화.
- 화면 위에 "연결 확인 중"이 뜨면 인터넷이 잠깐 끊긴 것. 복구되면 자동으로 최신 상태로 돌아옴.
- 모든 기록 삭제: **위험 구역 → 게임 전체 초기화**(참가자 입장 상태는 유지).

## 설계 요약 (보안/정확성)
- 투표 저장·중복차단·마감 확인·전원투표 자동마감은 DB 함수(`mt_cast_vote` 등) 하나에서 `game` 행을 잠그고 처리 → 동시 투표에도 정확. `votes(round_id, voter_id)` UNIQUE.
- 브라우저는 투표 원본 테이블을 읽을 수 없음: RLS 켬 + anon 권한 제거. 공개 상태 `game`(단계·인원수)만 Realtime으로 전송, 투표자/후보 ID는 전송하지 않음.
- 서버 API는 DB를 서버 전용 키로만 접근. 결과는 공개 이후에만 반환하고, 공개 직후에도 화면에 나오기 1~2초 전까지만 단계적으로 내려줌(개발자도구로 미리 보기 방지).
- 기기 토큰: 서버가 만든 임의 32바이트(HttpOnly, HTTPS면 Secure 쿠키), DB에는 HMAC 해시만 저장.
- 관리자: 비밀번호는 서버 환경변수에만 있고, 로그인 시 서명된 HttpOnly·SameSite=Strict(HTTPS면 Secure) 쿠키 발급. 모든 관리 API는 서버에서 검증.
- 한 줄 한계: 관리자 로그인 시도 제한은 서버 인스턴스별 메모리 기반(간이)입니다. 비밀번호를 길게 쓰세요.

## 개발/테스트
```bash
cd mt-image-game && npm install
cp .env.example .env.local     # 값 채우기 (로컬 Postgres 도 가능)
psql "$DATABASE_URL" -f sql/schema.sql
npm run build && npx next start -p 3100
BASE=http://localhost:3100 npm run test:e2e              # 32명 동시 통합 테스트
NODE_PATH=$(npm root -g) node scripts/ui-test.cjs         # 모바일 화면 테스트(Playwright)
```
테스트 결과: `docs/test-e2e.md`, `docs/test-ui.md`, 화면 캡처 `docs/screens/`.
