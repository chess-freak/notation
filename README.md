# notation

notation은 소스 코드를 분석해 클래스 구조와 관계를 시각화하는 웹 애플리케이션입니다.

체스 기보처럼 코드 구조를 읽고 기록한다는 방향으로 이름을 정했으며, 분석 결과를 패널 단위로 나누어 소스 코드, 클래스 상세, 다이어그램, 다이어그램 편집 화면을 자유롭게 배치해 볼 수 있습니다.

<p align="center">
  <img src="docs/images/screenshot-wide.png" width="76%" alt="와이드 화면: 사이드바, 클래스 다이어그램, 히스토리, 클래스 상세 패널">
  <img src="docs/images/screenshot-mobile.png" width="21.9%" alt="모바일 화면: 탭으로 묶은 패널과 아래쪽 막대">
</p>

## 주요 기능

- 코드에서 클래스, 인터페이스, 멤버, 상속, 구현, 연관 관계 추출
- 코드 직접 입력, ZIP 업로드, 로컬 Git 폴더, 원격 Git 저장소 분석
- 클래스 목록, 다이어그램, 상세, 소스, 다이어그램 편집을 패널로 배치
- 분석 시작, 내보내기, 저장소 조작은 왼쪽 사이드바에 모음 (좁은 화면에서는 아래쪽 막대를 누르거나 끌어올려 열기. 업로드·다운로드·테마 버튼은 막대에 표시)
- 사이드바는 **검색**(펼친 채 시작)과 **Git 비교**(닫힌 채 시작) 묶음으로 구성

### Git 저장소

저장소를 한 번 열면 최신 커밋의 구조와 히스토리 패널이 한 화면에 나옵니다.

- 사이드바의 세로 커밋 타임라인에서 커밋을 누르면 그 시점의 구조를 보고, "비교"(또는 **Shift+클릭**)로
  두 번째 커밋을 고르면 구조 차이를 봅니다. 고른 커밋을 다시 누르면 해제됩니다.
  브랜치를 두 개까지 골라 함께 늘어놓을 수 있습니다.
  고른 커밋은 스크롤해도 목록의 위나 아래에 붙어 있고, 그 사이에 가려진 커밋이 있으면 `⋯` 로 표시합니다.
  추가(`+`), 삭제(`−`), 변경(`~`)으로 표시하며 메서드 본문만 바뀐 것은 제외합니다.
  비교는 전체 클래스를 그리는 것이 기본이며, "전체 보기"를 끄면 바뀐 클래스와 직접 연결된 클래스만 그립니다.
  프로젝트 밖의 타입(예측 클래스)은 점선 상자로 함께 그려, 새로 쓰거나 더는 쓰지 않는 것을 표시합니다.
  예측이던 타입이 구현되면 `[예측→구현]`, 구현을 지웠는데 상속·구현으로 계속 쓰면 `[구현→예측]` 으로 표시합니다.
  옮긴 클래스는 주황색 `←` 상자 하나로 그립니다. 옮기면서 고쳤어도 옛 멤버가 절반 이상 남아 있으면
  `[수정]` 으로 묶고, 바뀐 내용은 상세 화면에 보여 줍니다.
- 히스토리 패널은 커밋별 추가·삭제 줄 수를 보여 주며(파일을 옮기며 그대로 남은 줄은 주황색 '이동'), 작성자(사이드바의 Git 비교)로 거를 수 있습니다.
- 히스토리는 커밋 하나를 고르면 처음부터 거기까지, 둘을 고르면 그 사이(갈라진 브랜치면 갈라진 커밋부터 양쪽)를 보여 줍니다.
  두 브랜치의 커밋이 섞이면 막대 아래의 두 줄기로 어느 브랜치인지 구분합니다.
- 원격 저장소는 고른 커밋과 필터가 주소에 담겨 그대로 공유할 수 있습니다.

## GitHub Action

PR 에서 바뀐 클래스 구조를 댓글로 요약하고, 전체 내용은 Job Summary 에 보여 줍니다.
추가, 삭제, 변경, 파일만 옮긴 클래스를 구분하며 메서드 본문만 바뀐 것은 변경으로 보지 않습니다.
옮기면서 고친 클래스는 옛 경로와 새 경로를 함께 적어 변경에 넣습니다.

### 사용법

아직 빌드 결과물을 저장소에 담지 않아 `uses: chess-freak/notation@v1` 형태로는 쓸 수 없습니다.
지금은 워크플로에서 이 저장소를 받아 빌드한 뒤 실행합니다. `.github/workflows/notation.yml`:

```yaml
name: notation

on: pull_request

permissions:
  contents: read
  pull-requests: write   # PR 댓글에 필요합니다.

concurrency:
  group: notation-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  structure:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0          # 갈라진 지점을 찾으려면 전체 기록이 필요합니다.
          persist-credentials: false

      - uses: actions/checkout@v4
        with:
          repository: chess-freak/notation
          path: .notation
          persist-credentials: false

      - uses: actions/setup-node@v4
        with:
          node-version: 24

      - run: npm ci && npm run build:action
        working-directory: .notation

      - uses: ./.notation
        with:
          exclude: |
            test/fixtures/**
```

### 입력

| 입력 | 기본값 | 설명 |
| --- | --- | --- |
| `paths` | 전체 | 분석할 경로의 glob. 줄바꿈이나 쉼표로 여러 개를 적습니다. |
| `exclude` | 없음 | 제외할 경로의 glob. |
| `max-classes` | `30` | 그릴 클래스가 이보다 많으면 다이어그램을 생략합니다. |
| `comment` | `true` | PR 댓글 작성 여부. |
| `viewer-url` | notation 웹 | 댓글의 "자세히 보기"가 여는 주소. 비우면 Job Summary 로 연결합니다. |
| `github-token` | `github.token` | PR 댓글에 쓰는 토큰. |

- 빌드 결과물, 외부 라이브러리 폴더, `.` 으로 시작하는 폴더는 항상 제외합니다. 512KB 를 넘는 파일은 분석하지 않고 알립니다.
- glob 은 저장소 루트부터의 경로와 맞춰 봅니다. 하위 폴더까지 포함하려면 `**` 를 씁니다. 쉼표로 값을 나누므로 `{a,b}` 는 쓸 수 없습니다.
- "자세히 보기"는 github.com 의 공개 저장소에서만 웹으로 연결합니다. `paths` 와 `exclude` 는 링크에 담겨 웹에도 적용됩니다.
- fork 에서 온 PR 은 토큰에 쓰기 권한이 없어 댓글 없이 Job Summary 에만 남깁니다.
- 분석에 실패해도 PR 병합을 막지 않도록 경고만 남깁니다.

## 분석 결과 화면

분석 결과는 패널 레이아웃 위에서 동작합니다. 기본 화면은 다음 패널로 구성됩니다.

- `소스`: 선택한 클래스의 원본 코드를 확인합니다. 패널을 누른 뒤 Ctrl/⌘+F 로 코드에서 찾습니다. 지원 언어의 구문을 색으로 구분하고, 긴 줄은 기본으로 줄을 바꾸며, 줄 바꿈과 글자 크기를 바꿀 수 있습니다.
- `상세`: 클래스의 필드, 메서드, 상속, 구현, 연관 관계를 확인하고 일부 정보를 편집합니다.
- `다이어그램`: React Flow 로 클래스 다이어그램을 그리고 ELK 로 자동 배치합니다.

패널의 `+` 버튼을 사용하면 패널을 추가할 수 있습니다.

추가 가능한 패널은 다음과 같습니다.

- `소스`
- `상세`
- `다이어그램`
- `다이어그램 편집`

## 입력 방식

`새 프로젝트 분석하기` 버튼을 누르면 분석 모달이 열립니다.

지원하는 입력 방식은 다음과 같습니다.

- `코드 직접 입력`: 코드 조각을 붙여넣고 언어를 선택해 분석합니다.
- `Git 저장소 (.git)`: 원격 Git URL 또는 로컬 Git 폴더를 분석합니다.
- `프로젝트 업로드 (Zip)`: ZIP으로 압축한 프로젝트를 업로드해 분석합니다.

## 지원 언어

현재 설정 기준으로 다음 언어를 분석할 수 있습니다.

- JavaScript
- JSX
- TypeScript
- TSX
- Java
- Python
- C++
- C#

## 관계 추출 기준

관계 추출은 언어별 AST를 기반으로 수행합니다. 현재는 다음 정보를 주요 신호로 사용합니다.

- 클래스가 보유한 멤버 변수
- 함수 또는 메서드 매개변수
- 상속과 인터페이스 구현
- JavaScript에서 `new`가 포함된 멤버 대입
- Java, Spring Boot 코드의 필드 주입 및 생성자 주입 패턴

## 내보내기

사이드바의 내보내기 버튼이나 다이어그램 패널의 내보내기 버튼을 통해 결과를 저장할 수 있습니다.

지원 형식은 다음과 같습니다.

- `.mmd`
- `.puml`
- `.dot`
- `.png`

## 기술 스택

- Vite
- React
- `web-tree-sitter`
- React Flow (`@xyflow/react`), ELK (`elkjs`)
- Mermaid (편집 패널 미리보기, `.mmd` 내보내기)
- `react-resizable-panels`
- `isomorphic-git`
- JSZip

## 내부 구조

주요 흐름은 다음과 같습니다.

1. `App`이 전체 화면 상태, 테마, 모달, 패널 구성을 조립합니다.
2. `useAnalyzerBootstrap`이 Tree-sitter 분석기를 초기화하고 언어 파서를 준비합니다.
3. `useProjectAnalysis`가 직접 입력과 ZIP 분석을, `useRepository`가 Git 저장소의 커밋별 분석을 실행합니다.
4. `AnalysisPanelWorkspace`가 패널 레이아웃과 분석 결과 패널을 구성합니다.
5. `details`, `source`, `diagram` feature 폴더가 각 패널의 화면을 담당합니다.
6. `Exporter`가 Mermaid, PlantUML, DOT 내보내기 문자열을 생성합니다.

분석과 내보내기는 [packages/core](packages/core/)에 있습니다. 브라우저나 Vite 에 의존하지 않아 Node 에서도 실행할 수 있고, WASM 파일의 위치는 `CodeAnalyzer`를 만드는 쪽에서 넘깁니다.

## 실행 방법

의존성을 설치합니다.

```bash
npm install
```

개발 서버를 실행합니다.

```bash
npm run dev
```

프로덕션 빌드를 생성합니다.

```bash
npm run build
```

## 관련 문서

- [디자인 시스템 원칙](docs/DESIGN_SYSTEM.md)
- [프로젝트 분석 및 개선 제안](docs/PROJECT_REVIEW.md)

## 라이선스

[MIT](LICENSE)
