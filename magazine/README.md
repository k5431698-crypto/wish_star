# 일곱시반

퇴근 후 3시간을 잘 쓰는 사람들을 위한 인스타그램 매거진입니다. 저녁 7시에 나와도 갈 수 있는 곳만 골라서 가격, 시간, 위치, 예약 방법을 카드로 만듭니다. 표지는 실제 사진 한 장과 짧은 제목 하나입니다.

평일 아침마다 Claude가 글 한 편을 만들고, 사람이 사실을 확인한 뒤에 올립니다.

## 어떻게 돌아가나요

1. 글의 사실은 `issues/<글 이름>/issue.json` 한 곳에만 적습니다. 저장소에는 첫 주 글만 본보기로 두고, 새 글의 원본은 비공개 편집실에 보관합니다.
2. 도구가 규칙을 검사하고 카드 그림(1080×1350)과 스토리(1080×1920), 캡션을 만듭니다.
3. 편집실 페이지에서 사람이 공식 페이지와 맞춰 보고 확인을 누릅니다.
4. 확인한 글만 올리고, 링크 모음 페이지에 예약 주소와 프롬프트를 넣습니다.

## 명령

`magazine` 폴더에서 실행합니다. Node 22와 Playwright가 필요합니다.

```
node bin/mag.js                     명령 보기
node bin/mag.js next                다음에 채울 날짜와 분야
node bin/mag.js check               모든 글의 규칙 검사
node bin/mag.js photo list          사진첩 보기
node bin/mag.js sheet 001-wednesday-museums
node --test                         테스트
```

## 폴더

| 위치 | 내용 |
|---|---|
| `EDITOR.md` | 글을 만드는 규칙과 하루 순서 |
| `TOPICS.md` | 다음에 쓸 주제 |
| `issues/` | 첫 주 글 |
| `lib/` | 시간 계산, 편성표, 규칙 검사, 사진, 카드, 캡션, 링크 모음 |
| `brand/` | 프로필 사진과 하이라이트 표지 |
| `out/`, `photos/` | 만들어진 그림과 받은 사진. 저장소에는 올리지 않습니다 |

## 사진과 글꼴

사진은 비공개 편집실에 보관하고 저장소에는 넣지 않습니다. 그래서 저장소의 본보기 글은 사진 없이 그려집니다. 쓸 수 있는 라이선스인지는 도구가 읽어서 가리고, 찍은 사람과 조건은 카드와 캡션과 링크 모음에 적습니다.

글꼴은 원티드 산스와 Noto Serif KR이고, 둘 다 SIL Open Font License 1.1입니다.

## 참고한 자료

디자인과 글쓰기 규칙은 아래 공개 자료를 읽고 이 매거진에 맞게 새로 정리했습니다.

- [anthropics/skills](https://github.com/anthropics/skills)의 디자인 안내
- [blacktwist/social-media-skills](https://github.com/blacktwist/social-media-skills)의 카드뉴스, 첫 문장, 캡션 안내
- [Creative Bloq, 눈에 띄는 잡지 표지 만들기](https://www.creativebloq.com/advice/how-to-design-a-striking-magazine-cover)
