# notation

notation은 소스 코드를 분석해 클래스 구조와 관계를 시각화하는 웹 애플리케이션입니다.

체스 기보처럼 코드 구조를 읽고 기록한다는 방향으로 이름을 정했으며, 분석 결과를 패널 단위로 나누어 소스 코드, 클래스 상세, 다이어그램, 다이어그램 편집 화면을 자유롭게 배치해 볼 수 있습니다.

<p align="center">
  <img src="docs/images/screenshot-wide.png" width="76%" alt="와이드 화면: 사이드바, 클래스 다이어그램, 히스토리, 클래스 상세 패널">
  <img src="docs/images/screenshot-mobile.png" width="21.9%" alt="모바일 화면: 탭으로 묶은 패널과 아래쪽 막대">
</p>

## 주요 기능

- 코드에서 클래스, 인터페이스, 멤버, 상속, 구현, 연관 관계를 추출해 다이어그램으로 표시
- 코드 직접 입력, ZIP 업로드, 로컬 Git 폴더, 원격 Git 저장소 분석
- Git 커밋 두 개를 골라 클래스 구조의 변화를 비교
- PR 에서 바뀐 클래스 구조를 댓글로 요약하는 [GitHub Action](docs/GITHUB_ACTION.md)
- Mermaid, PlantUML, DOT, PNG 로 내보내기

지원 언어: JavaScript, JSX, TypeScript, TSX, Java, Python, C++, C#

## 실행 방법

```bash
npm install
npm run dev     # 개발 서버
npm run build   # 프로덕션 빌드
```

## 문서

- [사용 방법](docs/USAGE.md)
- [GitHub Action](docs/GITHUB_ACTION.md)
- [내부 구조](docs/ARCHITECTURE.md)
- [디자인 시스템 원칙](docs/DESIGN_SYSTEM.md)

## 라이선스

[MIT](LICENSE)
