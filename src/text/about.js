// Words for /about. The long papers are in English; this page is not.
const en = {
  docs: {
    how: ['How this site works', 'Where the shops, pins and photos come from'],
    methodology: ['Methodology', 'Working paper, March 2026'], paper: ['The Anxiety Economy', 'Working paper on the market in these posts'],
    sociology: ['Field notes', 'Notes behind The Anxiety Economy'], matching: ['How the channels match people', 'Paper on supply, demand and trust'],
  },
  english: '', loading: 'Loading…',
  older: 'Written in the first half of 2026. Its counts, and what it says about the servers, describe the system at that time.',
  how: [
    ['What this is', 'A directory of massage and spa shops in Thailand, built from the adverts they post in public Telegram channels. It is a research project. It takes no bookings, earns no commission and does not rate shops.'],
    ['Where the information comes from', 'One computer that is always on reads twelve channels and keeps every message before it decides anything. A shop is listed when an advert gives a way to reach it: a phone number, a LINE account or an address.'],
    ['Why there are fewer shops than posts', 'Shops repeat their adverts many times a day. {messages} stored messages come down to {shops} shops that can be reached. {active} of them advertised in the last 30 days of the data. Posts with the same phone number, or the same door, count as one shop. Branches at different addresses stay separate.'],
    ['How a shop gets its pin', 'Most adverts include a Google Maps link. The pin is the place that link opens, and the shop page shows the address Google gives for it. {door} shops are placed this way. Where an advert names only an area, the map draws a circle. Where it names only a province, the shop has no pin.'],
    ['How photos are handled', 'The archive stores each picture file once, however often it is posted. If a shop’s adverts are flagged as explicit, none of its photos are published here.'],
    ['What we have not checked', 'Nobody has visited these shops for this site. Hours, prices and addresses are what the shops say. Phone before you travel.'],
  ],
};
const th = {
  docs: {
    how: ['เว็บนี้ทำงานอย่างไร', 'ร้าน หมุด และรูปมาจากไหน'],
    methodology: ['Methodology', 'บทความวิจัย มีนาคม 2569'], paper: ['The Anxiety Economy', 'บทความว่าด้วยตลาดในประกาศเหล่านี้'],
    sociology: ['Field notes', 'บันทึกประกอบ The Anxiety Economy'], matching: ['How the channels match people', 'บทความเรื่องผู้ขาย ผู้ซื้อ และความไว้วางใจ'],
  },
  english: 'เอกสารนี้มีเฉพาะภาษาอังกฤษ', loading: 'กำลังโหลด…',
  older: 'เขียนในครึ่งแรกของปี 2569 ตัวเลขและคำอธิบายเรื่องเซิร์ฟเวอร์เป็นของระบบในเวลานั้น',
  how: [
    ['เว็บนี้คืออะไร', 'รายชื่อร้านนวดและสปาในประเทศไทย รวบรวมจากประกาศที่ร้านโพสต์ในช่อง Telegram สาธารณะ เป็นงานวิจัย ไม่รับจอง ไม่เก็บค่านายหน้า และไม่ให้คะแนนร้าน'],
    ['ข้อมูลมาจากไหน', 'คอมพิวเตอร์เครื่องหนึ่งที่เปิดไว้ตลอดอ่านสิบสองช่อง และเก็บทุกข้อความไว้ก่อนคัดกรอง ร้านจะขึ้นรายชื่อเมื่อประกาศบอกวิธีติดต่อ คือเบอร์โทร LINE หรือที่อยู่'],
    ['ทำไมจำนวนร้านจึงน้อยกว่าจำนวนโพสต์', 'ร้านลงประกาศซ้ำวันละหลายครั้ง ข้อความที่เก็บไว้ {messages} ข้อความจึงเหลือร้านที่ติดต่อได้ {shops} ร้าน ในจำนวนนี้ {active} ร้านลงประกาศใน 30 วันล่าสุดของข้อมูล โพสต์ที่ใช้เบอร์เดียวกันหรืออยู่ที่เดียวกันนับเป็นร้านเดียว ส่วนสาขาที่อยู่คนละที่จะแยกกัน'],
    ['หมุดของร้านมาจากไหน', 'ประกาศส่วนใหญ่มีลิงก์ Google Maps หมุดคือจุดที่ลิงก์นั้นเปิดไป และหน้าร้านแสดงที่อยู่ตามที่ Google ให้ไว้ มี {door} ร้านที่ปักหมุดด้วยวิธีนี้ ถ้าประกาศบอกแค่ย่าน แผนที่จะแสดงเป็นวงกลม ถ้าบอกแค่จังหวัด ร้านจะไม่มีหมุด'],
    ['เราจัดการรูปอย่างไร', 'คลังเก็บแต่ละรูปครั้งเดียว ไม่ว่าจะถูกโพสต์กี่ครั้ง ถ้าประกาศของร้านถูกระบุว่าไม่เหมาะสม เว็บนี้จะไม่เผยแพร่รูปของร้านนั้น'],
    ['สิ่งที่เรายังไม่ได้ตรวจ', 'ไม่มีใครไปที่ร้านเพื่อตรวจข้อมูลให้เว็บนี้ เวลา ราคา และที่อยู่เป็นสิ่งที่ร้านบอกเอง โปรดโทรถามก่อนเดินทาง'],
  ],
};
const zh = {
  docs: {
    how: ['本站如何运作', '店铺、图钉和照片从何而来'],
    methodology: ['Methodology', '工作论文，2026 年 3 月'], paper: ['The Anxiety Economy', '关于这些广告背后市场的工作论文'],
    sociology: ['Field notes', 'The Anxiety Economy 的田野笔记'], matching: ['How the channels match people', '关于供给、需求与信任的论文'],
  },
  english: '本文只有英文版。', loading: '加载中…',
  older: '写于 2026 年上半年。文中的数字和对服务器的描述，均为当时的情况。',
  how: [
    ['这是什么', '泰国按摩和水疗店的名录，内容来自店家在公开 Telegram 频道发布的广告。这是一个研究项目，不接受预订，不收佣金，也不给店铺打分。'],
    ['信息从哪里来', '一台全天运行的电脑读取十二个频道，先保存每一条消息，再作筛选。广告中有联系方式的店才会列出：电话、LINE 或地址。'],
    ['为什么店铺比帖子少得多', '店家每天多次重复发布广告。保存的 {messages} 条消息，归并后是 {shops} 家能联系到的店，其中 {active} 家在数据最后 30 天内登过广告。电话相同或地点相同的帖子算作一家店，地址不同的分店分别列出。'],
    ['图钉如何确定', '多数广告附有 Google 地图链接。图钉就是链接所指的位置，店铺页面显示 Google 给出的地址。有 {door} 家店用这种方式定位。广告只写了区域的，地图画一个圆圈；只写了府的，没有图钉。'],
    ['照片如何处理', '每张照片在档案中只保存一次，不论发布过多少次。如果某家店的广告被标记为露骨内容，本站不发布该店的任何照片。'],
    ['我们没有核实什么', '没有人为本站实地走访过这些店。时间、价格和地址都是店家自己写的。出发前请先致电。'],
  ],
};
export const aboutText = { en, th, zh, ko: en };
