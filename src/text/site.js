// Every word of the shell, the shop list and the photo sheet.
// Findings: insightsText.js. Health: health.js. Long reads are English only.
export const LANGUAGES = [['en', 'English'], ['th', 'ไทย'], ['zh', '中文'], ['ko', '한국어']];

const en = {
  essays: { title: 'Essays', figures: 'Figures', share: 'Share', copied: 'Link copied' },
  nav: { places: 'Places', photos: 'Photos', findings: 'Findings', health: 'Health', about: 'About' },
  skip: 'Skip to content', language: 'Language', dark: 'Dark colours', light: 'Light colours',
  loading: 'Loading…', failed: 'The shop list did not load. Check your connection and reload the page.', reload: 'Reload',
  search: 'Shop, district or phone', clear: 'Clear', openNow: 'Open now', nearMe: 'Near me', allAreas: 'All areas',
  shops: '{n} shops', oneShop: '1 shop', none: 'No shop matches.', reset: 'Show all shops',
  quiet: 'No recent advert', quietHead: 'No advert for over 60 days ({n})', quietNote: 'No advert for over 60 days. Call before you go.', finding: 'Finding you…', nearOn: 'Nearest first, from where you are.', nearStop: 'Clear location', nearFailed: 'Could not find where you are. Try again.',
  nearDenied: 'Your browser did not share your location.', nothingNear: 'No shop within {km} km of you. The nearest is {nearest} km away.',
  onMap: '{n} on the map', listOnly: 'List only', showMap: 'Show map', lost: 'That page does not exist. Here are the shops.', lastAdvert: 'last advert {when}', group: '{n} shops here. Press to zoom in.', legendGroup: 'Several shops',
  open: 'Open', openUntil: 'Open until {time}', allDay: 'Open 24 hours', opens: 'Opens {time}', noHours: 'Hours not given',
  noName: 'Shop without a name', noAddress: 'no exact address',
  back: 'All shops', call: 'Call', line: 'LINE', telegram: 'Telegram', directions: 'Directions', googleMaps: 'Google Maps',
  address: 'Address', hours: 'Hours', price: 'Price', phone: 'Phone', adverts: 'Adverts', since: 'First seen',
  exact: 'The pin is the place the shop’s own Google Maps link opens.',
  area: 'The adverts name only the area, so the circle marks {area}, not the door. Ask the shop for the address.',
  nowhere: 'The adverts do not give an exact address, so this shop has no pin. Ask the shop where it is.',
  askPrice: 'No price in the advert text. Check the photos or ask.', week: '{posts} in 7 days, latest {when}', latest: 'Latest {when}',
  photosHidden: 'Photos are left out because this shop’s adverts were flagged as explicit.', noPhotos: 'No photos posted.',
  photoOf: 'Photo {i} of {n}, {name}', close: 'Close', previous: 'Previous', next: 'Next',
  map: 'Map of the shops', mapLegend: 'Map key', legendOpen: 'Open now', legendShut: 'Closed or not confirmed', legendArea: 'Area only', layers: 'Layers', satellite: 'Satellite', street: 'Streets',
  overlay: { longdo: 'Longdo directory', air: 'Air quality', rain: 'Rain', hiv: 'New HIV cases by province' }, layerFailed: 'This layer did not load.',
  updated: 'Newest advert {when}',
  allPhotos: 'All shops', photoCount: '{n} photos', onePhoto: '1 photo', page: 'Page {i} of {n}', seeShop: 'Open shop page',
  photoNote: 'Repeats of the same photo are left out.',
  notFound: 'This shop is no longer listed.',
};

const th = {
  essays: { title: 'บทความ', figures: 'ตัวเลข', share: 'แชร์', copied: 'คัดลอกลิงก์แล้ว' },
  nav: { places: 'ร้าน', photos: 'รูป', findings: 'ข้อมูล', health: 'สุขภาพ', about: 'เกี่ยวกับ' },
  skip: 'ข้ามไปที่เนื้อหา', language: 'ภาษา', dark: 'สีเข้ม', light: 'สีสว่าง',
  loading: 'กำลังโหลด…', failed: 'โหลดรายชื่อร้านไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วโหลดหน้านี้ใหม่', reload: 'โหลดใหม่',
  search: 'ชื่อร้าน เขต หรือเบอร์โทร', clear: 'ล้าง', openNow: 'เปิดอยู่', nearMe: 'ใกล้ฉัน', allAreas: 'ทุกพื้นที่',
  shops: '{n} ร้าน', oneShop: '1 ร้าน', none: 'ไม่พบร้านที่ตรงกัน', reset: 'แสดงทุกร้าน',
  quiet: 'ไม่มีประกาศล่าสุด', quietHead: 'ไม่มีประกาศมานานกว่า 60 วัน ({n})', quietNote: 'ไม่มีประกาศมานานกว่า 60 วัน ควรโทรก่อนไป', finding: 'กำลังหาตำแหน่ง…', nearOn: 'เรียงจากร้านที่ใกล้คุณที่สุด', nearStop: 'ล้างตำแหน่ง', nearFailed: 'หาตำแหน่งของคุณไม่พบ ลองอีกครั้ง',
  nearDenied: 'เบราว์เซอร์ไม่ได้ส่งตำแหน่งของคุณ', nothingNear: 'ไม่มีร้านในระยะ {km} กม. ร้านที่ใกล้ที่สุดอยู่ห่าง {nearest} กม.',
  onMap: 'อยู่บนแผนที่ {n} ร้าน', listOnly: 'ดูเฉพาะรายชื่อ', showMap: 'แสดงแผนที่', lost: 'ไม่มีหน้านี้ ด้านล่างคือรายชื่อร้าน', lastAdvert: 'ประกาศล่าสุด {when}', group: 'มี {n} ร้านตรงนี้ กดเพื่อขยาย', legendGroup: 'หลายร้าน',
  open: 'เปิด', openUntil: 'เปิดถึง {time}', allDay: 'เปิด 24 ชั่วโมง', opens: 'เปิด {time}', noHours: 'ไม่ได้บอกเวลา',
  noName: 'ร้านที่ไม่ได้บอกชื่อ', noAddress: 'ไม่มีที่อยู่แน่ชัด',
  back: 'ทุกร้าน', call: 'โทร', line: 'LINE', telegram: 'Telegram', directions: 'นำทาง', googleMaps: 'Google Maps',
  address: 'ที่อยู่', hours: 'เวลา', price: 'ราคา', phone: 'โทรศัพท์', adverts: 'ประกาศ', since: 'พบครั้งแรก',
  exact: 'หมุดอยู่ตรงจุดที่ลิงก์ Google Maps ของร้านเปิดไป',
  area: 'ประกาศบอกแค่ย่าน วงกลมจึงหมายถึง{area} ไม่ใช่หน้าร้าน โปรดถามที่อยู่จากร้าน',
  nowhere: 'ประกาศไม่ได้บอกที่อยู่แน่ชัด ร้านนี้จึงไม่มีหมุด โปรดถามร้าน',
  askPrice: 'ไม่มีราคาในข้อความประกาศ ลองดูในรูปหรือถามร้าน', week: '{posts} ครั้งใน 7 วัน ล่าสุด {when}', latest: 'ล่าสุด {when}',
  photosHidden: 'ไม่แสดงรูป เพราะประกาศของร้านนี้ถูกระบุว่าไม่เหมาะสม', noPhotos: 'ไม่มีรูป',
  photoOf: 'รูปที่ {i} จาก {n} ของ {name}', close: 'ปิด', previous: 'ก่อนหน้า', next: 'ถัดไป',
  map: 'แผนที่ร้าน', mapLegend: 'คำอธิบายแผนที่', legendOpen: 'เปิดอยู่', legendShut: 'ปิดหรือยังไม่ยืนยัน', legendArea: 'รู้แค่ย่าน', layers: 'ชั้นข้อมูล', satellite: 'ดาวเทียม', street: 'ถนน',
  overlay: { longdo: 'รายชื่อจาก Longdo', air: 'คุณภาพอากาศ', rain: 'ฝน', hiv: 'ผู้ติดเชื้อ HIV รายใหม่ รายจังหวัด' }, layerFailed: 'โหลดชั้นข้อมูลนี้ไม่สำเร็จ',
  updated: 'ประกาศล่าสุด {when}',
  allPhotos: 'ทุกร้าน', photoCount: '{n} รูป', onePhoto: '1 รูป', page: 'หน้า {i} จาก {n}', seeShop: 'เปิดหน้าร้าน',
  photoNote: 'ไม่แสดงรูปที่โพสต์ซ้ำ',
  notFound: 'ร้านนี้ไม่อยู่ในรายชื่อแล้ว',
};

const zh = {
  essays: { title: '文章', figures: '数字', share: '分享', copied: '链接已复制' },
  nav: { places: '店铺', photos: '照片', findings: '数据', health: '健康', about: '关于' },
  skip: '跳到正文', language: '语言', dark: '深色', light: '浅色',
  loading: '加载中…', failed: '店铺列表加载失败。请检查网络后刷新页面。', reload: '刷新',
  search: '店名、区或电话', clear: '清除', openNow: '营业中', nearMe: '我附近', allAreas: '所有地区',
  shops: '{n} 家店', oneShop: '1 家店', none: '没有符合的店铺。', reset: '显示全部店铺',
  quiet: '近期无广告', quietHead: '超过 60 天没有广告（{n}）', quietNote: '超过 60 天没有广告，去之前请先打电话。', finding: '正在定位…', nearOn: '按离你由近到远排列。', nearStop: '清除位置', nearFailed: '没能找到你的位置，请再试一次。',
  nearDenied: '浏览器没有提供你的位置。', nothingNear: '你周围 {km} 公里内没有店铺，最近的一家在 {nearest} 公里外。',
  onMap: '地图上 {n} 家', listOnly: '只看列表', showMap: '显示地图', lost: '没有这个页面。以下是店铺列表。', lastAdvert: '最近广告 {when}', group: '此处有 {n} 家店，点按放大', legendGroup: '多家店',
  open: '营业中', openUntil: '营业至 {time}', allDay: '24 小时营业', opens: '{time} 开门', noHours: '未说明营业时间',
  noName: '未署名的店', noAddress: '无确切地址',
  back: '全部店铺', call: '致电', line: 'LINE', telegram: 'Telegram', directions: '路线', googleMaps: 'Google 地图',
  address: '地址', hours: '时间', price: '价格', phone: '电话', adverts: '广告', since: '首次出现',
  exact: '图钉就是该店自己的 Google 地图链接所指的位置。',
  area: '广告只写了大致区域，圆圈表示 {area}，不是店门。请向店家询问地址。',
  nowhere: '广告没有写确切地址，所以这家店没有图钉。请向店家询问。',
  askPrice: '广告文字中没有价格，可查看照片或询问店家。', week: '7 天内 {posts} 条，最近 {when}', latest: '最近 {when}',
  photosHidden: '这家店的广告被标记为露骨内容，因此不显示照片。', noPhotos: '没有照片。',
  photoOf: '{name}，第 {i} 张，共 {n} 张', close: '关闭', previous: '上一页', next: '下一页',
  map: '店铺地图', mapLegend: '图例', legendOpen: '营业中', legendShut: '已打烊或未确认', legendArea: '仅知区域', layers: '图层', satellite: '卫星图', street: '街道图',
  overlay: { longdo: 'Longdo 名录', air: '空气质量', rain: '降雨', hiv: '各府新增 HIV 病例' }, layerFailed: '此图层加载失败。',
  updated: '最新广告 {when}',
  allPhotos: '全部店铺', photoCount: '{n} 张照片', onePhoto: '1 张照片', page: '第 {i} 页，共 {n} 页', seeShop: '打开店铺页面',
  photoNote: '重复发布的同一张照片不再显示。',
  notFound: '这家店已不在列表中。',
};

const ko = {
  essays: { title: '에세이', figures: '수치', share: '공유', copied: '링크를 복사했습니다' },
  nav: { places: '업소', photos: '사진', findings: '통계', health: '건강', about: '소개' },
  skip: '본문으로 건너뛰기', language: '언어', dark: '어두운 색', light: '밝은 색',
  loading: '불러오는 중…', failed: '업소 목록을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.', reload: '새로고침',
  search: '업소, 지역 또는 전화번호', clear: '지우기', openNow: '영업 중', nearMe: '내 주변', allAreas: '모든 지역',
  shops: '업소 {n}곳', oneShop: '업소 1곳', none: '조건에 맞는 업소가 없습니다.', reset: '모든 업소 보기',
  quiet: '최근 광고 없음', quietHead: '60일 넘게 광고 없음 ({n})', quietNote: '60일 넘게 광고가 없습니다. 가기 전에 전화하세요.', finding: '위치 확인 중…', nearOn: '가까운 곳부터 보여 줍니다.', nearStop: '위치 지우기', nearFailed: '위치를 찾지 못했습니다. 다시 시도하세요.',
  nearDenied: '브라우저가 위치를 제공하지 않았습니다.', nothingNear: '{km}km 안에 업소가 없습니다. 가장 가까운 곳은 {nearest}km 떨어져 있습니다.',
  onMap: '지도에 {n}곳', listOnly: '목록만 보기', showMap: '지도 보기', lost: '없는 페이지입니다. 업소 목록을 보여 드립니다.', lastAdvert: '최근 광고 {when}', group: '업소 {n}곳. 누르면 확대됩니다.', legendGroup: '여러 업소',
  open: '영업 중', openUntil: '{time}까지 영업', allDay: '24시간 영업', opens: '{time}에 열림', noHours: '영업시간 미기재',
  noName: '이름 없는 업소', noAddress: '정확한 주소 없음',
  back: '모든 업소', call: '전화', line: 'LINE', telegram: 'Telegram', directions: '길찾기', googleMaps: 'Google 지도',
  address: '주소', hours: '시간', price: '가격', phone: '전화', adverts: '광고', since: '처음 확인',
  exact: '핀은 업소가 올린 Google 지도 링크가 가리키는 위치입니다.',
  area: '광고에 대략적인 지역만 있어 원은 {area}을(를) 뜻하며 업소 위치가 아닙니다. 주소는 업소에 문의하세요.',
  nowhere: '광고에 정확한 주소가 없어 핀을 표시하지 않았습니다. 업소에 문의하세요.',
  askPrice: '광고 글에 가격이 없습니다. 사진을 보거나 문의하세요.', week: '7일간 {posts}건, 최근 {when}', latest: '최근 {when}',
  photosHidden: '이 업소의 광고가 노골적인 내용으로 표시되어 사진을 뺐습니다.', noPhotos: '사진이 없습니다.',
  photoOf: '{name} 사진 {i}/{n}', close: '닫기', previous: '이전', next: '다음',
  map: '업소 지도', mapLegend: '지도 범례', legendOpen: '영업 중', legendShut: '영업 종료 또는 미확인', legendArea: '지역만 확인', layers: '레이어', satellite: '위성', street: '도로',
  overlay: { longdo: 'Longdo 목록', air: '대기질', rain: '강우', hiv: '주별 HIV 신규 사례' }, layerFailed: '이 레이어를 불러오지 못했습니다.',
  updated: '최신 광고 {when}',
  allPhotos: '모든 업소', photoCount: '사진 {n}장', onePhoto: '사진 1장', page: '{n}쪽 중 {i}쪽', seeShop: '업소 페이지 열기',
  photoNote: '반복해서 올라온 같은 사진은 뺐습니다.',
  notFound: '더 이상 목록에 없는 업소입니다.',
};

export const siteText = { en, th, zh, ko };
export const fill = (template, values = {}) => String(template).replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);

export function hoursText(hours, text) {
  if (hours.state === 'unknown') return text.noHours;
  if (hours.state === 'quiet') return text.quiet;
  if (hours.allDay) return text.allDay;
  if (hours.state === 'open') return fill(text.openUntil, { time: hours.at });
  return fill(text.opens, { time: hours.at });
}
