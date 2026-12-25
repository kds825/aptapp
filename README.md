# 아파트퀘스트 · 서울 탐험 지도

서울 아파트 7,138건의 위치와 단지별 공부 퀘스트를 한 파일로 배포하는 GitHub Pages 버전입니다. 서울시 공동주택 자료와 과거 실거래 기록을 대조했으며 명칭 변경, 누락, 중복, 위치 오차가 있을 수 있습니다. 인근 역까지의 거리는 지도 핀 사이의 직선거리입니다.

## 공개 주소와 자동 배포

- [아파트퀘스트](https://kds825.github.io/aptapp/)는 첫 배포가 끝나면 열립니다.
- [배포 내역](https://github.com/kds825/aptapp/actions/workflows/pages.yml)에서 성공 여부와 실패한 단계를 확인할 수 있습니다.
- 최초 1회 [Settings → Pages](https://github.com/kds825/aptapp/settings/pages)에서 **Build and deployment → Source → GitHub Actions**를 선택하세요. 첫 실행이 설정 전에 끝났다면 배포 내역에서 **Run workflow**를 누르고 `main`을 선택하세요.
- `main`에 커밋을 올리면 GitHub Actions가 의존성을 설치하고 사이트를 빌드한 뒤 테스트를 실행합니다. 모두 통과하고 최신 커밋일 때만 공개합니다. Pull request에서는 빌드와 테스트만 진행합니다.
- GitHub에 쓰기 권한이 연결된 대화에서는 변경을 요청할 때 이 저장소를 지정하면 됩니다. 대화 내용이 자동으로 공개되지는 않습니다. 코드 변경이 `main`에 올라간 시점에 배포가 시작됩니다.
- 수정할 때는 소스 파일을 변경합니다. 배포용 HTML은 매번 새로 생성하므로 직접 올릴 필요가 없습니다.

## 기록 옮기기

1. 기존 앱에서 물음표 버튼을 누른 뒤 **내 기록 저장**으로 JSON 백업을 받습니다.
2. 배포된 새 사이트에서 물음표 버튼을 누르고 **기록 불러오기**로 파일을 선택합니다.
3. 변경될 개수를 확인하고 승인합니다. 파일의 기록 시각이 더 최근이면 같은 단지의 현재 내용이 바뀝니다. 필요하면 먼저 이전 내용을 내보내세요.

개인 백업을 저장소에 올리지 마세요. 자동 동기화는 없으며 브라우저 저장 공간을 지우거나 시크릿 창을 닫으면 기록이 사라질 수 있습니다. 같은 GitHub 사용자명 아래의 여러 Pages 사이트는 브라우저 저장소를 공유할 수 있으므로 민감한 정보 입력을 피하세요.

## 소스 수정과 재빌드

Node.js 24가 설치된 PC에서 저장소 폴더를 열고 실행하세요.

```sh
npm ci
npm run build
npm test
```

빌드가 끝나면 `dist/index.html`이 생깁니다. 파일을 브라우저에서 확인한 뒤 변경한 소스만 커밋하세요. `dist/`와 `node_modules/`는 Git에서 제외됩니다.

- `app/Explorer.jsx`에서 퀘스트, 목록, 배지, 단지 상세 화면을 수정합니다.
- `app/Atlas.jsx`와 `app/geo.js`에서 지도와 마커를 그립니다.
- `app/records.js`와 `app/import-log.js`에서 기기 저장과 백업 병합을 처리합니다.
- `public/`에 지도, 아파트 목록, 캐릭터와 서체가 있습니다.
- `build.mjs`가 React와 데이터를 한 HTML 파일에 포함합니다. 서버와 API 키를 사용하지 않습니다.

지도 데이터 출처와 배포 조건은 앱 도움말, `public/sources.txt`, `public/boundaries-license.txt`, `public/font-license.txt`를 확인하세요. 지도는 © OpenStreetMap contributors, ODbL 1.0입니다.

[GitHub Pages 만들기](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) · [GitHub Actions로 배포하기](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
