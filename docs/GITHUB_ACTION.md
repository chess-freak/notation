# GitHub Action

PR 에서 바뀐 클래스 구조를 댓글로 요약하고, 전체 내용은 Job Summary 에 보여 줍니다.
추가, 삭제, 변경, 파일만 옮긴 클래스를 구분하며 메서드 본문만 바뀐 것은 변경으로 보지 않습니다.
옮기면서 고친 클래스는 옛 경로와 새 경로를 함께 적어 변경에 넣습니다.

## 사용법

사용할 저장소에 `.github/workflows/notation.yml` 을 만듭니다.

```yaml
name: notation

on: pull_request

permissions:
  contents: read
  pull-requests: write   # PR 댓글에 필요합니다.

jobs:
  structure:
    uses: chess-freak/notation/.github/workflows/structure.yml@main
    with:
      exclude: |
        test/fixtures/**
```

- 워크플로가 부른 `@` 뒤의 버전과 같은 notation 을 받아 빌드한 뒤 실행합니다. 버전을 고정하려면 `main` 대신 커밋 SHA 를 적습니다.
- 빌드 결과물을 저장소에 담지 않았으므로 단계에서 `uses: chess-freak/notation@v1` 로 부르는 방식은 쓸 수 없습니다.
- GitHub Enterprise Server 에서는 동작하지 않습니다.

## 입력

| 입력 | 기본값 | 설명 |
| --- | --- | --- |
| `paths` | 전체 | 분석할 경로의 glob. 줄바꿈이나 쉼표로 여러 개를 적습니다. |
| `exclude` | 없음 | 제외할 경로의 glob. |
| `max-classes` | `30` | 그릴 클래스가 이보다 많으면 다이어그램을 생략합니다. |
| `comment` | `true` | PR 댓글 작성 여부. |
| `viewer-url` | notation 웹 | 댓글의 "자세히 보기"가 여는 주소. 비우면 Job Summary 로 연결합니다. |
| `github-token` | `github.token` | PR 댓글에 쓰는 토큰. 워크플로로 부를 때는 지정할 수 없습니다. |

- 빌드 결과물, 외부 라이브러리 폴더, `.` 으로 시작하는 폴더는 항상 제외합니다. 512KB 를 넘는 파일은 분석하지 않고 알립니다.
- glob 은 저장소 루트부터의 경로와 맞춰 봅니다. 하위 폴더까지 포함하려면 `**` 를 씁니다. 쉼표로 값을 나누므로 `{a,b}` 는 쓸 수 없습니다.
- "자세히 보기"는 github.com 의 공개 저장소에서만 웹으로 연결합니다. `paths` 와 `exclude` 는 링크에 담겨 웹에도 적용됩니다.
- fork 에서 온 PR 은 토큰에 쓰기 권한이 없어 댓글 없이 Job Summary 에만 남깁니다.
- 분석에 실패해도 PR 병합을 막지 않도록 경고만 남깁니다.
