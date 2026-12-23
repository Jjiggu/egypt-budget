// 여행 정보 한 장. 항목: { title, lines?, calls?, rows?, unsure?, sources }.
// unsure 는 출처끼리 다르거나 확인하지 못한 내용이고 화면에 «확인이 필요해요» 로 나옵니다.
export const GUIDE_CHECKED = '2026-12-23';

const MOFA = { label: '외교부 해외안전여행', url: 'https://0404.go.kr/ntnSafetyInfo/178/detail' };
const EMBASSY = { label: '주이집트 대한민국 대사관', url: 'https://overseas.mofa.go.kr/eg-ko/brd/m_27509/view.do?seq=1345682&page=1' };
const UK = (path, label) => ({ label: `영국 외무부 ${label}`, url: `https://www.gov.uk/foreign-travel-advice/egypt/${path}` });
const EVISA = { label: '이집트 전자비자 공식 누리집', url: 'https://visa2egypt.gov.eg/eVisa/FAQ' };
const VISANEWS = { label: '비자뉴스(2026년 11월 26일)', url: 'https://visasnews.com/en/egypt-e-visa-vs-digital-visa-on-arrival-whats-the-difference-and-which-should-you-choose/' };
const UBER = { label: 'Uber 카이로 공항', url: 'https://www.uber.com/global/en/r/airports/cai/pickup/' };
const VOYAGE = { label: '위키보이지 이집트', url: 'https://en.wikivoyage.org/wiki/Egypt' };
const PAY = { label: '여행 안내 글(2026년 12월 확인)', url: 'https://properlygood.substack.com/p/tickets-and-payment-in-egypt' };
const CDC = { label: '미국 질병통제예방센터', url: 'https://wwwnc.cdc.gov/travel/destinations/traveler/none/egypt' };
const sun = (city, label) => ({ label: `해 뜨고 지는 시각(${label})`, url: `https://www.timeanddate.com/sun/egypt/${city}?month=1&year=2027` });

export const GUIDE = [
  { id: 'emergency', title: '긴급 연락처', short: '긴급', icon: 'phone', items: [
    { title: '이집트 현지', calls: [['경찰', '122'], ['관광경찰', '126'], ['구급차', '123'], ['교통사고', '128'], ['화재', '180']], sources: [MOFA, UK('getting-help', '긴급 번호')] },
    { title: '한국 도움', calls: [['대사관 긴급(24시간)', '+20 12 8333 3236'], ['대사관 대표', '+20 2 3761 1234', '일~목 08:00~12:00, 13:00~16:00'], ['영사안전콜센터(24시간)', '+82 2 3210 0404']],
      lines: ['대사관 주소: 3 Boulos Hanna St., Dokki, Cairo', '«영사안전콜센터» 앱을 깔아 두면 인터넷으로 무료 통화할 수 있어요.', '대사관이나 콜센터를 사칭한 전화가 있어요. 돈이나 카드 번호를 요구하면 끊고 위 번호로 다시 거세요.'], sources: [MOFA, EMBASSY] },
    { title: '병원', calls: [['카이로 엘살람 국제병원', '19885'], ['카이로 사우디저먼 병원', '16259'], ['룩소르 엘카르나크 국제병원', '15344']], lines: ['치료 전에 여행자 보험사에 먼저 전화하고, 영수증과 진단서를 받아 두세요.', '아스완과 아부심벨 병원 번호는 공식 자료에서 찾지 못했어요. 급하면 123이나 숙소에 도움을 청하세요.'], sources: [MOFA] },
    { title: '여행경보', rows: [['카이로 등 나일강 도시', '여행유의'], ['서부사막', '여행자제'], ['리비아 국경 30km 안', '출국권고']], lines: ['바하리야와 백사막은 서부사막에 있어요. 투어를 정하기 전에 단계를 다시 확인하세요.'], sources: [MOFA] },
  ] },
  { id: 'visa', title: '비자와 입국', short: '비자', icon: 'ticket', items: [
    { title: '필요한 것', lines: ['한국 일반여권은 비자가 필요해요. 도착해서 받거나 전자비자를 미리 신청해요.', '여권은 도착일부터 6개월 넘게 남아 있어야 해요.'], sources: [MOFA, EVISA] },
    { title: '도착비자', rows: [['2026년 8월부터(카이로 공항)', '$36'], ['2027년 1월 1일부터', '$39 예정']], lines: ['$36은 비자 30달러와 QR 발급비 6달러를 더한 값이에요. 관광 30일용이에요.', '공항 기계에서는 카드로, 도착장 은행 창구에서는 현금으로 산다고 해요.'],
      unsure: '2027년에 $33(스티커) 또는 $39(QR)로 오른다는 보도가 있지만 공식 확정 글은 직접 보지 못했어요. 영국 외무부는 QR 비자는 카드만, 스티커 비자는 현금만 된다고 안내해요. 카드와 달러 현금 40달러 이상을 함께 챙기세요.', sources: [MOFA, UK('entry-requirements', '입국 안내'), VISANEWS] },
    { title: '전자비자', rows: [['단수', '$30'], ['복수', '$65']], lines: ['한국도 신청할 수 있어요. 출발 7일 전까지 신청하고, 승인되면 인쇄해서 가져가요.', '검색 광고에 대행 사이트가 많아요. 주소가 visa2egypt.gov.eg 인지 확인하세요.'], unsure: '2027년에 전자비자 요금도 오르는지는 아직 정해졌다는 글을 찾지 못했어요.', sources: [EVISA, VISANEWS] },
    { title: '가져오면 안 되는 것', lines: ['드론, 무전기, 고배율 쌍안경, 고성능 카메라, AI 안경은 들여올 수 없다고 외교부가 안내해요.', '일반 휴대폰과 작은 카메라가 아니라면 미리 확인하세요.'], sources: [MOFA, UK('safety-and-security', '안전 안내')] },
  ] },
  { id: 'money', title: '돈과 팁', short: '돈·팁', icon: 'wallet', items: [
    { title: '카드와 현금', lines: ['큰 유적과 박물관 매표소는 카드만 받는다는 안내가 많아요. 해외 결제 카드를 두 장 챙기세요.', '팁, 시장, 작은 가게, 뱃삯은 현금이 필요해요.', '환전은 은행이나 공항 창구, 현금인출기를 쓰고 길에서 바꾸지 마세요.'], unsure: '카드 전용은 여행 안내 글로 확인했고 관광유물부 공식 공지는 찾지 못했어요. 작은 유적은 현금만 받을 수도 있어요.', sources: [PAY] },
    { title: '가지고 드나들 수 있는 돈', rows: [['이집트 파운드', '5,000파운드까지'], ['달러 등 외화', '1만 달러 넘으면 신고']], unsure: '나갈 때는 외교부가 5,000달러가 넘으면 신고하고 1만 달러까지만 된다고 안내해, 영국 안내와 달라요.', sources: [UK('entry-requirements', '입국 안내'), MOFA] },
    { title: '팁(박시시)', rows: [['호텔·식당·주차', '20~50파운드'], ['유적 관리인', '20~50파운드'], ['식당 계산서', '봉사료 12%가 이미 포함']], lines: ['10·20파운드짜리 잔돈을 따로 넣어 두면 편해요.', '부탁하지 않은 도움에는 주지 않아도 돼요.'], sources: [MOFA, PAY] },
  ] },
  { id: 'transport', title: '이동', short: '이동', icon: 'car', items: [
    { title: '카이로 공항에서', rows: [['2터미널 Uber', '세관을 나와 왼쪽, 7번 문 밖'], ['3터미널 Uber', '주차장 표지 따라 아래층 B6']], lines: ['차는 앱에서만 부르고 번호판을 확인하세요. 호객하는 기사는 지나치세요.', '공항에서 나갈 때는 출발 3시간 전에 도착하는 편이 좋아요.'], unsure: '1터미널 타는 곳은 확인하지 못했어요. 시내까지 요금도 글마다 150~500파운드로 달라요. 앱에 나온 값을 기준으로 하세요.', sources: [UBER, MOFA, { label: '공항 이동 안내 글', url: 'https://blog.wego.com/cairo-airport-transfer/' }] },
    { title: '시내', rows: [['택시 가까운 거리', '30~100파운드'], ['택시 20~30분', '150~300파운드'], ['지하철', '10~20파운드']], lines: ['외교부는 도시 안에서 Uber나 inDrive를 권해요. 택시를 타면 출발 전에 값을 정하고 내릴 때 내세요.', '지하철에는 가운데에 여성 전용 칸이 있어요.'], sources: [MOFA] },
    { title: '카이로에서 룩소르·아스완으로', lines: ['국내선이 가장 빨라요. 겨울 안개로 늦어질 수 있으니 같은 날 국제선과 바짝 붙이지 마세요.', '외국인용 침대열차는 2인실 기준 한 사람에 110~125달러쯤이라는 글이 많아요.', '외교부는 철도 이용을 권하지 않아요. 타기로 했다면 짐을 몸 가까이 두세요.'], unsure: '열차 요금과 출발역은 공식 누리집에서 확인하지 못했어요. 카이로역(람세스)이 아니라 어퍼이집트역에서 떠난다는 글도 있으니 표에 적힌 역을 꼭 보세요.', sources: [MOFA, { label: '침대열차 안내 글', url: 'https://www.trainsegypt.com/guides/egypt-sleeper-train-prices' }] },
    { title: '사막과 아부심벨', lines: ['바하리야, 흑사막, 백사막은 허가와 공식 안내인이 있어야 해요.', '아스완에서 아부심벨까지는 찻길로 약 280km, 한쪽에 3~4시간이에요.', '밤에 도시 사이를 택시로 다니지 마세요.'], sources: [UK('regional-risks', '지역 안내'), MOFA] },
  ] },
  { id: 'sim', title: '유심과 인터넷', short: '유심', icon: 'cloud', items: [
    { title: '고르기', lines: ['통신사는 Vodafone, Orange, Etisalat(e&), WE 네 곳이에요. 공항에서 살 때 여권이 필요해요.', '이심은 한국에서 미리 사서 깔아 두면 도착하자마자 쓸 수 있어요.', '사막과 아부심벨 가는 길은 신호가 끊겨요. 지도와 예약 화면을 미리 저장하세요.'], unsure: '관광객용 유심은 500~800파운드쯤이라는 글이 있지만 통신사 공식 요금은 확인하지 못했어요.', sources: [VOYAGE, { label: '유심 안내 글', url: 'https://thisis-egypt.com/guides/egypt-sim-card-esim' }] },
    { title: '휴대폰 세금', lines: ['외국에서 산 휴대폰에 현지 유심을 넣어 오래 쓰면 38.5% 세금이 붙는 제도가 있어요. 90일까지는 면제된다고 해요.', '짧은 여행이라면 로밍이나 여행용 이심이 가장 간단해요.'], unsure: '면제 방식은 글마다 달라요. 현지 유심을 살 때 직원에게 물어보세요.', sources: [VOYAGE, { label: '유심 90일 규칙 글', url: 'https://povnomad.com/en/egypt-sim-card-for-tourists/' }] },
  ] },
  { id: 'health', title: '물·음식·건강', short: '건강', icon: 'food', items: [
    { title: '물과 음식', lines: ['수돗물 대신 병에 든 물을 사고 뚜껑이 새것인지 보세요. 양치도 생수로 하면 마음이 놓여요.', '처음 며칠은 얼음, 생채소, 껍질째 먹는 과일을 피하고 뜨겁게 익힌 음식을 드세요.'], sources: [MOFA, { label: '위키보이지 카이로', url: 'https://en.wikivoyage.org/wiki/Cairo' }] },
    { title: '조심할 것', lines: ['길에 개와 고양이가 많아요. 물리거나 긁히면 상처를 비누로 씻고 바로 병원에 가세요. 광견병 위험이 있어요.', '나일강이나 고인 민물에서는 헤엄치지 마세요. 기생충에 감염될 수 있어요.'], sources: [CDC, MOFA] },
    { title: '예방접종과 약', lines: ['미국 질병통제예방센터는 A형 간염과 장티푸스 접종을 권해요. 떠나기 전에 병원에서 상담하세요.', '설사약, 해열진통제, 전해질 가루, 밴드를 챙기세요.'], sources: [CDC] },
  ] },
  { id: 'manners', title: '옷차림과 사진', short: '예절', icon: 'camera', items: [
    { title: '옷차림', lines: ['어깨와 무릎을 가리는 옷이 무난해요. 모스크에서는 신발을 벗고, 여성은 스카프를 챙기세요.', '1월 밤은 추워요. 외교부는 내복과 두꺼운 겉옷을 권해요.'], sources: [MOFA, VOYAGE] },
    { title: '사진', lines: ['군인, 경찰, 군 시설, 수에즈 운하 같은 중요 시설은 찍지 마세요.', '사람을 찍으려면 먼저 허락을 받고, 아이들은 찍지 마세요.', '박물관은 보통 휴대폰으로 플래시 없이 찍을 수 있지만 막힌 방도 있어요. 안내판을 보세요.', '전문 촬영 장비는 허가가 있어야 해요.'], sources: [UK('safety-and-security', '안전 안내'), { label: '아흐람 온라인', url: 'https://english.ahram.org.eg/News/574879.aspx' }] },
    { title: '1월 날짜', lines: ['1월 7일은 콥트 성탄절이에요. 교회 주변이 붐비고 문 닫는 곳이 있을 수 있어요.', '2027년 라마단은 2월 8일 무렵 시작할 것으로 보여요. 그 기간에는 낮에 문 닫는 식당이 많아요.'], unsure: '2027년 1월 7일의 휴무 여부는 이집트 공식 공지로 확인하지 못했어요.', sources: [{ label: '라마단 날짜', url: 'https://www.timeanddate.com/holidays/egypt/ramadan-begins' }] },
  ] },
  { id: 'scams', title: '바가지와 호객', short: '호객', icon: 'info', items: [
    { title: '자주 듣는 말', rows: [['«오늘은 문 닫았어요»', '매표소까지 직접 가서 확인'], ['«호텔에서 일해요, 기억하죠?»', '인사만 하고 지나가기'], ['«선물이에요, 공짜예요»', '받지 말고 돌려주기'], ['«사진 찍어 줄게요»', '부탁하지 않았다면 거절']], sources: [{ label: '흔한 수법 정리(인유어포켓)', url: 'https://www.inyourpocket.com/egypt/cairo/articles/common-egypt-travel-scams-and-how-to-avoid-them' }] },
    { title: '돈을 정할 때', lines: ['낙타, 마차, 배, 택시는 타기 전에 총액, 통화, 사람 수, 돌아오는 것까지 정하고 휴대폰에 숫자를 적어 보여 주세요.', '«50»이 파운드인지 달러인지 꼭 다시 물어보세요.', '큰돈을 낼 때는 지폐 액수를 소리 내어 말하며 건네세요.'], sources: [{ label: '흔한 수법 정리', url: 'https://pureniletours.com/egypt-tourist-scams/' }] },
    { title: '안전', lines: ['오토바이를 탄 휴대폰 날치기가 있어요. 길에서 지도를 볼 때는 벽 쪽에 서세요.', '밤에는 혼자 걷지 말고 앱으로 차를 부르세요. 차 정보를 가까운 사람에게 보내 두세요.', '끈질기게 따라오면 가게나 매표소로 들어가고 관광경찰 126에 전화하세요.'], sources: [MOFA, UK('safety-and-security', '안전 안내')] },
  ] },
  { id: 'weather', title: '1월 날씨와 해', short: '날씨', icon: 'sun', items: [
    { title: '평균 기온(낮 / 밤)', rows: [['카이로', '18~20° / 9°'], ['룩소르', '23° / 5~9°'], ['아스완', '23~24° / 9~11°']], lines: ['비는 거의 오지 않지만 아침저녁이 쌀쌀해요. 사막의 밤은 이보다 더 추워요.', '카이로에는 겨울 안개가 껴서 도로와 비행기가 늦을 수 있어요.'], sources: [{ label: '웨더 아틀라스', url: 'https://www.weather-atlas.com/en/egypt-weather-january' }, { label: '1월 평균', url: 'https://weather-and-climate.com/averages-Egypt-January' }, MOFA] },
    { title: '해 뜨고 지는 시각(1월 초)', rows: [['카이로', '06:51 / 17:09'], ['룩소르', '06:36 / 17:12'], ['아스완', '06:32 / 17:14']], lines: ['1월 중순에는 해가 8분쯤 늦게 져요.'], sources: [sun('cairo', '카이로'), sun('luxor', '룩소르'), sun('aswan', '아스완')] },
  ] },
  { id: 'arabic', title: '아랍어 한마디', short: '아랍어', icon: 'list', phrases: true, items: [
    { title: '누르면 크게 보여요', sources: [{ label: '위키보이지 이집트 아랍어', url: 'https://en.wikivoyage.org/wiki/Egyptian_Arabic_phrasebook' }, { label: '이집트 아랍어 표현', url: 'https://talkinarabic.com/egyptian/phrases/' }] },
  ] },
  { id: 'power', title: '전기와 시차', short: '전기·시차', icon: 'settings', items: [
    { title: '전기', rows: [['전압', '220V, 50Hz'], ['플러그', 'C형·F형(한국과 같은 둥근 두 핀)']], lines: ['한국 충전기를 대부분 그대로 쓸 수 있어요. 오래된 숙소는 콘센트가 헐거울 수 있어요.'], sources: [VOYAGE] },
    { title: '시차', rows: [['1월', '한국보다 7시간 느림'], ['예', '한국 19:00 = 이집트 12:00']], lines: ['2027년 여름 시간은 4월 30일에 시작해서 1월에는 적용되지 않아요.'], sources: [{ label: '카이로 시간 변경', url: 'https://www.timeanddate.com/time/change/egypt/cairo?year=2027' }, VOYAGE] },
  ] },
];

// [뜻, 한글 발음, 아랍 문자]. 말하는 사람이나 듣는 사람의 성별에 따라 달라지는 말은 뜻 옆에 적습니다.
export const PHRASES = [
  { group: '인사', list: [['안녕하세요', '앗살라무 알레이쿰', 'السلام عليكم'], ['고맙습니다', '슈크란', 'شكراً'], ['네', '아이와', 'أيوا'], ['아니요', '라', 'لا'], ['부탁합니다', '로 사마흐트', 'لو سمحت'], ['미안합니다(남성이 말할 때)', '아나 아세프', 'أنا آسف'], ['미안합니다(여성이 말할 때)', '아나 아스파', 'أنا آسفة']] },
  { group: '살 때', list: [['얼마예요?', '비캄 다?', 'بكام ده؟'], ['너무 비싸요', '갈리 아위', 'غالي أوي'], ['필요 없어요(남성이 말할 때)', '무쉬 아예즈', 'مش عايز'], ['필요 없어요(여성이 말할 때)', '무쉬 아이자', 'مش عايزة'], ['됐어요, 충분해요', '키파야', 'كفاية'], ['계산서 주세요', '엘헤사브, 로 사마흐트', 'الحساب لو سمحت'], ['생수', '마이야 마아다네야', 'مية معدنية']] },
  { group: '길에서', list: [['화장실이 어디예요?', '펜 엘함맘?', 'فين الحمام؟'], ['오른쪽', '예민', 'يمين'], ['왼쪽', '셰말', 'شمال'], ['여기 세워 주세요', '헤나, 키파야', 'هنا كفاية'], ['이 주소로 가 주세요', '로 사마흐트, 엘에느완 다', 'لو سمحت، العنوان ده']] },
  { group: '급할 때', list: [['도와주세요!', '엘하우니!', 'إلحقوني'], ['경찰', '불리스', 'بوليس'], ['병원', '엘모스타슈파', 'المستشفى'], ['의사가 필요해요(남성이 말할 때)', '아나 메흐타그 독토르', 'أنا محتاج دكتور'], ['의사가 필요해요(여성이 말할 때)', '아나 메흐타가 독토르', 'أنا محتاجة دكتور'], ['저를 내버려 두세요(남성에게)', '시브니', 'سيبني'], ['저를 내버려 두세요(여성에게)', '시비니', 'سيبيني']] },
];
export const NUMBERS = [['1', '١', '와헤드'], ['2', '٢', '에트넨'], ['3', '٣', '탈라타'], ['4', '٤', '아르바아'], ['5', '٥', '캄사'], ['6', '٦', '세타'], ['7', '٧', '사바아'], ['8', '٨', '타마니야'], ['9', '٩', '테스아'], ['10', '١٠', '아샤라']];
