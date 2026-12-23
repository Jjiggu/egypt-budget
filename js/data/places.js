// 볼 곳 자료. 요금은 외국인 성인, 이집트 파운드 기준입니다. 확인하지 못한 값은 null 이고 화면에는 «현장 확인» 으로 나옵니다.
// official: false 는 공식 누리집에서 직접 보지 못하고 여행 안내 글로만 확인한 요금·시간이라는 뜻입니다.
// minutes 는 둘러보는 시간의 어림값(직접 정함), art 는 js/views/places.js 의 그림 이름입니다.
export const CITIES = ['카이로', '기자', '바하리야', '룩소르', '아스완', '아부심벨'];
export const KINDS = ['유적', '박물관', '종교 건축', '시장·거리', '자연', '전망·마을', '식당'];

const CHECKED = '2026-12-23';
const egp = (amount) => ({ amount, currency: 'EGP' });
const ministry = (path, part) => ({ label: `이집트 관광유물부${part ? `(${part})` : ''}`, url: `https://egymonuments.gov.eg/${path}` });
const FEES = { label: '여행 안내 글(관광유물부 요금표 옮김)', url: 'https://enegypte.com/en/blog/egypt-ticket-prices-official-guide/' };
const FEES2 = { label: '여행 안내 글(2026년 12월 갱신)', url: 'https://www.nileempire.com/egypt-attractions-entrance-fees/' };
const DESERT = { label: '영국 외무부 지역 안내', url: 'https://www.gov.uk/foreign-travel-advice/egypt/regional-risks' };
const ALERT = { label: '외교부 해외안전여행', url: 'https://0404.go.kr/ntnSafetyInfo/178/detail' };
const wiki = (title) => ({ label: '위키백과(위치)', url: `https://en.wikipedia.org/wiki/${title}` });
const osm = (query) => ({ label: '오픈스트리트맵(위치)', url: `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}` });
const DESERT_TIP = '미리 허가를 받고 공식 안내인과 함께 가야 해요. 투어를 고를 때 허가를 대신 받아 주는지 물어보세요.';
const ALERT_TIP = '외교부 여행경보는 서부사막이 «여행자제»예요. 떠나기 전에 다시 확인하세요.';

const add = (id, name, nameEn, city, kind, art, lat, lng, rest) => ({ id, name, nameEn, city, kind, art, lat, lng, hours: null, price: null, official: true, checkedOn: CHECKED, ...rest });

export const PLACES = [
  // ── 기자 ──
  add('giza-pyramids', '기자 피라미드와 스핑크스', 'Giza Pyramids', '기자', '유적', 'pyramid', 29.976111, 31.132778, {
    summary: '쿠푸·카프레·멘카우레의 세 피라미드와 스핑크스가 한 구역에 모여 있어요.',
    tips: ['구역 입장권으로는 피라미드 안에 들어갈 수 없어요. 대피라미드 내부는 1,000파운드, 카프레 내부는 280파운드를 따로 내요.', '구역이 넓고 그늘이 적어요. 물과 모자를 챙기고 문 여는 시각에 맞춰 가면 덜 붐벼요.', '낙타나 마차는 타기 전에 값과 내리는 곳까지 정하세요.'],
    hours: '매일 07:00~17:00', price: egp(700), minutes: 210,
    sources: [ministry('archaeological-sites/giza-plateau'), ministry('en/monuments/the-great-pyramid', '대피라미드'), ministry('en/monuments/pyramid-complex-of-khafre-khefren', '카프레'), wiki('Giza_pyramid_complex')],
  }),
  add('grand-egyptian-museum', '이집트 대박물관', 'Grand Egyptian Museum', '기자', '박물관', 'museum', 29.995, 31.1193, {
    summary: '피라미드 가까이에 새로 지은 큰 박물관이에요. 투탕카멘 유물과 람세스 2세 석상을 볼 수 있어요.',
    tips: ['공식 예매처(tickets.gem.eg)에서 시간을 정해 미리 사세요. 현장 판매 여부는 안내마다 달라요.', '전시실은 문 닫기 1시간 전까지 들어갈 수 있어요. 산 표는 환불되지 않아요.', '2026년 11월 1일에 1,570파운드에서 올랐다고 해요. 1,450~1,570파운드로 적힌 글은 예전 값이에요.', '플래시는 쓸 수 없고, 전시실에 따라 촬영이 막힐 수 있어요.'],
    hours: '전시실 09:00~18:00, 수·토 09:00~21:00', price: egp(1830), official: false, minutes: 240,
    sources: [{ label: '대박물관 공식 예매처(운영 시간)', url: 'https://tickets.gem.eg/' }, FEES, { label: '여행 안내 글(요금 인상)', url: 'https://egypttoursinfo.com/egypt-monuments-opening-hours-ticket-prices/' }, wiki('Grand_Egyptian_Museum')],
  }),
  add('saqqara', '사카라', 'Saqqara', '기자', '유적', 'step', 29.8711, 31.2167, {
    summary: '가장 오래된 석조 피라미드로 꼽히는 조세르의 계단 피라미드와 벽화 무덤이 있는 묘지예요.',
    tips: ['기본 표 600파운드로 구역과 임호테프 박물관에 들어가요. 조세르 피라미드 안(280), 세라페움(340), 메레루카 무덤(200)은 따로 사요.', '여러 무덤을 보려면 1,400파운드 통합권이 있어요. 들어 있는 곳을 매표소에서 확인하세요.', '다흐슈르와 멤피스를 묶어 차로 하루에 도는 일정이 편해요.'],
    hours: '매일 08:00~16:00', price: egp(600), minutes: 150,
    sources: [ministry('en/archaeological-sites/saqqara'), ministry('en/museums/imhotep-museum', '임호테프 박물관'), wiki('Pyramid_of_Djoser')],
  }),
  add('dahshur', '다흐슈르', 'Dahshur', '기자', '유적', 'pyramid', 29.808333, 31.205833, {
    summary: '스네프루 왕의 붉은 피라미드와, 중간에 각도가 꺾인 굴절 피라미드가 있는 한적한 사막이에요.',
    tips: ['붉은 피라미드 안은 좁고 가파른 통로를 허리 숙여 내려가요. 무릎이나 숨이 불편하면 밖에서만 보세요.', '대중교통으로 가기 어려워 차를 하루 빌리는 편이 나아요.'],
    hours: '매일 08:00~16:00', price: egp(200), minutes: 90,
    sources: [ministry('archaeological-sites/dahshur/'), wiki('Red_Pyramid')],
  }),
  add('memphis', '멤피스 야외 박물관', 'Mit Rahina Museum', '기자', '박물관', 'statue', 29.849444, 31.255, {
    summary: '옛 수도 멤피스 자리의 작은 박물관이에요. 누워 있는 거대한 람세스 2세 석상이 중심이에요.',
    tips: ['규모가 작아 사카라 가는 길에 잠깐 들르기 좋아요.', '지도 위치는 멤피스 유적 기준이에요. 기사에게는 «미트 라히나 박물관»이라고 말하세요.'],
    hours: '매일 08:00~17:00', price: egp(200), official: false, minutes: 40,
    sources: [FEES, FEES2, wiki('Memphis,_Egypt')],
  }),
  // ── 카이로 ──
  add('egyptian-museum', '이집트 박물관', 'Egyptian Museum', '카이로', '박물관', 'museum', 30.047778, 31.233333, {
    summary: '타흐리르 광장에 있는 분홍빛 박물관이에요. 오래된 진열장 사이로 파라오 시대 유물이 빽빽해요.',
    tips: ['표는 16:00까지 팔아요.', '투탕카멘 유물은 대부분 이집트 대박물관으로 옮겨 갔다고 해요. 꼭 보고 싶은 것이 있다면 어디에 있는지 먼저 확인하세요.', '음성 안내는 75파운드예요.'],
    hours: '매일 08:00~17:00 (매표 16:00까지)', price: egp(550), minutes: 150,
    sources: [ministry('museums/egyptian-museum'), wiki('Egyptian_Museum')],
  }),
  add('nmec', '이집트 문명박물관', 'National Museum of Egyptian Civilization', '카이로', '박물관', 'museum', 30.007606, 31.248363, {
    summary: '선사시대부터 지금까지 이집트의 생활을 훑는 박물관이에요. 왕의 미라 전시실이 유명해요.',
    tips: ['왕의 미라 전시실에서는 촬영이 막힐 수 있으니 안내판을 따르세요.', '금요일 밤에는 18:00~21:00에 다시 열고 표는 20:00까지 팔아요.', '콥트 카이로와 가까워 하루에 묶기 좋아요.'],
    hours: '매일 09:00~17:00 (매표 16:00까지), 금 18:00~21:00 추가', price: egp(550), minutes: 120,
    sources: [ministry('en/museums/national-museum-of-egyptian-civilization-nmec'), { label: '문명박물관 공식 누리집', url: 'https://nmec.gov.eg/opening-hours/' }, osm('National Museum of Egyptian Civilization, Cairo')],
  }),
  add('citadel', '살라딘 성채', 'Cairo Citadel', '카이로', '유적', 'mosque', 30.029444, 31.261389, {
    summary: '언덕 위 요새예요. 은빛 돔의 무함마드 알리 모스크와 카이로 시내 전망을 함께 볼 수 있어요.',
    tips: ['모스크 안에서는 신발을 벗어요. 어깨와 무릎을 가리는 옷이 좋아요.', '맑은 날에는 멀리 피라미드가 보이기도 해요.'],
    hours: '매일 08:00~17:00', price: egp(550), minutes: 120,
    sources: [ministry('en/archaeological-sites/cairo-citadel'), wiki('Cairo_Citadel')],
  }),
  add('sultan-hassan', '술탄 하산 모스크', 'Mosque-Madrasa of Sultan Hassan', '카이로', '종교 건축', 'mosque', 30.0319, 31.2567, {
    summary: '14세기 맘루크 시대의 거대한 모스크 겸 학교예요. 높은 안뜰에 서면 소리가 크게 울려요.',
    tips: ['맞은편 알리파이 모스크까지 한 표로 본다고 안내돼 있어요. 매표소에서 확인하세요.', '예배 시간, 특히 금요일 낮에는 관람이 막힐 수 있어요.', '성채 바로 아래라 걸어서 묶을 수 있어요.'],
    hours: '매일 09:00~17:00', price: egp(220), official: false, minutes: 60,
    sources: [FEES, wiki('Mosque-Madrasa_of_Sultan_Hasan')],
  }),
  add('ibn-tulun', '이븐 툴룬 모스크', 'Mosque of Ibn Tulun', '카이로', '종교 건축', 'mosque', 30.028889, 31.249444, {
    summary: '9세기에 지은 넓고 고요한 모스크예요. 바깥으로 계단이 감긴 첨탑이 독특해요.',
    tips: ['예배 시간을 피해 가고, 신발 보관이나 덧신 값으로 쓸 잔돈을 준비하세요.'],
    minutes: 45, sources: [wiki('Mosque_of_Ibn_Tulun')],
  }),
  add('al-azhar-mosque', '알아즈하르 모스크', 'Al-Azhar Mosque', '카이로', '종교 건축', 'mosque', 30.045709, 31.262683, {
    summary: '10세기에 세워져 이슬람 학문의 중심이 된 모스크예요. 흰 대리석 안뜰이 아름다워요.',
    tips: ['지금도 예배와 공부가 이어지는 곳이에요. 몸을 가리는 옷을 입고 여성은 스카프를 챙기세요.', '칸엘칼릴리 시장에서 길 하나만 건너면 돼요.'],
    minutes: 40, sources: [wiki('Al-Azhar_Mosque')],
  }),
  add('hanging-church', '공중 교회', 'Hanging Church', '카이로', '종교 건축', 'church', 30.0054, 31.2301, {
    summary: '로마 요새 성문 위에 얹혀 지어진 콥트 교회예요. 나무 천장과 상아 장식 칸막이를 보세요.',
    tips: ['콥트 박물관과 붙어 있어 함께 보기 좋아요.', '1월 7일은 콥트 성탄절이에요. 앞뒤로 예배와 보안 때문에 관람이 어려울 수 있어요.'],
    minutes: 40, sources: [wiki('Hanging_Church')],
  }),
  add('coptic-museum', '콥트 박물관', 'Coptic Museum', '카이로', '박물관', 'museum', 30.00563, 31.23055, {
    summary: '이집트 기독교 미술을 모은 박물관이에요. 직물, 필사본, 돌 조각이 차분하게 전시돼 있어요.',
    tips: ['표는 16:00까지 팔아요. 다른 공식 안내 화면에는 16:30에 닫는다고 적혀 있으니 여유 있게 가세요.', '100파운드로 적힌 예전 요금이 아직 보이기도 해요.'],
    hours: '매일 09:00~17:00 (매표 16:00까지)', price: egp(280), minutes: 75,
    sources: [ministry('en/museums/the-coptic-museum'), wiki('Coptic_Museum')],
  }),
  add('islamic-art-museum', '이슬람 미술관', 'Museum of Islamic Art', '카이로', '박물관', 'museum', 30.044722, 31.252778, {
    summary: '등잔, 도자기, 목공예, 필사본으로 이슬람 미술의 흐름을 보여 주는 박물관이에요.',
    tips: ['표는 16:00까지 팔아요.', '밥 주웨일라까지 걸어갈 수 있어요.'],
    hours: '매일 09:00~17:00 (매표 16:00까지)', price: egp(340), minutes: 90,
    sources: [ministry('en/museums/museum-of-islamic-art'), wiki('Museum_of_Islamic_Art,_Cairo')],
  }),
  add('khan-el-khalili', '칸엘칼릴리 시장', 'Khan el-Khalili', '카이로', '시장·거리', 'market', 30.0475, 31.262222, {
    summary: '등, 향신료, 은세공 가게가 골목마다 이어지는 오래된 시장이에요.',
    tips: ['정가가 없는 가게가 많아요. 마음에 드는 값이 아니면 웃으며 지나가도 괜찮아요.', '사람이 몰리는 저녁에는 가방을 앞으로 메고 휴대폰을 손에 들고 다니지 마세요.'],
    minutes: 90, sources: [wiki('Khan_el-Khalili')],
  }),
  add('muizz-street', '알무이즈 거리', 'Al-Muizz Street', '카이로', '시장·거리', 'gate', 30.046667, 31.26, {
    summary: '중세 카이로의 큰길이에요. 모스크, 학교, 물 나눔터 같은 옛 건물이 줄지어 있어요.',
    tips: ['거리 산책이 아니라 길가 유적 안에 들어갈 때 표가 필요해요. 어디까지 볼 수 있는지 매표소에서 물어보세요.', '해가 지면 건물에 불이 들어와 분위기가 좋아요.'],
    hours: '유적 내부 매일 09:00~17:00', price: egp(220), official: false, minutes: 90,
    sources: [FEES, wiki("Al-Mu'izz_Street")],
  }),
  add('bab-zuweila', '밥 주웨일라', 'Bab Zuweila', '카이로', '유적', 'gate', 30.042825, 31.257797, {
    summary: '옛 카이로 성벽의 남쪽 문이에요. 쌍둥이 첨탑 쪽으로 오르면 구시가 지붕이 내려다보여요.',
    tips: ['계단이 좁고 어두워요. 손을 비워 두고 편한 신발로 오르세요.', '알무이즈 거리를 따라 내려오면 이어져요.'],
    hours: '매일 09:00~17:00', price: egp(100), official: false, minutes: 40,
    sources: [FEES, wiki('Bab_Zuwayla')],
  }),
  add('al-azhar-park', '알아즈하르 공원', 'Al-Azhar Park', '카이로', '전망·마을', 'view', 30.0401, 31.26408, {
    summary: '구시가 옆 언덕의 넓은 공원이에요. 성채와 첨탑 너머로 지는 해를 보기 좋아요.',
    tips: ['입장료가 40~50파운드라는 글이 많지만 서로 달라서 비워 뒀어요.', '1월에는 17시를 조금 넘겨 해가 져요. 한 시간 전에 도착하세요.'],
    minutes: 90, sources: [osm('Al-Azhar Park, Cairo'), { label: '해 지는 시각', url: 'https://www.timeanddate.com/sun/egypt/cairo?month=1&year=2027' }],
  }),
  add('baron-palace', '바론 엠팽 궁전', 'Baron Empain Palace', '카이로', '유적', 'palace', 30.086667, 31.330278, {
    summary: '20세기 초 벨기에 사업가가 힌두 사원 모습을 본떠 지은 독특한 저택이에요.',
    tips: ['옥상은 120파운드를 따로 내요.', '공항과 시내 사이 헬리오폴리스에 있어 오가는 길에 들르기 좋아요.'],
    hours: '매일 09:00~18:00', price: egp(220), minutes: 60,
    sources: [ministry('monuments/baron-empain-palace/'), wiki('Baron_Empain_Palace')],
  }),
  add('manial-palace', '마니알 궁전', 'Manial Palace Museum', '카이로', '박물관', 'palace', 30.027425, 31.229052, {
    summary: '무함마드 알리 왕자가 나일강 섬에 지은 궁이에요. 타일과 나무 장식이 방마다 달라요.',
    tips: ['표는 16:00까지 팔아요. 정원은 관람 구역에 들어 있지 않다고 해요.', '공식 안내의 다른 화면에는 100파운드라고 적혀 있어요. 더 높은 값으로 적어 뒀어요.'],
    hours: '매일 09:00~17:00 (매표 16:00까지)', price: egp(220), minutes: 75,
    sources: [ministry('museums/manial-palace-museum/'), osm('Manial Palace, Cairo')],
  }),
  add('el-fishawy', '엘피샤위 카페', 'El Fishawy', '카이로', '식당', 'cup', 30.047287, 31.262287, {
    summary: '칸엘칼릴리 골목에서 200년 넘게 이어 온 찻집이에요. 거울과 놋쇠 장식 사이에서 민트차를 마셔요.',
    tips: ['주문 전에 메뉴판에서 값을 확인하세요.', '늘 열려 있다는 소개가 많지만 공식 안내는 찾지 못했어요.'],
    minutes: 45, sources: [{ label: '위키백과', url: 'https://en.wikipedia.org/wiki/El-Fishawy_Caf%C3%A9' }, osm('El Fishawy, Cairo')],
  }),
  add('abou-tarek', '아부 타렉', 'Koshary Abou Tarek', '카이로', '식당', 'bowl', 30.050252, 31.237731, {
    summary: '쌀, 면, 콩에 토마토소스를 얹는 코샤리로 이름난 시내 식당이에요. 1950년에 시작했다고 해요.',
    tips: ['매운 소스와 마늘 식초는 조금씩 넣어 보세요.', '여는 시각은 안내마다 달라요. 대체로 아침부터 밤 11시 무렵까지예요.'],
    minutes: 45, sources: [{ label: '이집션 스트리츠', url: 'https://egyptianstreets.com/2022/08/31/how-a-cart-in-downtown-cairo-became-the-ultimate-egyptian-koshari-spot/' }, osm('كشري أبو طارق')],
  }),
  // ── 바하리야 ──
  add('black-desert', '흑사막', 'Black Desert', '바하리야', '자연', 'volcano', 28.139323, 28.741739, {
    summary: '검은 화산암 조각이 덮인 봉우리들이 이어지는 사막이에요. 낮은 언덕에 올라 둘러봐요.',
    tips: [DESERT_TIP, ALERT_TIP, '지도 위치는 길가 전망대예요.'],
    minutes: 60, sources: [DESERT, ALERT, osm('Black Desert viewpoint')],
  }),
  add('white-desert', '백사막', 'White Desert National Park', '바하리야', '자연', 'chalk', 27.277336, 28.200442, {
    summary: '바람이 깎은 흰 석회 바위가 버섯처럼 솟은 사막이에요. 해 질 때 색이 바뀌는 모습이 유명해요.',
    tips: [DESERT_TIP, ALERT_TIP, '야영이 막혔다는 이야기가 있어요. 지금 밤을 보낼 수 있는지 투어사에 꼭 물어보세요.', '1월 밤은 매우 추워요. 두꺼운 겉옷과 침낭 상태를 확인하세요.', '지도 위치는 국립공원 가운데쯤이에요.'],
    minutes: 240, sources: [DESERT, ALERT, wiki('White_Desert_National_Park')],
  }),
  add('crystal-mountain', '크리스털 산', 'Crystal Mountain', '바하리야', '자연', 'crystal', 27.661707, 28.430092, {
    summary: '반짝이는 결정이 박힌 작은 바위 언덕이에요. 흑사막에서 백사막으로 가는 길에 있어요.',
    tips: [DESERT_TIP, '결정을 떼거나 가져가지 마세요.'],
    minutes: 20, sources: [DESERT, osm('Crystal Mountain, Egypt')],
  }),
  add('bahariya-mummies', '황금 미라 박물관', 'Golden Mummies Museum, Bawiti', '바하리야', '박물관', 'statue', 28.35, 28.866667, {
    summary: '바하리야에서 나온 금칠한 미라 몇 구를 보여 주는 바위티 마을의 작은 전시관이에요.',
    tips: ['지도 위치는 바위티 마을 한가운데예요. 정확한 자리는 숙소나 투어사에 물어보세요.', '지금 여는지 확인하지 못했어요.'],
    minutes: 40, sources: [wiki('Bawiti')],
  }),
  // ── 룩소르 동안 ──
  add('karnak', '카르나크 신전', 'Karnak Temples', '룩소르', '유적', 'temple', 25.7183, 32.6583, {
    summary: '거대한 기둥 134개가 숲처럼 선 대열주실로 유명한 신전 단지예요. 룩소르에서 가장 넓어요.',
    tips: ['표에 야외 박물관이 들어 있어요. 무트 신전은 200파운드를 따로 내요.', '아침 일찍 가면 기둥 사이로 낮은 햇빛이 들어요.'],
    hours: '매일 06:00~17:00', price: egp(600), minutes: 150,
    sources: [ministry('en/archaeological-sites/karnak'), wiki('Karnak')],
  }),
  add('luxor-temple', '룩소르 신전', 'Luxor Temple', '룩소르', '유적', 'temple', 25.7, 32.639167, {
    summary: '시내 한가운데 있는 신전이에요. 입구의 오벨리스크와 람세스 2세 좌상이 인상적이에요.',
    tips: ['밤 8시까지 열어요. 해 질 무렵 들어가면 낮과 밤 모습을 모두 봐요.', '스핑크스 길이 카르나크 신전까지 이어져요.'],
    hours: '매일 07:00~20:00', price: egp(500), minutes: 90,
    sources: [ministry('monuments/luxor-temple/'), wiki('Luxor_Temple')],
  }),
  add('luxor-museum', '룩소르 박물관', 'Luxor Museum', '룩소르', '박물관', 'museum', 25.7075, 32.644722, {
    summary: '룩소르에서 나온 조각과 유물을 넉넉한 간격으로 전시한, 보기 편한 박물관이에요.',
    tips: ['낮에 한 번 닫고 저녁에 다시 연다고 해요. 가기 전에 숙소에 확인을 부탁하세요.'],
    hours: '09:00~13:00, 17:00~20:00', price: egp(400), official: false, minutes: 75,
    sources: [FEES, FEES2, wiki('Luxor_Museum')],
  }),
  add('mummification-museum', '미라 박물관', 'Mummification Museum', '룩소르', '박물관', 'statue', 25.702222, 32.639722, {
    summary: '미라를 만드는 과정과 도구, 동물 미라까지 보여 주는 작은 박물관이에요.',
    tips: ['낮 표는 13:00, 저녁 표는 20:00까지 팔아요.', '저녁 시간은 공식 안내의 시간표에는 없고 설명에만 있어요. 가기 전에 확인하세요.'],
    hours: '매일 09:00~14:00, 저녁 17:00~21:00', price: egp(220), minutes: 45,
    sources: [ministry('museums/mummification-museum/'), wiki('Mummification_Museum')],
  }),
  // ── 룩소르 서안 ──
  add('valley-of-the-kings', '왕가의 계곡', 'Valley of the Kings', '룩소르', '유적', 'tomb', 25.740833, 32.602222, {
    summary: '신왕국 파라오들이 묻힌 바위 계곡이에요. 색이 남아 있는 벽화 무덤을 골라 들어가요.',
    tips: ['기본 표로 그날 연 무덤 가운데 세 곳을 본다고 해요. 투탕카멘(700), 람세스 6세(220), 세티 1세(2,000)는 따로 사요.', '2026년부터 매표소가 카드만 받는다는 안내가 많아요. 안쪽 전동차는 현금이라니 잔돈도 챙기세요.', '무덤 안은 덥고 습해요. 아침 일찍 가세요.'],
    hours: '매일 06:00~17:00', price: egp(750), minutes: 150,
    sources: [ministry('archaeological-sites/valley-of-the-kings/'), ministry('monuments/tomb-of-tutankhamun/', '투탕카멘 무덤'), { label: '여행 안내 글(카드·전동차)', url: 'https://traveltoegypt.co/valley-of-the-kings-tickets/' }, wiki('Valley_of_the_Kings')],
  }),
  add('valley-of-the-queens', '왕비의 계곡', 'Valley of the Queens', '룩소르', '유적', 'tomb', 25.7275, 32.593056, {
    summary: '왕비와 왕자들의 무덤이 모인 계곡이에요. 왕가의 계곡보다 한산해요.',
    tips: ['가장 유명한 네페르타리 무덤은 2024년 3월부터 닫혀 있다고 해요. 다시 연다는 소식은 찾지 못했어요.'],
    hours: '매일 06:00~17:00', price: egp(220), official: false, minutes: 60,
    sources: [FEES, FEES2, { label: '네페르타리 무덤 상황(2026년 12월 22일)', url: 'https://thingstodoluxor.com/valley-of-the-queens/nefertari-tomb/' }, wiki('Valley_of_the_Queens')],
  }),
  add('hatshepsut-temple', '하트셉수트 신전', 'Temple of Hatshepsut', '룩소르', '유적', 'terrace', 25.738278, 32.606583, {
    summary: '절벽 아래 세 단으로 펼쳐진 여성 파라오의 장제전이에요. 멀리서 보는 모습이 특히 멋져요.',
    tips: ['공식 안내에서도 이곳은 440, 같은 구역(데이르 엘바하리)은 360파운드로 달라요. 높은 쪽으로 적어 뒀어요.', '그늘이 거의 없어요. 왕가의 계곡과 함께 아침에 묶으세요.'],
    hours: '매일 06:00~17:00', price: egp(440), minutes: 75,
    sources: [ministry('en/monuments/hatshepsut-temple'), ministry('en/archaeological-sites/deir-al-bahari', '데이르 엘바하리'), wiki('Mortuary_temple_of_Hatshepsut')],
  }),
  add('medinet-habu', '메디나트 하부', 'Medinet Habu', '룩소르', '유적', 'temple', 25.719722, 32.600833, {
    summary: '람세스 3세의 장제전이에요. 깊게 새긴 벽 조각과 천장에 남은 색이 볼거리예요.',
    tips: ['큰 신전인데도 비교적 조용해요. 서안 일정 끝에 넣으면 여유 있게 봐요.', '여행 안내 글에는 220파운드로도 나와요.'],
    hours: '매일 06:00~17:00', price: egp(230), minutes: 75,
    sources: [ministry('en/monuments/the-temple-of-medinet-habu'), wiki('Medinet_Habu')],
  }),
  add('ramesseum', '라메세움', 'Ramesseum', '룩소르', '유적', 'temple', 25.727778, 32.610556, {
    summary: '람세스 2세의 장제전이에요. 쓰러져 부서진 거대한 석상이 그대로 남아 있어요.',
    tips: ['메디나트 하부, 멤논의 거상과 가까워 함께 돌기 좋아요.'],
    hours: '매일 06:00~17:00', price: egp(220), minutes: 50,
    sources: [ministry('en/monuments/the-ramesseum-the-temple-of-ramses-ii'), wiki('Ramesseum')],
  }),
  add('deir-el-medina', '데이르 엘메디나', 'Deir el-Medina', '룩소르', '유적', 'tomb', 25.7283, 32.6014, {
    summary: '왕의 무덤을 만든 장인들이 살던 마을이에요. 그들이 자기 무덤에 그린 그림이 선명해요.',
    tips: ['무덤 입구가 낮고 계단이 가팔라요.', '일부 무덤은 표를 따로 산다고 해요. 매표소에서 열린 곳을 물어보세요.'],
    hours: '매일 06:00~17:00', price: egp(220), official: false, minutes: 60,
    sources: [FEES, wiki('Deir_el-Medina')],
  }),
  add('memnon', '멤논의 거상', 'Colossi of Memnon', '룩소르', '유적', 'statue', 25.720556, 32.610556, {
    summary: '아멘호테프 3세의 신전 앞을 지키던 두 개의 거대한 앉은 석상이에요.',
    tips: ['길가에 있어 서안으로 들어가거나 나오는 길에 잠깐 서면 돼요.'],
    minutes: 15, sources: [wiki('Colossi_of_Memnon')],
  }),
  // ── 아스완 ──
  add('philae', '필레 신전', 'Philae Temple', '아스완', '유적', 'boat', 24.025255, 32.884189, {
    summary: '이시스 여신을 모신 섬 신전이에요. 댐 때문에 물에 잠기게 되자 옆 섬으로 옮겨 다시 세웠어요.',
    tips: ['섬이라 배를 타야 해요. 뱃삯은 표에 들어 있지 않으니 왕복 값과 기다리는 시간을 먼저 정하세요.', '16시에 닫아요. 늦은 오후에는 들어가지 못할 수 있어요.'],
    hours: '매일 07:00~16:00', price: egp(550), minutes: 120,
    sources: [ministry('archaeological-sites/philae/'), osm('Philae Temple, Aswan')],
  }),
  add('nubian-museum', '누비아 박물관', 'Nubia Museum', '아스완', '박물관', 'museum', 24.08, 32.889444, {
    summary: '댐으로 사라진 누비아 땅의 유물과 생활을 보여 주는 박물관이에요.',
    tips: ['표는 16:00까지, 목·금 저녁에는 20:00까지 팔아요.', '필레 신전이나 아부심벨에 가기 전에 보면 이해가 쉬워요.'],
    hours: '매일 09:00~17:00, 목·금 18:00~21:00 추가', price: egp(400), minutes: 90,
    sources: [ministry('en/museums/nubia-museum'), wiki('Nubian_Museum')],
  }),
  add('unfinished-obelisk', '미완성 오벨리스크', 'Unfinished Obelisk', '아스완', '유적', 'obelisk', 24.076889, 32.89545, {
    summary: '깎다가 금이 가서 채석장에 그대로 남은 거대한 오벨리스크예요. 만드는 방법을 짐작할 수 있어요.',
    tips: ['화강암 바닥이 햇빛을 되비춰요. 선글라스가 있으면 편해요.'],
    hours: '매일 07:00~16:00', price: egp(220), minutes: 40,
    sources: [ministry('monuments/the-unfinished-obelisk/'), wiki('Unfinished_obelisk')],
  }),
  add('high-dam', '아스완 하이댐', 'Aswan High Dam', '아스완', '전망·마을', 'dam', 23.970556, 32.877778, {
    summary: '나일강을 막아 나세르호를 만든 큰 댐이에요. 위에서 호수와 강을 함께 내려다봐요.',
    tips: ['중요 시설이에요. 군인이나 시설을 찍지 말고 촬영해도 되는 곳을 물어보세요.', '필레 신전과 같은 방향이라 한 번에 묶는 투어가 많아요.'],
    minutes: 30, sources: [wiki('Aswan_High_Dam')],
  }),
  add('nubian-village', '누비아 마을', 'Gharb Soheil', '아스완', '전망·마을', 'village', 24.057682, 32.860194, {
    summary: '나일강 서쪽의 알록달록한 마을, 가르브 소헤일이에요. 배를 타고 강 풍경을 보며 가요.',
    tips: ['배로 가면 왕복 값, 머무는 시간, 들르는 곳을 타기 전에 정하세요.', '집 안이나 학교 구경은 무료처럼 말해도 팁을 바라는 일이 많아요.', '악어나 낙타 체험은 권해도 내키지 않으면 거절해도 돼요.'],
    minutes: 150, sources: [{ label: '더 내셔널(2026년 12월 4일)', url: 'https://www.thenationalnews.com/travel/2026/12/04/a-voyage-into-nubian-life-along-the-nile-in-aswan/' }, osm('غرب سهيل')],
  }),
  add('kom-ombo', '콤옴보 신전', 'Temple of Kom Ombo', '아스완', '유적', 'temple', 24.451944, 32.928056, {
    summary: '악어 신 소베크와 매의 신 하로에리스를 함께 모신 쌍둥이 구조의 강가 신전이에요.',
    tips: ['악어 박물관까지 한 표로 봐요.', '아스완 시내에서 북쪽으로 40km쯤 떨어져 있어요. 룩소르로 오가는 길에 넣으세요.', '밤 9시까지 열어 저녁에도 볼 수 있어요.'],
    hours: '매일 07:00~21:00', price: egp(450), minutes: 75,
    sources: [ministry('monuments/kom-ombo-temple/'), wiki('Temple_of_Kom_Ombo')],
  }),
  add('edfu', '에드푸 신전', 'Temple of Edfu', '아스완', '유적', 'temple', 24.977778, 32.873333, {
    summary: '매의 신 호루스를 모신, 지붕까지 잘 남은 신전이에요. 입구의 매 석상이 유명해요.',
    tips: ['룩소르와 아스완 가운데쯤에 있어요. 이동하는 날 콤옴보와 묶으면 좋아요.', '공식 시간표에는 일·월·수·금이 05시부터로 적혀 있어요. 너무 이르게 가기 전에 확인하세요.'],
    hours: '매일 07:00~17:00', price: egp(550), minutes: 75,
    sources: [ministry('monuments/temple-of-edfu/'), wiki('Temple_of_Edfu')],
  }),
  // ── 아부심벨 ──
  add('abu-simbel', '아부심벨 신전', 'Abu Simbel Temples', '아부심벨', '유적', 'colossi', 22.336944, 31.625556, {
    summary: '바위산을 깎아 만든 람세스 2세의 대신전과 네페르타리의 소신전이에요. 호수에 잠기지 않게 통째로 옮겼어요.',
    tips: ['2026년 11월에 외국인 지방 부담금이 2파운드에서 70파운드로 오른다는 보도가 있었어요. 다른 안내에는 820~822파운드로 나오니 넉넉히 준비하세요.', '아스완에서 찻길로 약 280km, 한쪽에 3~4시간 걸려요. 새벽에 떠나는 투어가 많아요.', '경찰 차량과 함께 가야 하는지는 안내마다 달라요. 투어사나 숙소에 확인하세요.'],
    hours: '매일 06:00~17:00', price: egp(750), minutes: 120,
    sources: [ministry('archaeological-sites/abu-simbel/'), { label: '카이로신(지방 부담금 인상)', url: 'https://cairoscene.com/News/Local-Fee-for-Foreign-Visitors-to-Abu-Simbel-Temple-Rises-to-EGP-70' }, { label: '여행 안내 글(822파운드)', url: 'https://egypttoursinfo.com/egypt-monuments-opening-hours-ticket-prices/' }, wiki('Abu_Simbel')],
  }),
];
