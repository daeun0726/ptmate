# PT메이트

PT 트레이너와 회원이 함께 쓰는 웹앱입니다. 카톡에 흩어져 있던 일정 조율, 피드백, 식단 공유를 한곳으로 모았습니다.

## 기능
- **연결**: 트레이너가 회원을 추가하면 6자리 초대 코드가 생기고, 회원이 코드를 입력해 연결합니다.
- **일정 조율**: 한쪽이 시간을 제안하면 상대가 수락하거나 거절합니다. 확정된 일정이 지나면 남은 PT 횟수에서 자동으로 차감됩니다.
- **대화**: 1:1 실시간 채팅. 일정 제안, 확정, 취소가 대화방에 시스템 메시지로 남습니다.
- **식단**: 회원이 끼니별로 사진과 메모를 올리면 트레이너가 "잘했어요/보완 필요" 평가와 코멘트를 남깁니다.

## 스택
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · TanStack Query · Supabase (Auth, Postgres + RLS, Realtime, Storage) · Vercel

## 로컬 실행
```bash
npm install
cp .env.example .env.local   # Supabase URL / anon key 입력
npm run dev
```

## Supabase 설정
1. `supabase/schema.sql`을 SQL Editor에서 실행합니다. 테이블, RLS 정책, 실시간, 사진 버킷이 만들어집니다.
2. Authentication → Email 템플릿(Magic Link)에 `{{ .Token }}`을 넣어 6자리 코드 로그인을 사용합니다.

## 데이터 접근 규칙
모든 테이블에 RLS가 걸려 있어, 같은 PT 등록(memberships)에 묶인 트레이너와 회원만 서로의 일정, 대화, 식단, 사진을 볼 수 있습니다.
