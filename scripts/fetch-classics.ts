import type { ArticleItem } from '../src/engine/types.ts'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { Converter } from 'opencc-js'

interface ClassicSpec {
  id: string
  wikiTitle: string
  title: string
  author: string
  category: '近现代散文' | '近现代小说' | '经典古诗' | '古文名篇'
}

const CLASSIC_SPECS: ClassicSpec[] = [
  // 近现代散文
  {
    id: 'modern-prose-beiying',
    wikiTitle: '背影',
    title: '背影',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-chun',
    wikiTitle: '春 (朱自清)',
    title: '春',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-hetang',
    wikiTitle: '荷塘月色',
    title: '荷塘月色',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-congcong',
    wikiTitle: '匆匆',
    title: '匆匆',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-baicaoyuan',
    wikiTitle: '從百草園到三味書屋',
    title: '从百草园到三味书屋',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-tengye',
    wikiTitle: '藤野先生',
    title: '藤野先生',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-achang',
    wikiTitle: '阿長與《山海經》',
    title: '阿长与《山海经》',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-qiuye',
    wikiTitle: '秋夜 (魯迅)',
    title: '秋夜',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-xue',
    wikiTitle: '雪 (鲁迅)',
    title: '雪',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-chunjie',
    wikiTitle: '北京的春節',
    title: '北京的春节',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-mao',
    wikiTitle: '貓 (老舍)',
    title: '猫',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-muji',
    wikiTitle: '母雞',
    title: '母鸡',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-baotuquan',
    wikiTitle: '趵突泉的欣賞',
    title: '趵突泉的欣赏',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-luohuasheng',
    wikiTitle: '落花生 (許地山)',
    title: '落花生',
    author: '许地山',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-shaonian',
    wikiTitle: '少年中國說',
    title: '少年中国说',
    author: '梁启超',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-jingye',
    wikiTitle: '敬業與樂業',
    title: '敬业与乐业',
    author: '梁启超',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-muqin',
    wikiTitle: '我的母親 (胡適)',
    title: '我的母亲',
    author: '胡适',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-yuqishu',
    wikiTitle: '與妻書',
    title: '与妻书',
    author: '林觉民',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-kangqiao',
    wikiTitle: '再別康橋',
    title: '再别康桥',
    author: '徐志摩',
    category: '近现代散文',
  },

  // 近现代散文（追加）
  {
    id: 'modern-prose-ershisixiao',
    wikiTitle: '二十四孝圖',
    title: '二十四孝图',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-wuchanghui',
    wikiTitle: '五猖會',
    title: '五猖会',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-fanainong',
    wikiTitle: '范愛農',
    title: '范爱农',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-liuhezhen',
    wikiTitle: '紀念劉和珍君',
    title: '纪念刘和珍君',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-welewangque',
    wikiTitle: '為了忘卻的記念',
    title: '为了忘却的记念',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-fengzheng',
    wikiTitle: '風箏',
    title: '风筝',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-haodegushi',
    wikiTitle: '好的故事',
    title: '好的故事',
    author: '鲁迅',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-qinhuaihe',
    wikiTitle: '槳聲燈影裏的秦淮河',
    title: '桨声灯影里的秦淮河',
    author: '朱自清',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-xiangbeiping',
    wikiTitle: '想北平',
    title: '想北平',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-yanghua',
    wikiTitle: '養花',
    title: '养花',
    author: '老舍',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-kangqiaoknown',
    wikiTitle: '我所知道的康橋',
    title: '我所知道的康桥',
    author: '徐志摩',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-feilengcui',
    wikiTitle: '翡冷翠山居閒話',
    title: '翡冷翠山居闲话',
    author: '徐志摩',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-xiao',
    wikiTitle: '笑',
    title: '笑',
    author: '冰心',
    category: '近现代散文',
  },
  {
    id: 'modern-prose-beidayanshuo',
    wikiTitle: '就任北京大學校長之演說',
    title: '就任北京大学校长之演说',
    author: '蔡元培',
    category: '近现代散文',
  },

  // 近现代小说
  {
    id: 'modern-fiction-kongyiji',
    wikiTitle: '孔乙己',
    title: '孔乙己',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-guxiang',
    wikiTitle: '故鄉',
    title: '故乡',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-shexi',
    wikiTitle: '社戲',
    title: '社戏',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-kuangren',
    wikiTitle: '狂人日記',
    title: '狂人日记',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-yao',
    wikiTitle: '藥',
    title: '药',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-aq',
    wikiTitle: '阿Q正傳',
    title: '阿Q正传',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-zhufu',
    wikiTitle: '祝福',
    title: '祝福',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-yijianxiaoshi',
    wikiTitle: '一件小事',
    title: '一件小事',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-fengbo',
    wikiTitle: '風波',
    title: '风波',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-mingtian',
    wikiTitle: '明天',
    title: '明天',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-shangshi',
    wikiTitle: '傷逝',
    title: '伤逝',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-lihun',
    wikiTitle: '離婚',
    title: '离婚',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-zhujian',
    wikiTitle: '鑄劍',
    title: '铸剑',
    author: '鲁迅',
    category: '近现代小说',
  },
  {
    id: 'modern-fiction-chunfeng',
    wikiTitle: '春風沉醉的晚上',
    title: '春风沉醉的晚上',
    author: '郁达夫',
    category: '近现代小说',
  },

  // 经典古诗
  {
    id: 'poem-jiangjinjiu',
    wikiTitle: '將進酒 (李白)',
    title: '将进酒',
    author: '李白',
    category: '经典古诗',
  },
  {
    id: 'poem-shudaonan',
    wikiTitle: '蜀道難 (李白)',
    title: '蜀道难',
    author: '李白',
    category: '经典古诗',
  },
  {
    id: 'poem-maowu',
    wikiTitle: '茅屋為秋風所破歌',
    title: '茅屋为秋风所破歌',
    author: '杜甫',
    category: '经典古诗',
  },
  {
    id: 'poem-chunjiang',
    wikiTitle: '春江花月夜 (張若虛)',
    title: '春江花月夜',
    author: '张若虚',
    category: '经典古诗',
  },
  {
    id: 'poem-pipaxing',
    wikiTitle: '琵琶行',
    title: '琵琶行',
    author: '白居易',
    category: '经典古诗',
  },
  {
    id: 'poem-shuidiaogetou',
    wikiTitle: '水調歌頭 (明月幾時有)',
    title: '水调歌头·明月几时有',
    author: '苏轼',
    category: '经典古诗',
  },
  {
    id: 'poem-niannujiao',
    wikiTitle: '念奴嬌 (蘇軾)',
    title: '念奴娇·赤壁怀古',
    author: '苏轼',
    category: '经典古诗',
  },
  {
    id: 'poem-manjianghong',
    wikiTitle: '滿江紅 (怒髮衝冠)',
    title: '满江红·怒发冲冠',
    author: '岳飞',
    category: '经典古诗',
  },
  {
    id: 'poem-shengshengman',
    wikiTitle: '聲聲慢 (李清照)',
    title: '声声慢·寻寻觅觅',
    author: '李清照',
    category: '经典古诗',
  },
  {
    id: 'poem-yumeiren',
    wikiTitle: '虞美人 (春花秋月何時了)',
    title: '虞美人·春花秋月何时了',
    author: '李煜',
    category: '经典古诗',
  },
  {
    id: 'poem-changhenge',
    wikiTitle: '長恨歌',
    title: '长恨歌',
    author: '白居易',
    category: '经典古诗',
  },
  {
    id: 'poem-mulanshi',
    wikiTitle: '木蘭詩',
    title: '木兰诗',
    author: '乐府',
    category: '经典古诗',
  },
  {
    id: 'poem-duangexing',
    wikiTitle: '短歌行',
    title: '短歌行',
    author: '曹操',
    category: '经典古诗',
  },
  {
    id: 'poem-guancanghai',
    wikiTitle: '觀滄海',
    title: '观沧海',
    author: '曹操',
    category: '经典古诗',
  },
  {
    id: 'poem-mengyoutianmu',
    wikiTitle: '夢遊天姥吟留別',
    title: '梦游天姥吟留别',
    author: '李白',
    category: '经典古诗',
  },
  {
    id: 'poem-denggao',
    wikiTitle: '登高',
    title: '登高',
    author: '杜甫',
    category: '经典古诗',
  },
  {
    id: 'poem-chunwang',
    wikiTitle: '春望',
    title: '春望',
    author: '杜甫',
    category: '经典古诗',
  },
  {
    id: 'poem-bingchexing',
    wikiTitle: '兵車行',
    title: '兵车行',
    author: '杜甫',
    category: '经典古诗',
  },
  {
    id: 'poem-shihaoli',
    wikiTitle: '石壕吏',
    title: '石壕吏',
    author: '杜甫',
    category: '经典古诗',
  },
  {
    id: 'poem-jinse',
    wikiTitle: '錦瑟',
    title: '锦瑟',
    author: '李商隐',
    category: '经典古诗',
  },
  {
    id: 'poem-dingfengbo',
    wikiTitle: '定風波 (莫聽穿林打葉聲)',
    title: '定风波·莫听穿林打叶声',
    author: '苏轼',
    category: '经典古诗',
  },
  {
    id: 'poem-qingyuan',
    wikiTitle: '青玉案 (辛棄疾)',
    title: '青玉案·元夕',
    author: '辛弃疾',
    category: '经典古诗',
  },
  {
    id: 'poem-yongyule',
    wikiTitle: '永遇樂 (辛棄疾)',
    title: '永遇乐·京口北固亭怀古',
    author: '辛弃疾',
    category: '经典古诗',
  },
  {
    id: 'poem-pozhenzi',
    wikiTitle: '破陣子 (辛棄疾)',
    title: '破阵子·为陈同甫赋壮词以寄之',
    author: '辛弃疾',
    category: '经典古诗',
  },
  {
    id: 'poem-yulinling',
    wikiTitle: '雨霖鈴 (柳永)',
    title: '雨霖铃·寒蝉凄切',
    author: '柳永',
    category: '经典古诗',
  },
  {
    id: 'poem-jianjia',
    wikiTitle: '詩經/蒹葭',
    title: '蒹葭',
    author: '诗经',
    category: '经典古诗',
  },
  {
    id: 'poem-taoyao',
    wikiTitle: '詩經/桃夭',
    title: '桃夭',
    author: '诗经',
    category: '经典古诗',
  },
  {
    id: 'poem-lisao',
    wikiTitle: '離騷',
    title: '离骚',
    author: '屈原',
    category: '经典古诗',
  },
  {
    id: 'poem-wangyue',
    wikiTitle: '望嶽 (岱宗夫如何)',
    title: '望岳',
    author: '杜甫',
    category: '经典古诗',
  },
  {
    id: 'poem-huanghelou',
    wikiTitle: '黃鶴樓',
    title: '黄鹤楼',
    author: '崔颢',
    category: '经典古诗',
  },
  {
    id: 'poem-lushan',
    wikiTitle: '望廬山瀑布',
    title: '望庐山瀑布',
    author: '李白',
    category: '经典古诗',
  },
  {
    id: 'poem-baidicheng',
    wikiTitle: '早發白帝城',
    title: '早发白帝城',
    author: '李白',
    category: '经典古诗',
  },
  {
    id: 'poem-taohuayuanshi',
    wikiTitle: '桃花源詩',
    title: '桃花源诗',
    author: '陶渊明',
    category: '经典古诗',
  },
  {
    id: 'poem-shuoshu',
    wikiTitle: '詩經/碩鼠',
    title: '硕鼠',
    author: '诗经',
    category: '经典古诗',
  },
  {
    id: 'poem-fatan',
    wikiTitle: '詩經/伐檀',
    title: '伐檀',
    author: '诗经',
    category: '经典古诗',
  },

  // 古文名篇
  {
    id: 'prose-classic-yueyang',
    wikiTitle: '岳陽樓記',
    title: '岳阳楼记',
    author: '范仲淹',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-zuiweng',
    wikiTitle: '醉翁亭記',
    title: '醉翁亭记',
    author: '欧阳修',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-taohua',
    wikiTitle: '桃花源記',
    title: '桃花源记',
    author: '陶渊明',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-loushi',
    wikiTitle: '陋室銘',
    title: '陋室铭',
    author: '刘禹锡',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-ailian',
    wikiTitle: '愛蓮說',
    title: '爱莲说',
    author: '周敦颐',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-chibi',
    wikiTitle: '前赤壁賦',
    title: '赤壁赋',
    author: '苏轼',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-lanting',
    wikiTitle: '蘭亭集序',
    title: '兰亭集序',
    author: '王羲之',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-chushi',
    wikiTitle: '出師表',
    title: '出师表',
    author: '诸葛亮',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-tengwang',
    wikiTitle: '滕王閣序',
    title: '滕王阁序',
    author: '王勃',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-shishuo',
    wikiTitle: '師說',
    title: '师说',
    author: '韩愈',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-mashuo',
    wikiTitle: '馬說',
    title: '马说',
    author: '韩愈',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-bushe',
    wikiTitle: '捕蛇者說',
    title: '捕蛇者说',
    author: '柳宗元',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-xiaoshitan',
    wikiTitle: '至小丘西小石潭記',
    title: '小石潭记',
    author: '柳宗元',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-epang',
    wikiTitle: '阿房宮賦',
    title: '阿房宫赋',
    author: '杜牧',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-liuguo',
    wikiTitle: '六國論',
    title: '六国论',
    author: '苏洵',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-baochan',
    wikiTitle: '遊褒禪山記',
    title: '游褒禅山记',
    author: '王安石',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-shangzhongyong',
    wikiTitle: '傷仲永',
    title: '伤仲永',
    author: '王安石',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-shizhong',
    wikiTitle: '石鐘山記',
    title: '石钟山记',
    author: '苏轼',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-chengtian',
    wikiTitle: '記承天寺夜遊',
    title: '记承天寺夜游',
    author: '苏轼',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-houchibi',
    wikiTitle: '後赤壁賦',
    title: '后赤壁赋',
    author: '苏轼',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-songdongyang',
    wikiTitle: '送東陽馬生序',
    title: '送东阳马生序',
    author: '宋濂',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-xiangji',
    wikiTitle: '項脊軒志',
    title: '项脊轩志',
    author: '归有光',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-hezhou',
    wikiTitle: '核舟記',
    title: '核舟记',
    author: '魏学洢',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-huxinting',
    wikiTitle: '湖心亭看雪',
    title: '湖心亭看雪',
    author: '张岱',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-caogui',
    wikiTitle: '曹劌論戰',
    title: '曹刿论战',
    author: '左传',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-zouji',
    wikiTitle: '鄒忌諷齊王納諫',
    title: '邹忌讽齐王纳谏',
    author: '战国策',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-chenqing',
    wikiTitle: '陳情表',
    title: '陈情表',
    author: '李密',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-guiqulai',
    wikiTitle: '歸去來兮辭',
    title: '归去来兮辞',
    author: '陶渊明',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-wuliu',
    wikiTitle: '五柳先生傳',
    title: '五柳先生传',
    author: '陶渊明',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-zhuyuansi',
    wikiTitle: '與朱元思書',
    title: '与朱元思书',
    author: '吴均',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-sanxia',
    wikiTitle: '三峽',
    title: '三峡',
    author: '郦道元',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-guoqin',
    wikiTitle: '過秦論',
    title: '过秦论',
    author: '贾谊',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-qiusheng',
    wikiTitle: '秋聲賦',
    title: '秋声赋',
    author: '欧阳修',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-shidexishan',
    wikiTitle: '始得西山宴遊記',
    title: '始得西山宴游记',
    author: '柳宗元',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-xiaoshicheng',
    wikiTitle: '小石城山記',
    title: '小石城山记',
    author: '柳宗元',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-yuxi',
    wikiTitle: '愚溪詩序',
    title: '愚溪诗序',
    author: '柳宗元',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-daxiezhongshu',
    wikiTitle: '答謝中書書',
    title: '答谢中书书',
    author: '陶弘景',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-dasima',
    wikiTitle: '答司馬諫議書',
    title: '答司马谏议书',
    author: '王安石',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-maiyouweng',
    wikiTitle: '賣油翁',
    title: '卖油翁',
    author: '欧阳修',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-dedaoduozhu',
    wikiTitle: '得道多助，失道寡助',
    title: '得道多助，失道寡助',
    author: '孟子',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-dadao',
    wikiTitle: '大道之行也',
    title: '大道之行也',
    author: '礼记',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-xiaoyaoyou',
    wikiTitle: '莊子/逍遙遊',
    title: '逍遥游',
    author: '庄子',
    category: '古文名篇',
  },
  {
    id: 'prose-classic-liuyi',
    wikiTitle: '柳毅傳',
    title: '柳毅传',
    author: '李朝威',
    category: '古文名篇',
  },
]

const toSimplified = Converter({ from: 't', to: 'cn' })

const NOISE_PREFIXES = [
  '作者：',
  '作者:',
  '姊妹计划',
  '姊妹計劃',
  '本作品',
  '此作品',
  '说明：',
  '說明：',
  '备注：',
  '備註：',
  '注释：',
  '註釋：',
  '参见：',
  '參見：',
  '收录于',
  '收錄於',
  '原载于',
  '原載於',
  'Wikisource',
  'Public domain',
  '分类：',
]

function decodeHtmlEntities(text: string): string {
  return text
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', '\'')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
}

function normalizeCornerQuotes(text: string): string {
  let result = ''
  for (const ch of text) {
    if (ch === '「')
      result += '“'
    else if (ch === '」')
      result += '”'
    else if (ch === '『')
      result += '‘'
    else if (ch === '』')
      result += '’'
    else
      result += ch
  }
  return result
}

function stripWikiLanguageConversion(text: string): string {
  return text.replace(/-\{([^{}]+)\}-/g, (_, inner: string) => {
    const hans = inner.match(/zh-(?:hans|cn)\s*:\s*([^;]+)/i)
    if (hans?.[1])
      return hans[1].trim()
    const zh = inner.match(/zh\s*:\s*([^;]+)/i)
    if (zh?.[1])
      return zh[1].trim()
    const first = inner.split(';')[0] ?? inner
    return first.replace(/^[a-z-]+\s*:\s*/i, '').trim()
  })
}

function normalizeText(raw: string): string {
  let text = decodeHtmlEntities(raw)
  text = stripWikiLanguageConversion(text)
  text = text.replace(/<[^>]+>/g, '')
  text = text.replace(/\[\d+\]/g, '')
  text = text.replace(/[\u200B-\u200D\uFEFF]/g, '')
  text = text.replace(/另\|([^|]+)\|[^，。！？；：、“”‘’\s]+/g, '$1')
  text = text.replace(/ProperNoun\||erNoun\|/gi, '')
  text = toSimplified(text)
  text = normalizeCornerQuotes(text)
  text = text
    .replaceAll('囘', '回')
    .replaceAll('爲', '为')
    .replaceAll('裏', '里')
    .replaceAll('甚么', '什么')
    .replaceAll('祇', '只')
    .replaceAll('牠', '它')
    .replaceAll('妳', '你')
    .replaceAll('靑', '青')
    .replaceAll('吿', '告')
    .replaceAll('隂', '阴')
    .replaceAll('衞', '卫')
    .replaceAll('輭', '软')
    .replaceAll('淸', '清')
    .replaceAll('楡', '榆')
    .replaceAll('豫备', '预备')
    .replaceAll('烂熳', '烂漫')
    .replaceAll('著了', '着了')
    .replaceAll('带领著', '带领着')
    .replaceAll('跟著', '跟着')
    .replaceAll('看著', '看着')
    .replaceAll('听著', '听着')
    .replaceAll('走著', '走着')
    .replaceAll('坐著', '坐着')
    .replaceAll('睡著', '睡着')
    .replaceAll('笑著', '笑着')
    .replaceAll('哭著', '哭着')
    .replaceAll('说著', '说着')
    .replaceAll('想著', '想着')
    .replaceAll('拿著', '拿着')
    .replaceAll('抱著', '抱着')
    .replaceAll('站著', '站着')
    .replaceAll('躺著', '躺着')
    .replaceAll('藏著', '藏着')
    .replaceAll('挂著', '挂着')
    .replaceAll('写著', '写着')
    .replaceAll('读著', '读着')
    .replaceAll('望著', '望着')
    .replaceAll('向著', '向着')
    .replaceAll('对著', '对着')
    .replaceAll('沿著', '沿着')
    .replaceAll('顺著', '顺着')
    .replaceAll('──', '——')
  text = text.replace(/[ \t\u3000]+/g, ' ').trim()
  return text
}

function isNoiseParagraph(line: string, spec: ClassicSpec): boolean {
  if (!line || line.length < 2)
    return true
  if (NOISE_PREFIXES.some(prefix => line.startsWith(prefix)))
    return true
  if (line === spec.title || line === spec.author)
    return true
  if (/^[（(]?[一二三四五六七八九十\d年月日清汉唐宋元明民国]+[）)]?$/.test(line))
    return true
  if (/^\d{4}年\d{1,2}月(?:\d{1,2}日)?[。\s]*$/.test(line))
    return true
  if (/(?:作于|写于|撰于|附记|编者按|本篇收录|选自|原载)\S{0,30}$/.test(line) && line.length < 40)
    return true
  // 去掉末尾常见的单独括号出处或日期落款
  if (/^[（(][^）)]{1,25}[）)]$/.test(line))
    return true
  // 无标点且过短的纯标题行
  if (line.length <= 12 && !/[，。！？；：、“”‘’]/.test(line) && spec.category !== '经典古诗')
    return true
  // 含有明显的维基提示词
  if (/维基文库|公共领域|著作权|版权保护/.test(line))
    return true
  return false
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function wikitextToParagraphs(rawWikitext: string, spec: ClassicSpec): string[] {
  let text = rawWikitext
  text = text.replace(/<!--[\s\S]*?-->/g, '')

  // 优先抽取 <onlyinclude> 正文区域，避开顶部 header 模板与底部导航
  const onlyIncludes = [
    ...text.matchAll(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/gi),
  ]
  if (onlyIncludes.length > 0) {
    text = onlyIncludes.map(m => m[1] ?? '').join('\n')
  }

  text = text.replace(/<noinclude>[\s\S]*?<\/noinclude>/gi, '')
  text = text.replace(/<includeonly>([\s\S]*?)<\/includeonly>/gi, '$1')
  text = text.replace(/<ref\b[^>]*\/>/gi, '')
  text = text.replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, '')

  // 保留维基文库常见异体字/标点模板的正文显示字
  text = text.replace(/\{\{\s*(?:[另異异]|alt|variant)\s*\|([^|}]*)(?:\|[^{}]*)?\}\}/gi, (_, first: string) => first.trim())
  text = text.replace(/\{\{\s*注\s*\|[^{}]*\}\}/g, '')
  text = text.replace(/\{\{\s*·\s*\}\}/g, '·')
  text = text.replace(/\{\{\s*—\s*\}\}/g, '—')
  text = text.replace(/\{\{\s*!\s*\}\}/g, '')

  // 迭代剥离其余模板（最多 15 层嵌套）
  for (let i = 0; i < 15; i++) {
    const next = text.replace(/\{\{[^{}]*\}\}/g, '')
    if (next === text)
      break
    text = next
  }

  // 处理 <poem>...</poem>：保留段落，将单换行合并
  text = text.replace(/<poem[^>]*>([\s\S]*?)<\/poem>/gi, (_, inner: string) => {
    return inner
      .replace(/<br\s*\/?>/gi, '')
      .replace(/\r?\n\s*\n/g, '\n\n')
      .replace(/([^\n])\r?\n([^\n])/g, '$1$2')
  })

  // 去掉分类/文件/语言链接，保留普通维基链接显示文字
  text = text.replace(/\[\[(?:Category|分類|分类|File|Image|檔案|文件|zh-[a-z]+):[^\]]*\]\]/gi, '')
  text = text.replace(/\[\[[^\]|]*\|([^\]]+)\]\]/g, '$1')
  text = text.replace(/\[\[([^\]]+)\]\]/g, '$1')
  text = text.replace(/\[https?:\/\/[^\s\]]+\s+([^\s\]][^\]]*)\]/g, '$1')
  text = text.replace(/\[https?:\/\/\S+\]/g, '')

  // 去掉标题行、表格、列表标记和强调符号
  text = text.replace(/^\{[|!][\s\S]+?^\|\}/gm, '')
  text = text.replace(/^=.*?=\s*$/gm, '')
  text = text.replace(/'{3,}/g, '').replace(/''/g, '')
  text = text.replace(/<br\s*\/?>/gi, '\n')
  text = text.replace(/<\/?(?:div|span|center|blockquote|p|font|small|big|sub|sup|[biu]|ruby|rt|rp|section|table|tr|td|th)[^>]*>/gi, '')
  text = text.replace(/__[A-Z]+__/g, '')
  text = text.replace(/^[;:*#>-]+\s*/gm, '')
  text = text.replace(/^\s*\|.*$/gm, '')
  text = text.replace(/\[\[|\]\]|\{\{|\}\}/g, '')

  const paragraphs = text
    .split(/\r?\n+/)
    .map(line => normalizeText(line))
    .filter(line => !isNoiseParagraph(line, spec))

  while (paragraphs.length > 1) {
    const last = paragraphs[paragraphs.length - 1]!
    if (last.length <= 24 && (/\d{4}年/.test(last) || /^民国|^一九|^二〇|月\s*[一二三四五六七八九十\d]+日|^[—－]+/.test(last))) {
      paragraphs.pop()
    }
    else {
      break
    }
  }

  return paragraphs
}

async function fetchBatchWikitext(titles: readonly string[]): Promise<Map<string, string>> {
  const url = new URL('https://zh.wikisource.org/w/api.php')
  url.searchParams.set('action', 'query')
  url.searchParams.set('titles', titles.join('|'))
  url.searchParams.set('prop', 'revisions')
  url.searchParams.set('rvprop', 'content')
  url.searchParams.set('rvslots', 'main')
  url.searchParams.set('redirects', '1')
  url.searchParams.set('formatversion', '2')
  url.searchParams.set('format', 'json')

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'TypeStudioCorpusBuilder/1.0 (https://type.inshomepgup.com)',
    },
  })
  if (!res.ok)
    throw new Error(`HTTP ${res.status} on batch query`)

  const data = await res.json() as {
    query?: {
      normalized?: Array<{ from: string, to: string }>
      redirects?: Array<{ from: string, to: string }>
      pages?: Array<{
        title: string
        missing?: boolean
        revisions?: Array<{ slots?: { main?: { content?: string } } }>
      }>
    }
  }

  const normMap = new Map((data.query?.normalized ?? []).map(item => [item.from, item.to]))
  const redirMap = new Map((data.query?.redirects ?? []).map(item => [item.from, item.to]))
  const contentByTitle = new Map<string, string>()
  for (const page of data.query?.pages ?? []) {
    if (page.missing)
      continue
    const body = page.revisions?.[0]?.slots?.main?.content
    if (body)
      contentByTitle.set(page.title, body)
  }

  const result = new Map<string, string>()
  for (const rawTitle of titles) {
    let resolved = rawTitle
    if (normMap.has(resolved))
      resolved = normMap.get(resolved)!
    for (let hop = 0; hop < 4 && redirMap.has(resolved); hop++) {
      resolved = redirMap.get(resolved)!
    }
    const content = contentByTitle.get(resolved)
    if (content)
      result.set(rawTitle, content)
  }
  return result
}

async function main(): Promise<void> {
  const outPath = path.resolve(import.meta.dirname, './classics-corpus.json')
  const { readFile } = await import('node:fs/promises')
  const fetchMissing = process.argv.includes('--missing')
  const onlyArg = process.argv.find(arg => arg.startsWith('--only='))
  const onlySet = onlyArg
    ? new Set(onlyArg.slice('--only='.length).split(',').map(s => s.trim()).filter(Boolean))
    : null

  const existingById = new Map<string, ArticleItem>()
  if (onlySet || fetchMissing) {
    try {
      const existing = JSON.parse(await readFile(outPath, 'utf8')) as ArticleItem[]
      for (const item of existing)
        existingById.set(item.id, item)
    }
    catch {
      // ignore missing file
    }
  }

  const pendingSpecs = CLASSIC_SPECS.filter((spec) => {
    if (onlySet)
      return onlySet.has(spec.id)
    if (fetchMissing)
      return !existingById.has(spec.id)
    return true
  })

  console.log(`Batch fetching ${pendingSpecs.length} public-domain classics from zh.wikisource.org (${existingById.size} cached)...`)

  const fetchedById = new Map<string, ArticleItem>()
  const failed: Array<{ title: string, reason: string }> = []

  const BATCH_SIZE = 20
  for (let i = 0; i < pendingSpecs.length; i += BATCH_SIZE) {
    const chunk = pendingSpecs.slice(i, i + BATCH_SIZE)
    console.log(`  → Fetching batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(pendingSpecs.length / BATCH_SIZE)} (${chunk.length} items)...`)
    const map = await fetchBatchWikitext(chunk.map(item => item.wikiTitle))

    for (const spec of chunk) {
      const raw = map.get(spec.wikiTitle)
      if (!raw) {
        failed.push({ title: spec.title, reason: `missing (${spec.wikiTitle})` })
        continue
      }
      const paragraphs = wikitextToParagraphs(raw, spec)
      const content = paragraphs.join('\n')
      const charCount = [
        ...content.replace(/\n/g, ''),
      ].length
      const minChars = spec.category === '经典古诗'
        ? 24
        : 60

      if (charCount < minChars) {
        failed.push({ title: spec.title, reason: `too short (${charCount} chars)` })
        continue
      }
      fetchedById.set(spec.id, {
        id: spec.id,
        title: spec.title,
        category: spec.category,
        source: spec.author,
        content,
      })
      console.log(`    ✓ ${spec.category} · ${spec.title} (${spec.author}) — ${charCount} chars`)
    }

    if (i + BATCH_SIZE < pendingSpecs.length) {
      await sleep(800)
    }
  }

  const articles: ArticleItem[] = []
  for (const spec of CLASSIC_SPECS) {
    const fresh = fetchedById.get(spec.id)
    if (fresh) {
      articles.push(fresh)
      continue
    }
    const cached = existingById.get(spec.id)
    if (cached) {
      articles.push({
        ...cached,
        content: cached.content
          .split('\n')
          .map(line => normalizeText(line))
          .filter(Boolean)
          .join('\n'),
      })
    }
  }

  await writeFile(outPath, `${JSON.stringify(articles, null, 2)}\n`, 'utf8')
  console.log(`\n✓ Saved ${articles.length} classics to ${outPath}`)
  if (failed.length > 0) {
    console.warn(`! ${failed.length} skipped/failed:`, failed)
  }
}

main().catch((err) => {
  console.error('Failed to fetch classics:', err)
  process.exit(1)
})
