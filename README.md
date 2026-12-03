# LED 월 물품준비서

LED 월 크기와 캐비닛 규격으로 패널·박스·화면 해상도·패널 간 이더콘 및 파워콘 점퍼 수량을 계산합니다. HDMI 등의 부자재는 Supabase 자재 목록에서 선택해 준비서에 추가할 수 있습니다. 준비서는 A4 인쇄용으로 구성되어 있습니다.

## 로컬 실행

`index.html`을 브라우저에서 열거나 정적 웹 서버로 제공하세요. 빌드 도구나 패키지 설치는 필요하지 않습니다.

## Supabase 설정

1. Supabase에서 프로젝트를 만듭니다.
2. Supabase SQL Editor에서 [`supabase/schema.sql`](./supabase/schema.sql)을 실행합니다. 자재 테이블과 Row Level Security 정책을 생성하고 HDMI, 랜선, 전원, 설치 자재 예시를 추가합니다.
3. Supabase Authentication에서 사용할 이메일/비밀번호 사용자를 생성합니다. 웹 앱에서는 공개 회원가입을 제공하지 않습니다.
4. 프로젝트 설정의 API 페이지에서 Project URL과 공개 anon/publishable key를 확인합니다.
5. [`supabase-config.js`](./supabase-config.js)의 `supabaseUrl`과 `supabaseAnonKey`에 값을 입력합니다.
6. 변경 사항을 `main`에 푸시하면 GitHub Actions가 GitHub Pages 사이트에 설정 파일을 포함해 배포합니다.

`anon`/`publishable` 키만 사용하세요. `service_role` 키는 RLS를 우회하므로 브라우저 코드나 저장소에 넣지 마세요. 데이터베이스 자재 읽기·추가는 인증된 사용자만 가능하며, RLS가 익명 접근을 차단합니다.

## 산정 기준

- 500 × 1000mm 캐비닛: 128 × 256px, 박스당 10장
- 500 × 500mm 캐비닛: 128 × 128px, 박스당 10장
- 벽의 가로와 세로에 필요한 캐비닛 수를 각각 올림 계산합니다.
- 이더콘(단선)과 파워콘(단선) 점퍼는 각각 `행 × (열 - 1)`개로 계산합니다. 컨트롤러·전원 인입선은 점퍼 수량에 포함하지 않습니다.
- HDMI 등 DB 자재는 준비서에 수량을 입력해 추가합니다. 준비서의 선택 자재와 수량은 현재 브라우저에서 준비서를 만드는 동안 유지되며, 자재 카탈로그만 DB에 저장됩니다.

인쇄 대화상자에서 A4, 세로 방향, 배율 100%를 권장합니다.
