// Words for /health. Numbers arrive through {placeholders}.
const en = {
  loading: 'Loading the public health data…', failed: 'The health data did not load. Reload the page.', sources: 'Sources', part: '{year}, to September', sourceHeads: ['Figure', 'What it counts', 'Who publishes it', 'Dataset'], province: 'Province', shops: 'Shops here', tested: 'Tested', positive: 'Positive', per1000: 'Positive per 1,000', perTested: 'Shops per 1,000 tests', orgs: 'Organisations', names: 'Some of them', certs: 'Certified providers', cases: 'New cases', year: 'Year',
  care: { rail: 'people entered HIV care in {year}', title: 'Bangkok and its neighbours carry most new HIV cases', body: 'People who began HIV care in {year}, by province. The newest national count published by province. A large number follows a large population: it is not a rate.', basis: 'Department of Disease Control, HIVhub' },
  tests: { rail: 'HIV tests recorded in 2025', title: '{positive} of {tested} HIV tests recorded in 2025 were positive', body: 'These are tests that clinics reported. A province with a low number may test less or report less, so this does not show where infection is.', basis: 'Ministry of Public Health lab returns' },
  gap: { rail: 'shops for every 1,000 HIV tests in {province}', title: 'Where shops advertise and testing is thin', body: 'Shops on this site for every 1,000 HIV tests recorded in the province. A high number is a reason to look at testing there. It says nothing about any shop.', none: 'Provinces with advertised shops, no registered organisation and no voluntary testing return: {list}.', basis: 'this directory, set beside 2025 lab returns' },
  help: { rail: 'organisations that help with HIV', title: 'Who to call: {orgs} organisations in {provinces} provinces', body: 'Community organisations registered with the Department of Disease Control for HIV work. For testing anywhere in Thailand, call the national hotline 1663.', basis: 'Department of Disease Control register, 2025' },
  certified: { rail: 'certified massage and spa providers', title: '{certified} providers are certified. This site lists {shops} that advertise.', body: 'The Department of Health Service Support certifies massage and spa providers. The two lists were not matched shop by shop, so a gap here is not a finding about any shop.', basis: 'Department of Health Service Support register, and this directory' },
  tax: { rail: 'excise paid by baths and massage parlours in {year}', title: 'Licensed baths and massage parlours paid ฿{amount} in excise in {year}', body: 'Only licensed bathing and massage premises pay this tax. Most shops on this site are ordinary massage shops and do not.', basis: 'Excise Department, dataset 03_1201' },
  screening: { rail: 'sex workers screened for STIs in Roi Et in {year}', title: 'Roi Et screened {workers} sex workers for STIs in {year}', body: 'One province publishes this by group. It counts people who came for screening, not people who were ill.', basis: 'Roi Et public health office, dataset sasuk01', msm: 'Men who have sex with men', tg: 'Transgender women', sw: 'Sex workers' },
  limits: { rail: 'What this data cannot say', title: 'What this data cannot say', lines: [
    'It cannot say that any shop or any worker is a health risk. Nothing here is measured at a shop.',
    'It cannot say whether workers or clients are more at risk. No open dataset counts infections among clients.',
    'Informal work can leave people without health checks or legal protection. Workers also have every reason to protect their health, and Thailand’s 100% condom programme worked because they did.',
    'Nobody should use adverts, photos or phone numbers to identify a person.',
  ] },
};
const th = {
  loading: 'กำลังโหลดข้อมูลสาธารณสุข…', failed: 'โหลดข้อมูลไม่สำเร็จ ลองโหลดหน้านี้ใหม่', sources: 'แหล่งข้อมูล', part: '{year} ถึงกันยายน', sourceHeads: ['ตัวเลข', 'นับอะไร', 'ผู้เผยแพร่', 'ชุดข้อมูล'], province: 'จังหวัด', shops: 'ร้านในเว็บนี้', tested: 'ตรวจ', positive: 'ผลบวก', per1000: 'ผลบวกต่อ 1,000', perTested: 'ร้านต่อการตรวจ 1,000 ครั้ง', orgs: 'องค์กร', names: 'ตัวอย่างองค์กร', certs: 'ผู้ได้รับการรับรอง', cases: 'รายใหม่', year: 'ปี',
  care: { rail: 'คนเริ่มรักษา HIV ในปี {year}', title: 'ผู้ติดเชื้อ HIV รายใหม่ส่วนใหญ่อยู่ในกรุงเทพฯ และจังหวัดใกล้เคียง', body: 'จำนวนคนที่เริ่มรับการรักษา HIV ในปี {year} แยกตามจังหวัด เป็นข้อมูลรายจังหวัดล่าสุดที่เผยแพร่ จังหวัดที่คนมากย่อมมีตัวเลขมาก จึงไม่ใช่อัตราการติดเชื้อ', basis: 'กรมควบคุมโรค HIVhub' },
  tests: { rail: 'การตรวจ HIV ที่บันทึกในปี 2568', title: 'ตรวจ HIV {tested} ครั้งในปี 2568 พบผลบวก {positive} ครั้ง', body: 'เป็นการตรวจที่สถานพยาบาลรายงาน จังหวัดที่ตัวเลขน้อยอาจตรวจน้อยหรือรายงานน้อย จึงบอกไม่ได้ว่าที่ไหนมีการติดเชื้อมาก', basis: 'รายงานห้องปฏิบัติการ กระทรวงสาธารณสุข ปี 2568' },
  gap: { rail: 'ร้านต่อการตรวจ HIV 1,000 ครั้งใน{province}', title: 'จังหวัดที่มีร้านลงประกาศ แต่ตรวจ HIV น้อย', body: 'จำนวนร้านในเว็บนี้ต่อการตรวจ HIV 1,000 ครั้งในจังหวัด ตัวเลขสูงคือเหตุผลให้ไปดูเรื่องการตรวจ ไม่ได้บอกอะไรเกี่ยวกับร้านใดร้านหนึ่ง', none: 'จังหวัดที่มีร้านลงประกาศ แต่ไม่มีองค์กรขึ้นทะเบียนและไม่มีรายงานการตรวจโดยสมัครใจ: {list}', basis: 'ไดเรกทอรีนี้ เทียบกับรายงานการตรวจปี 2568' },
  help: { rail: 'องค์กรที่ช่วยเรื่อง HIV', title: 'ติดต่อใครได้บ้าง: {orgs} องค์กรใน {provinces} จังหวัด', body: 'องค์กรชุมชนที่ขึ้นทะเบียนกับกรมควบคุมโรคเพื่อทำงานด้าน HIV หากต้องการตรวจ โทรสายด่วน 1663 ได้จากทุกจังหวัด', basis: 'ทะเบียนกรมควบคุมโรค ปี 2568' },
  certified: { rail: 'ผู้ให้บริการนวดและสปาที่ได้รับการรับรอง', title: 'มีผู้ได้รับการรับรอง {certified} ราย ส่วนเว็บนี้มีร้านที่ลงประกาศ {shops} แห่ง', body: 'กรมสนับสนุนบริการสุขภาพเป็นผู้รับรองผู้ให้บริการนวดและสปา เราไม่ได้จับคู่รายชื่อทีละร้าน ช่องว่างนี้จึงไม่ใช่ข้อสรุปเกี่ยวกับร้านใด', basis: 'ทะเบียนกรมสนับสนุนบริการสุขภาพ และไดเรกทอรีนี้' },
  tax: { rail: 'ภาษีสรรพสามิตจากอาบน้ำและนวด ปี {year}', title: 'สถานอาบน้ำและนวดที่มีใบอนุญาตเสียภาษีสรรพสามิต {amount} บาทในปี {year}', body: 'เฉพาะสถานอาบน้ำหรืออบตัวและนวดที่มีใบอนุญาตเท่านั้นที่เสียภาษีนี้ ร้านส่วนใหญ่ในเว็บนี้เป็นร้านนวดทั่วไปและไม่ต้องเสีย', basis: 'กรมสรรพสามิต ชุดข้อมูล 03_1201' },
  screening: { rail: 'พนักงานบริการที่ตรวจคัดกรองโรคติดต่อทางเพศในร้อยเอ็ด ปี {year}', title: 'ร้อยเอ็ดตรวจคัดกรองพนักงานบริการ {workers} คนในปี {year}', body: 'มีเพียงจังหวัดเดียวที่เผยแพร่ข้อมูลแยกกลุ่ม ตัวเลขนับคนที่มาตรวจ ไม่ใช่คนที่ป่วย', basis: 'สำนักงานสาธารณสุขจังหวัดร้อยเอ็ด ชุดข้อมูล sasuk01', msm: 'ชายที่มีเพศสัมพันธ์กับชาย', tg: 'หญิงข้ามเพศ', sw: 'พนักงานบริการ' },
  limits: { rail: 'สิ่งที่ข้อมูลนี้บอกไม่ได้', title: 'สิ่งที่ข้อมูลนี้บอกไม่ได้', lines: [
    'บอกไม่ได้ว่าร้านใดหรือพนักงานคนใดเสี่ยงต่อสุขภาพ ไม่มีตัวเลขใดในหน้านี้วัดที่ร้าน',
    'บอกไม่ได้ว่าพนักงานหรือลูกค้าเสี่ยงกว่ากัน ไม่มีข้อมูลเปิดชุดใดนับการติดเชื้อในกลุ่มลูกค้า',
    'งานนอกระบบอาจทำให้คนเข้าไม่ถึงการตรวจสุขภาพและการคุ้มครองทางกฎหมาย ขณะเดียวกันพนักงานก็มีเหตุผลเต็มที่ที่จะดูแลสุขภาพตัวเอง โครงการถุงยางอนามัย 100% ของไทยสำเร็จได้เพราะพวกเขา',
    'ไม่ควรใช้ประกาศ รูป หรือเบอร์โทรเพื่อระบุตัวบุคคล',
  ] },
};
const zh = {
  loading: '正在加载公共卫生数据…', failed: '数据加载失败，请刷新页面。', sources: '来源', part: '{year}（截至 9 月）', sourceHeads: ['数字', '统计内容', '发布机构', '数据集'], province: '府', shops: '本站店铺', tested: '检测', positive: '阳性', per1000: '每千次阳性', perTested: '每千次检测对应店铺', orgs: '机构', names: '部分机构', certs: '获认证者', cases: '新增', year: '年份',
  care: { rail: '人于 {year} 年开始 HIV 治疗', title: '新增 HIV 病例主要集中在曼谷及周边', body: '{year} 年开始接受 HIV 治疗的人数，按府统计，是目前公布的最新分府数据。人口多的府数字自然大，这不是感染率。', basis: '泰国疾病控制厅 HIVhub' },
  tests: { rail: '次 HIV 检测记录于 2025 年', title: '2025 年记录的 {tested} 次 HIV 检测中，{positive} 次呈阳性', body: '这些是医疗机构上报的检测。数字低的府可能检测少，也可能上报少，因此不能说明哪里感染更多。', basis: '泰国公共卫生部实验室上报数据' },
  gap: { rail: '家店对应{province}每 1,000 次 HIV 检测', title: '有店铺登广告而检测较少的地方', body: '各府每 1,000 次 HIV 检测对应的本站店铺数。数字高，说明应关注当地的检测服务，与任何一家店无关。', none: '有店铺登广告、但没有登记机构也没有自愿检测上报的府：{list}。', basis: '本站名录与 2025 年检测上报数据对照' },
  help: { rail: '家提供 HIV 帮助的机构', title: '可以联系谁：{provinces} 个府的 {orgs} 家机构', body: '在疾病控制厅登记、从事 HIV 工作的社区机构。在泰国任何地方需要检测，可拨打全国热线 1663。', basis: '疾病控制厅登记册，2025 年' },
  certified: { rail: '名获认证的按摩及水疗从业者', title: '获认证的有 {certified} 名，本站登广告的店有 {shops} 家', body: '按摩及水疗从业者由泰国卫生服务支持厅认证。两份名单没有逐店核对，因此差距不能说明任何一家店的情况。', basis: '卫生服务支持厅登记册与本站名录' },
  tax: { rail: '{year} 年洗浴按摩场所缴纳的消费税', title: '{year} 年持牌洗浴按摩场所缴纳消费税 {amount} 泰铢', body: '只有持牌的洗浴按摩场所缴纳此税。本站大多数店铺是普通按摩店，无需缴纳。', basis: '泰国消费税厅，数据集 03_1201' },
  screening: { rail: '名性工作者 {year} 年在黎逸府接受性病筛查', title: '{year} 年黎逸府为 {workers} 名性工作者做了性病筛查', body: '只有这一个府按人群公布数据。它统计的是前来筛查的人，不是患病的人。', basis: '黎逸府公共卫生办公室，数据集 sasuk01', msm: '男男性行为者', tg: '跨性别女性', sw: '性工作者' },
  limits: { rail: '这些数据不能说明什么', title: '这些数据不能说明什么', lines: [
    '不能说明任何店铺或任何从业者有健康风险。这里没有一个数字是在店里测得的。',
    '不能说明从业者和顾客谁的风险更高。没有公开数据统计顾客的感染情况。',
    '非正规就业可能使人缺少体检和法律保护。从业者同样有充分理由保护自己的健康，泰国的 100% 安全套计划正是因此成功。',
    '任何人都不应利用广告、照片或电话号码去识别个人。',
  ] },
};
export const healthText = { en, th, zh, ko: en };
