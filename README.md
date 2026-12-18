# Map3D Studio

실제 지형과 건물을 3D로 만들어 보여 주는 브라우저 지도 앱에, **오른쪽 패널의 대화형 에셋 기능**을 더한 프로그램입니다.
`https://3dmap.kr/` 을 분석(REA)해 구조와 데이터 흐름을 참고했고, 코드는 새로 작성했습니다(아래 「분석 요약」 참고).

## 실행

```bash
npm start          # = node server.mjs → http://localhost:5173/
npm test           # 내장 대화 해석기 점검 (26개 문장)
```

빌드 과정은 없습니다. three.js 등은 CDN(importmap)에서 받습니다. 주소 끝의 `#위도,경도,크기(m)`로 위치를 정합니다.
예: `http://localhost:5173/#37.56654,126.97796,700`

## 기능

**왼쪽 패널 (지도)**
- 장소·주소·좌표 검색(Nominatim), 내 위치
- 영역 크기 200–3000 m, 지형 수직 과장 ×1–5
- 지면: 위성지도(Esri) / 일반지도 라이트·다크(CARTO), 지도 글자 켜기·끄기, 3D 건물 켜기·끄기
- 날짜·시각에 따른 태양 위치와 그림자
- 3D 시점 / 위에서 보기, GLB 저장, 현재 위치 링크 복사

**오른쪽 패널 (에셋 어시스턴트)**
- 대화창: 말로 에셋을 놓고, 고치고, 지우고, 지도도 조작합니다.
  - "여기에 나무 8그루 심어줘" · "빨간 자동차 3대 추가" · "여기에 120m 타워 세워줘"
  - "'카페' 표지판 놓아줘" · "만남의 장소라고 라벨 붙여줘" · "소나무 다섯 그루 곳곳에 심어"
  - "선택한 거 파란색으로 바꿔" · "크게" · "90도 회전" · "마지막 삭제" · "나무 전부 지워" · "목록"
  - "강남역으로 가줘" · "범위 1.2km" · "오후 5시 반" · "다크 지도" · "그림자 꺼" · "지형 3배" · "GLB 저장"
- 에셋 라이브러리 18종(나무·소나무·자동차·버스·사람·벤치·가로등·주택·빌딩·타워·크레인·깃발·표지판·라벨·라바콘·풍선·분수·핀): 버튼을 누르면 선택한 위치에 놓습니다.
- 배치된 에셋 목록: 클릭해 선택하고 ✕로 삭제합니다. JSON으로 내보내거나 불러올 수 있습니다.
- 에셋은 경위도로 브라우저(localStorage)에 저장됩니다. 다른 곳으로 갔다가 돌아와도 그대로 있습니다.

**지도 조작**: 클릭으로 놓을 위치를 고르거나(지붕도 가능) 에셋을 선택합니다. 선택한 에셋은 화살표를 끌어 옮기고, `R` 키로 돌리고(`Shift+R`은 반대로), `Delete` 키로 지웁니다. 더블클릭하면 그곳을 화면 중심으로 삼습니다.

### 대화 해석 방식
- **내장 해석기(기본)**: 키 없이 브라우저 안에서 규칙으로 해석합니다 (`js/chat.js`의 `parseLocal`).
- **Claude (선택)**: `AI 설정`에 Anthropic API 키를 넣고 "Claude로 해석하기"를 켜면, 자유로운 문장과 질문까지 Claude가 이해해 같은 action 목록(JSON 스키마로 고정)을 돌려줍니다. 기본 모델은 `claude-opus-5-5`이고 Sonnet 5.5와 Haiku 5.5도 고를 수 있습니다. 서버 쪽 대체 모델(`fallbacks: "default"`)이 켜져 있어, 요청이 거절되면 다른 모델로 다시 시도합니다. 호출이 실패하면 내장 해석기로 넘어갑니다.
  - 키는 이 브라우저의 localStorage에만 저장되고 `api.anthropic.com`으로만 직접 보냅니다. 여러 사람이 쓰는 서비스로 배포한다면 키를 서버로 옮기세요. 원본 사이트도 `/api/ai` 서버를 거칩니다.

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html`, `css/style.css` | 3단 화면(왼쪽 설정 · 가운데 3D · 오른쪽 대화) |
| `js/main.js` | 장면·카메라·지역 생성, 클릭 선택, 대화 action 실행(`execute`), GLB 저장 |
| `js/geo.js` | 경위도 ↔ Web Mercator ↔ 지역 미터 좌표 |
| `js/terrain.js` | Terrarium DEM 높이, 지면 타일 모자이크 텍스처 |
| `js/buildings.js` | OpenFreeMap 벡터 타일(z14 `building` 레이어) → 3D 건물 하나의 메시로 합침 |
| `js/assets.js`, `js/types.js` | 에셋 종류, 절차적 3D 모델, 배치·저장 관리 |
| `js/chat.js` | 내장 해석기, Claude 연결, 대화 패널 UI |
| `js/sun.js` | 태양 고도·방위 계산 |
| `server.mjs` | 개발용 정적 서버 |

## 데이터 출처 (화면 아래에 표시)
- 건물: © OpenMapTiles © OpenStreetMap contributors (OpenFreeMap 타일)
- 지형: Mapzen Terrarium (AWS Open Data)
- 지면: Esri World Imagery / © CARTO © OpenStreetMap contributors
- 검색: Nominatim (OpenStreetMap). 사용 정책상 대량 자동 요청은 하지 마세요.

공개 서비스로 운영하려면 각 타일·검색 제공자의 이용 약관(요청량, 출처 표기, 상업적 이용 여부)을 확인하세요.

## 분석 요약 (3dmap.kr, 2026-12-18 기준 Demo Build v0.801)

공개된 HTML과 JS 번들(`main-C2X5uwJS.js` 등)을 정적으로 읽어 확인한 내용입니다.
- **구성**: Vite로 빌드한 TypeScript 앱입니다. 렌더링은 three.js(WebGLRenderer, OrbitControls, GLTFExporter)를 씁니다. 한국 접속에서는 V-World(지형·건물·WMTS)와 네이버 지도를 서버 프록시(`/api/vworld/*`, `/api/route` 등)로 씁니다.
- **해외 접속 경로**: 키가 필요 없는 공개 데이터를 씁니다. OpenFreeMap 벡터 타일 z14의 `building` 레이어(`render_height`)를 `@mapbox/vector-tile`과 `pbf`로 읽고, AWS Terrarium z14로 지형 높이를 얻습니다. 이 앱은 이 경로를 기본으로 삼았습니다.
- **AI 패널**(`#ai-panel`, src/aiassist.ts): `POST /api/ai {text, state}`로 보내면 `{actions:[{cmd,...}], unsupported, left}`가 돌아오고, 이것을 클라이언트에서 실행합니다. 명령 종류는 `go_to`, `radius`, `ground`, `shadows`, `sun_time`, `paint_buildings` 등입니다. 서울 영역에서만 켜지고 이용 횟수 제한이 있습니다. 이 앱은 "자연어 → action 목록 → 클라이언트 실행" 구조만 가져와 에셋 조작 명령으로 넓혔고, 서버 없이도 돌아가게 했습니다.
- 확인하지 않은 것: 서버 쪽 코드(`/api/*`의 동작과 AI 프롬프트)는 공개되지 않아 알 수 없습니다. 실행 중인 원본 페이지를 관찰하지도 않았습니다.
