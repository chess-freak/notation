# 내부 구조

## 주요 흐름

1. `App`이 전체 화면 상태, 테마, 모달, 패널 구성을 조립합니다.
2. `useAnalyzerBootstrap`이 Tree-sitter 분석기를 초기화하고 언어 파서를 준비합니다.
3. `useProjectAnalysis`가 직접 입력과 ZIP 분석을, `useRepository`가 Git 저장소의 커밋별 분석을 실행합니다.
4. `AnalysisPanelWorkspace`가 패널 레이아웃과 분석 결과 패널을 구성합니다.
5. `details`, `source`, `diagram` feature 폴더가 각 패널의 화면을 담당합니다.
6. `Exporter`가 Mermaid, PlantUML, DOT 내보내기 문자열을 생성합니다.

분석과 내보내기는 [packages/core](../packages/core/)에 있습니다. 브라우저나 Vite 에 의존하지 않아 Node 에서도 실행할 수 있고, WASM 파일의 위치는 `CodeAnalyzer`를 만드는 쪽에서 넘깁니다.

## 관계 추출 기준

관계 추출은 언어별 AST를 기반으로 수행합니다. 현재는 다음 정보를 주요 신호로 사용합니다.

- 클래스가 보유한 멤버 변수
- 함수 또는 메서드 매개변수
- 상속과 인터페이스 구현
- JavaScript에서 `new`가 포함된 멤버 대입
- Java, Spring Boot 코드의 필드 주입 및 생성자 주입 패턴

## 기술 스택

- Vite
- React
- `web-tree-sitter`
- React Flow (`@xyflow/react`), ELK (`elkjs`)
- Mermaid (편집 패널 미리보기, `.mmd` 내보내기)
- `react-resizable-panels`
- `isomorphic-git`
- JSZip
