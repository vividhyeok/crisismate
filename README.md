# CrisisMate

제주대학교 2026학년도 2학기 **기후위기와사회(021801)** 수업의 **탄소 배출 상쇄 모니터링 보고서** 과제에서, 개인의 일상 속 기후행동을 주변으로 확산할 방법을 고민하며 제작한 모바일 인터랙티브 웹페이지입니다.

## 고작 0.5도

두 개의 전면형 Canvas 아트워크와 그 의미를 해설하는 짧은 에디토리얼로 구성했습니다. 첫 작품은 IPCC AR6의 온난화 수준별 극한고온 발생 빈도를 빛나는 원과 동심선의 변화로 표현합니다. 두 번째 작품은 입자의 유입률과 누적량을 직접 바꾸며 순배출 감축과 순배출 0의 차이를 체험하도록 설계했습니다. 김종민의 [Form Follows Function / Surface Waves](https://blog.cmiscm.com/?p=3354)를 참고해 상호작용 자체가 개념을 전달하게 했습니다. 별도 설치, 로그인, 서버, 자체 사용자 추적 없이 이용할 수 있습니다.

### 상호작용

화면 자체를 좌우로 밀거나 터치해 온도와 입자의 유입 속도를 연속적으로 바꿉니다. 별도 슬라이더나 선택 버튼 없이 손끝의 움직임에 빛과 입자가 반응하도록 했습니다. 조작 거리 또는 약 6초의 화면 체류를 기준으로 제목과 짧은 메시지가 나타나며, 세로 스크롤로 언제든 해설로 넘어갈 수 있습니다. 키보드 방향키와 Home/End도 지원하고, 움직임 감소 설정에서는 숨겨진 문장을 즉시 표시합니다. 온난화 자료 지점 사이의 수치는 선형 보간한 시각적 근사입니다.

### 설계 가설

일상적 소재와 시각적 호기심, 직접 조작, 구체적인 대응 사례를 결합하면 자발적인 탐색과 개념 이해를 촉진할 수 있을 것이라는 가설을 반영했습니다. 이번 작업은 설계 및 구현·공개를 위한 탐색적 시도이며, 이탈률·학습 효과·장기 행동 변화 검증은 후속 과제로 남깁니다. 이 웹 작품은 개인의 3주간 모니터링 기록을 대체하지 않습니다.

### 실행

별도 의존성 없이 HTML/CSS/JavaScript/SVG/Canvas로 구현했습니다. `python -m http.server 8000` 실행 후 `http://localhost:8000`으로 접속하거나 Vercel의 정적 웹 배포를 이용합니다.

### 자료 및 설계 참고

- [IPCC AR6 WGI Figure SPM.6](https://www.ipcc.ch/report/ar6/wg1/figures/summary-for-policymakers/figure-spm-6/) — 1, 1.5, 2, 4°C에서 극한고온 빈도 중앙 추정치 2.8, 4.1, 5.6, 9.4회/10년

- [IPCC AR6 WGI SPM, D.1.1](https://www.ipcc.ch/report/ar6/wg1/chapter/summary-for-policymakers/) — 누적 인위적 CO₂ 배출과 온난화
- [IPCC AR6 Synthesis Report SPM](https://www.ipcc.ch/report/ar6/syr/summary-for-policymakers/) — 기후위험과 대응
- [탄소중립포인트 녹색생활실천](https://www.cpoint.or.kr/netzero/site/cntnts/CNTNTS_003.do)
- [Refashion Repair Bonus](https://refashion.fr/en/repair-bonus)
- [Loewenstein (1994), The Psychology of Curiosity](https://doi.org/10.1037/0033-2909.116.1.75)
- [O’Neill & Nicholson-Cole (2009), Fear Won’t Do It](https://doi.org/10.1177/1075547008329201)
- [Chi & Wylie (2014), The ICAP Framework](https://doi.org/10.1080/00461520.2014.965823)

시각화에서 사용한 단위는 개념 설명용 가상 단위로 실제 배출계수 또는 인증된 탄소 상쇄량이 아닙니다. 생성형 AI(ChatGPT GPT-6.2)를 기획, 자료 탐색, 코드 작성에 활용했습니다. 과제 보고서의 실제 AI 활용 비중·프롬프트·본인 재검증 여부는 별도로 기재해야 합니다.
