// 貓哥商城的商品目錄。每件商品由「款式」和「配色主題」組成，
// 主題決定稀有度與做工，稀有度越高越華麗，價格也嚴格越高。
// 男裝和女裝使用不同的商品編號，紙娃娃只會穿上同性別的衣物。

export const GENDERS = { m: '男生', f: '女生' }

export const CATEGORIES = [
  { id: 'hat', name: '帽子', en: 'HATS' },
  { id: 'acc', name: '飾品', en: 'ACCESSORIES' },
  { id: 'top', name: '上衣', en: 'TOPS' },
  { id: 'bottom', name: '下衣', en: 'BOTTOMS' },
  { id: 'socks', name: '襪子', en: 'SOCKS' },
  { id: 'shoes', name: '鞋子', en: 'SHOES' },
  { id: 'gloves', name: '手套', en: 'GLOVES' },
  { id: 'bat', name: '球棒', en: 'BATS' },
  { id: 'set', name: '套裝', en: 'OUTFITS' },
]

// 飾品分成臉、頸、背、腕四個部位，每個部位各能戴一件。
export const ACCESSORY_SLOTS = [
  { id: 'face', name: '臉部' },
  { id: 'neck', name: '頸部' },
  { id: 'back', name: '背部' },
  { id: 'wrist', name: '手腕' },
]

export const SLOTS = ['hat', 'face', 'neck', 'back', 'wrist', 'top', 'bottom', 'set', 'socks', 'shoes', 'gloves', 'bat']

export const TIERS = [
  { id: 0, name: '普通', en: 'COMMON', color: '#9aa1ab', range: [180, 880] },
  { id: 1, name: '精良', en: 'FINE', color: '#3fb950', range: [1200, 3600] },
  { id: 2, name: '稀有', en: 'RARE', color: '#2f8cff', range: [4800, 12800] },
  { id: 3, name: '史詩', en: 'EPIC', color: '#a855f7', range: [16800, 46800] },
  { id: 4, name: '傳說', en: 'LEGENDARY', color: '#ffb000', range: [58800, 168888] },
  { id: 5, name: '神話', en: 'MYTHIC', color: '#ff3d7f', range: [208888, 999999] },
]

// 全身行頭的總價決定稱號。
export const RANKS = [
  { min: 0, name: '球場素人', color: '#8b919b' },
  { min: 2000, name: '潮流新秀', color: '#3fb950' },
  { min: 10000, name: '街頭型人', color: '#14b8c4' },
  { min: 35000, name: '時尚玩家', color: '#2f8cff' },
  { min: 100000, name: '穿搭達人', color: '#a855f7' },
  { min: 250000, name: '球場名模', color: '#ec4899' },
  { min: 600000, name: '閃耀巨星', color: '#ff7a1a' },
  { min: 1200000, name: { m: '傳奇天王', f: '傳奇天后' }, color: '#ffc21a' },
  { min: 2500000, name: { m: '球場之神', f: '球場女神' }, color: '#ff3d7f', rainbow: true },
]

export const SKINS = ['#ffe3cf', '#f8cfae', '#eab48c', '#cf9268', '#a36a45', '#714a31']
export const HAIR_COLORS = [
  ['黑', '#26212b'], ['深棕', '#4a3326'], ['栗棕', '#7a4a2c'], ['蜜糖', '#b9733a'], ['金', '#ecc56e'],
  ['白金', '#ece6d8'], ['酒紅', '#a33233'], ['櫻粉', '#f492b8'], ['海藍', '#3d6fd6'], ['銀灰', '#a9b1c0'],
]
export const EYE_COLORS = [['咖啡', '#6b3f24'], ['墨黑', '#272433'], ['湛藍', '#2d7be0'], ['翠綠', '#2f9a5c'], ['琥珀', '#cf8a14'], ['紫羅蘭', '#8a4fd1']]
export const HAIR_STYLES = {
  m: ['清爽短髮', '刺蝟頭', '中分瀏海', '小平頭', '狼尾', '蓬鬆捲毛'],
  f: ['高馬尾', '雙馬尾', '鮑伯頭', '黑長直', '丸子頭', '大波浪'],
}

// c: 主色、暗色、亮色、點綴、副色。finish 決定材質，pattern 是印花，fx 是特效。
export const THEMES = {
  // 普通：素面單色
  white: { tier: 0, name: '純白', c: ['#f6f5f1', '#c9c8c4', '#ffffff', '#2b2430', '#d9dde6'], desc: '乾淨百搭的基本色' },
  black: { tier: 0, name: '墨黑', c: ['#2f2e38', '#1a1920', '#4a4955', '#e8e6ee', '#55535f'], desc: '低調耐看的黑色' },
  gray: { tier: 0, name: '麻灰', c: ['#a8adb6', '#7f848d', '#c6cad1', '#ffffff', '#8b9099'], desc: '柔軟的麻花灰' },
  navy: { tier: 0, name: '海軍藍', c: ['#2b3d74', '#1b284f', '#3f5597', '#f4f1e6', '#d13d3d'], desc: '經典的海軍藍' },
  red: { tier: 0, name: '赤紅', c: ['#d63c3a', '#a52623', '#ee6461', '#fff4e6', '#2b2430'], desc: '有精神的正紅色' },
  khaki: { tier: 0, name: '卡其', c: ['#c8ad84', '#9c8461', '#dec8a3', '#5a4632', '#f3ead9'], desc: '耐髒的卡其色' },
  sky: { tier: 0, name: '晴空', c: ['#7fc4ef', '#4f97c6', '#a8daf7', '#ffffff', '#2b5f99'], desc: '清爽的天空藍' },
  leather: { tier: 0, name: '皮革', c: ['#a3612f', '#6e3c19', '#c98a52', '#f7c47e', '#4a2614'], desc: '手縫皮革' },
  natural: { tier: 0, name: '原木', c: ['#dfb886', '#b88b57', '#f0d4a8', '#5b3a22', '#2b2430'], desc: '白蠟木原色' },
  pink: { tier: 0, name: '櫻粉', g: 'f', c: ['#f7a8c4', '#d97c9f', '#fcc9dc', '#ffffff', '#c2537c'], desc: '甜甜的粉色' },
  cream: { tier: 0, name: '奶油', c: ['#f6e7bd', '#d8c38d', '#fff6da', '#b08a4e', '#ffffff'], desc: '溫柔的奶油色' },
  lilac: { tier: 0, name: '薰衣草', g: 'f', c: ['#bca7ea', '#9078c7', '#d8cbf6', '#ffffff', '#6a4fb0'], desc: '淡淡的薰衣草紫' },
  grass: { tier: 0, name: '草地', g: 'm', c: ['#5fae5a', '#3d8139', '#86c982', '#ffffff', '#2b2430'], desc: '球場草皮綠' },
  orange: { tier: 0, name: '活力橘', g: 'm', c: ['#f28a30', '#c4651a', '#f8ab63', '#ffffff', '#2b2430'], desc: '明亮的活力橘' },

  // 精良：雙色與簡單印花
  marine: { tier: 1, name: '海洋條紋', c: ['#f6f5f1', '#c9cbd3', '#ffffff', '#2b4a8b', '#2b4a8b'], pattern: 'hstripe', desc: '藍白相間的水手條紋' },
  polka: { tier: 1, name: '波卡圓點', c: ['#d9423f', '#a82d2b', '#ef6d6a', '#fff7ee', '#fff7ee'], pattern: 'dots', desc: '復古紅底白點' },
  mint: { tier: 1, name: '薄荷', c: ['#93e3c9', '#5fbf9f', '#c4f3e2', '#ffffff', '#2f8f74'], finish: 'soft', desc: '透心涼的薄荷綠' },
  denim: { tier: 1, name: '丹寧', c: ['#4b70a8', '#324f7d', '#7495c6', '#f2c879', '#dfe7f2'], pattern: 'denim', desc: '水洗丹寧布' },
  dusk: { tier: 1, name: '暮色', c: ['#6c5fb5', '#4a3f86', '#9286d6', '#ffd36b', '#ffffff'], finish: 'soft', desc: '傍晚天空的藍紫漸層' },
  peach: { tier: 1, name: '蜜桃', g: 'f', c: ['#ffb48d', '#e48863', '#ffd3bb', '#ffffff', '#f06b7a'], finish: 'soft', desc: '粉嫩多汁的蜜桃色' },
  candy: { tier: 1, name: '糖果條紋', g: 'f', c: ['#fff1f6', '#f0c9d8', '#ffffff', '#f37ea8', '#f37ea8'], pattern: 'vstripe', desc: '像棒棒糖一樣的直條紋' },
  lemon: { tier: 1, name: '檸檬', g: 'f', c: ['#ffe36e', '#e3be35', '#fff2ad', '#ffffff', '#7bc96f'], finish: 'soft', desc: '酸甜的檸檬黃' },
  racer: { tier: 1, name: '競速', g: 'm', c: ['#2563eb', '#1a46a8', '#5b8cf3', '#ffffff', '#ffffff'], pattern: 'racing', desc: '兩條白色賽車線' },
  bumble: { tier: 1, name: '黑黃撞色', g: 'm', c: ['#2c2b33', '#18171d', '#45444f', '#ffce23', '#ffce23'], pattern: 'hstripe', desc: '黑底配上貓哥金' },
  forest: { tier: 1, name: '森林', g: 'm', c: ['#2f6b47', '#1f4a31', '#4e8f68', '#f3e4c0', '#f3e4c0'], finish: 'soft', desc: '深邃的森林綠' },

  // 稀有：精緻印花與漸層
  tartan: { tier: 2, name: '蘇格蘭格紋', c: ['#b8312f', '#80201f', '#d4514f', '#ffd768', '#1f2f5a'], pattern: 'plaid', desc: '英倫風紅色格紋' },
  starry: { tier: 2, name: '星光', c: ['#24306b', '#151d45', '#36458f', '#ffd75a', '#ffd75a'], pattern: 'stars', desc: '深藍夜空撒滿金星' },
  sunset: { tier: 2, name: '夕陽', c: ['#ff8a4c', '#e2466a', '#ffc36b', '#fff2d6', '#8b3fae'], finish: 'sunset', desc: '橘、粉、紫三色夕陽漸層' },
  ocean: { tier: 2, name: '深海', c: ['#1aa6b7', '#0e5f8a', '#5fd8e0', '#e9fbff', '#0b3f66'], finish: 'ocean', pattern: 'bubbles', desc: '海水般的藍綠漸層與泡泡' },
  paw: { tier: 2, name: '貓掌', c: ['#fff0d6', '#e6cfa4', '#fffaf0', '#8a5a3c', '#f5a3b8'], pattern: 'paw', desc: '貓哥限定的肉球印花' },
  floral: { tier: 2, name: '碎花', g: 'f', c: ['#fff6ea', '#ead9c4', '#ffffff', '#f2789f', '#f8c94a'], pattern: 'floral', desc: '春天的小碎花' },
  hearts: { tier: 2, name: '甜心', g: 'f', c: ['#f9a3c7', '#e27aa6', '#fcd0e3', '#ffffff', '#ffffff'], pattern: 'hearts', desc: '滿滿的白色愛心' },
  leopard: { tier: 2, name: '豹紋', g: 'f', c: ['#e9b872', '#c48b42', '#f6d39b', '#4a2c18', '#7a4a24'], pattern: 'leopard', desc: '野性時髦的豹紋' },
  berry: { tier: 2, name: '莓果', g: 'f', c: ['#b4479a', '#7d2a6c', '#d77bc0', '#ffe3f4', '#ff7fae'], finish: 'soft', pattern: 'seeds', desc: '酸甜的莓果漸層' },
  camo: { tier: 2, name: '叢林迷彩', g: 'm', c: ['#6f7f45', '#4a5a2e', '#8e9c5e', '#3a2f23', '#b8a776'], pattern: 'camo', desc: '野戰風迷彩' },
  bolt: { tier: 2, name: '閃電', g: 'm', c: ['#2a2933', '#16151b', '#42414d', '#ffd21f', '#ffd21f'], pattern: 'bolts', desc: '黑底黃色閃電' },
  aloha: { tier: 2, name: '夏威夷', g: 'm', c: ['#178f8a', '#0e6763', '#3bb5ae', '#ffd98e', '#ff6f61'], pattern: 'hibiscus', desc: '扶桑花度假印花' },
  checker: { tier: 2, name: '棋盤格', g: 'm', c: ['#f2f2ee', '#c9c9c4', '#ffffff', '#26252d', '#26252d'], pattern: 'checker', desc: '黑白棋盤格' },

  // 史詩：高級材質與刺繡
  velvet: { tier: 3, name: '午夜絲絨', c: ['#4b2a8a', '#2a1554', '#7a52c4', '#f3c75b', '#f3c75b'], finish: 'velvet', desc: '絲絨質感配金色滾邊' },
  emerald: { tier: 3, name: '翡翠', c: ['#14895f', '#0a5a3d', '#3fc995', '#f6d06a', '#f6d06a'], finish: 'satin', desc: '翡翠綠緞面，金線刺繡' },
  ruby: { tier: 3, name: '紅寶石', c: ['#c1123f', '#7d0726', '#ef4f74', '#ffd36e', '#ffd36e'], finish: 'satin', desc: '紅寶石緞面，金線刺繡' },
  sapphire: { tier: 3, name: '藍寶石', c: ['#1d4fd1', '#0f2c82', '#5b86f2', '#e8ecf8', '#e8ecf8'], finish: 'satin', desc: '藍寶石緞面，銀線刺繡' },
  frost: { tier: 3, name: '冰霜', c: ['#bfe9ff', '#7fb8e0', '#ffffff', '#5aa4e6', '#ffffff'], finish: 'soft', pattern: 'snow', desc: '冰藍漸層與雪花刺繡' },
  pearl: { tier: 3, name: '珍珠', g: 'f', c: ['#f8f1f4', '#d8c9d6', '#ffffff', '#d7a9c2', '#bfe1ef'], finish: 'pearl', desc: '帶粉藍光澤的珍珠白' },
  rosegold: { tier: 3, name: '玫瑰金', g: 'f', c: ['#e8a594', '#b9705f', '#ffd7c9', '#fff1ea', '#c97d6c'], finish: 'metal', desc: '閃亮的玫瑰金屬光' },
  sakura: { tier: 3, name: '櫻花', g: 'f', c: ['#ffd1e1', '#f39ab9', '#fff0f5', '#e85d8e', '#ffffff'], finish: 'soft', pattern: 'sakura', desc: '粉色漸層上飄落櫻花' },
  chrome: { tier: 3, name: '鉻銀', g: 'm', c: ['#c3c9d3', '#7b828f', '#f5f7fa', '#2f80ff', '#596170'], finish: 'metal', desc: '鏡面鉻銀' },
  lava: { tier: 3, name: '熔岩', g: 'm', c: ['#2b1d1d', '#140c0c', '#4a2a22', '#ff7a1a', '#ffb02e'], pattern: 'cracks', fx: ['ember'], desc: '黑曜石裂縫透出岩漿' },

  // 傳說：發光、閃爍
  gold: { tier: 4, name: '黃金', c: ['#ffd24a', '#b4820f', '#fff1a8', '#fff8d6', '#c0392b'], finish: 'metal', fx: ['glow', 'sparkle'], glow: '#ffd24a', desc: '24K 黃金打造，閃閃發光' },
  diamond: { tier: 4, name: '鑽石', c: ['#e8f7ff', '#9cc8e6', '#ffffff', '#7fd3ff', '#ffffff'], finish: 'crystal', fx: ['glow', 'sparkle'], glow: '#bfefff', desc: '鑲滿鑽石的水晶切面' },
  aurora: { tier: 4, name: '極光', c: ['#38e0a4', '#2a7fd4', '#a8ffe0', '#ffffff', '#b86bff'], finish: 'aurora', fx: ['glow', 'shimmer'], glow: '#6df0c6', desc: '會流動的極光色彩' },
  nebula: { tier: 4, name: '星雲', c: ['#3a2a8f', '#170f45', '#7a5cff', '#ffffff', '#ff7ad9'], finish: 'galaxy', fx: ['glow', 'twinkle'], glow: '#8f74ff', desc: '星雲深處閃爍的星光' },
  angel: { tier: 4, name: '天使', c: ['#fffaf0', '#e9dcc0', '#ffffff', '#f2c94c', '#f2c94c'], finish: 'pearl', fx: ['glow', 'feather'], glow: '#fff1b8', desc: '白金羽毛，聖光環繞' },
  dragon: { tier: 4, name: '龍鱗', g: 'm', c: ['#c0262c', '#6e0f13', '#e8504f', '#ffcf4a', '#ffcf4a'], pattern: 'scales', fx: ['glow', 'ember'], glow: '#ff6a3d', desc: '赤紅龍鱗，金邊燃燒' },
  shadow: { tier: 4, name: '暗夜', g: 'm', c: ['#24183a', '#0e0918', '#3d2a61', '#b06bff', '#b06bff'], finish: 'velvet', fx: ['glow', 'smoke'], glow: '#a14dff', desc: '吸收光線的暗夜紫' },
  phoenix: { tier: 4, name: '鳳羽', g: 'f', c: ['#ff7a3d', '#d4342c', '#ffd36b', '#fff3c4', '#ffd36b'], finish: 'phoenix', pattern: 'feathers', fx: ['glow', 'ember'], glow: '#ff9a3d', desc: '浴火鳳凰的羽毛' },

  // 神話：全身特效
  rainbow: { tier: 5, name: '彩虹神光', c: ['#ff5f8f', '#7a4dff', '#ffe066', '#ffffff', '#4dd9ff'], finish: 'holo', fx: ['glow', 'sparkle', 'prism'], glow: '#ff9ad5', desc: '會變色的全息彩虹，走到哪亮到哪' },
  galaxy: { tier: 5, name: '銀河', c: ['#1b1556', '#07051d', '#4b3bc4', '#ffffff', '#79e2ff'], finish: 'galaxy', fx: ['glow', 'twinkle', 'orbit'], glow: '#6f8bff', desc: '把整條銀河穿在身上' },
  genesis: { tier: 5, name: '創世', c: ['#fffdf5', '#f0d68a', '#ffffff', '#ffcc33', '#9be8ff'], finish: 'genesis', fx: ['glow', 'sparkle', 'rays'], glow: '#ffe58a', desc: '白金聖光，創世神的禮讚' },
  chaos: { tier: 5, name: '混沌', g: 'm', c: ['#3a0a14', '#12030a', '#7a1028', '#ff2d55', '#ff8a3d'], finish: 'chaos', pattern: 'cracks', fx: ['glow', 'lightning', 'ember'], glow: '#ff2d55', desc: '撕裂天地的混沌之力' },
  thunder: { tier: 5, name: '雷霆', g: 'm', c: ['#1d3fbf', '#0a1a5c', '#4d7cff', '#bff3ff', '#ffe14d'], finish: 'aurora', pattern: 'bolts', fx: ['glow', 'lightning', 'sparkle'], glow: '#59c7ff', desc: '九天落雷，電光纏身' },
  starriver: { tier: 5, name: '星河', g: 'f', c: ['#2a2a8a', '#0c0b3a', '#6c63ff', '#ffffff', '#ff9ad5'], finish: 'galaxy', fx: ['glow', 'twinkle', 'petals'], glow: '#b08cff', desc: '粉紫星河與流星雨' },
  eternal: { tier: 5, name: '永恆之花', g: 'f', c: ['#ffe4ef', '#f59ac0', '#ffffff', '#ff5f9e', '#ffd36b'], finish: 'pearl', pattern: 'sakura', fx: ['glow', 'petals', 'sparkle'], glow: '#ffb3d1', desc: '永不凋謝的花瓣飛舞' },
}

// 款式：名稱、說明、做工係數（越高越貴）、可用的最低稀有度。
// 每個款式後面列出上架的配色。
const T = (name, desc, factor, themes, extra = {}) => ({ name, desc, factor, themes: themes.split(' '), ...extra })

export const TEMPLATES = {
  m: {
    hat: {
      cap: T('棒球帽', '六片式棒球帽，前額繡上隊徽', 1, 'white navy red black marine racer starry bolt chrome gold rainbow'),
      backcap: T('反戴帽', '帽簷朝後的街頭戴法', 1.05, 'black orange bumble camo checker lava shadow'),
      beanie: T('毛帽', '針織反摺毛帽', .9, 'gray navy forest tartan frost'),
      catbeanie: T('貓耳毛帽', '頂著一對貓耳的毛帽', 1.15, 'black gray paw velvet nebula'),
      bucket: T('漁夫帽', '圓筒造型的漁夫帽', .95, 'khaki denim aloha camo'),
      headband: T('運動頭帶', '吸汗的運動頭帶', .8, 'white red racer bumble'),
      cowboy: T('牛仔帽', '寬簷捲邊的牛仔帽', 1.2, 'leather khaki ruby gold'),
      fedora: T('紳士帽', '壓摺帽頂的紳士帽', 1.2, 'black gray velvet sapphire'),
      tophat: T('高禮帽', '高聳的絲質禮帽', 1.35, 'black velvet shadow galaxy'),
      straw: T('草帽', '夏日編織草帽', .95, 'natural aloha'),
      helmet: T('打擊頭盔', '亮面護耳打擊頭盔', 1.1, 'navy red bumble chrome dragon thunder'),
      pirate: T('海盜帽', '骷髏徽章的船長帽', 1.3, 'black ruby gold'),
      wizard: T('巫師帽', '尖頂魔法帽', 1.3, 'velvet nebula galaxy', { min: 2 }),
      horns: T('惡魔角', '一對彎彎的角', 1.25, 'black lava shadow chaos', { min: 2 }),
      kabuto: T('武士盔', '金色前立的戰盔', 1.45, 'ruby chrome dragon chaos', { min: 3 }),
      crown: T('王冠', '鑲滿寶石的國王王冠', 1.5, 'gold diamond genesis rainbow', { min: 4 }),
    },
    acc: {
      shades: T('墨鏡', '方框太陽眼鏡', .9, 'black red chrome gold', { slot: 'face' }),
      aviator: T('飛行員墨鏡', '金屬細框雙槓墨鏡', 1.1, 'khaki chrome gold', { slot: 'face' }),
      sportshades: T('運動護目鏡', '包覆式運動鏡片', 1, 'racer bumble aurora thunder', { slot: 'face' }),
      eyeblack: T('眼下黑貼', '防眩光的棒球黑貼', .75, 'black bolt', { slot: 'face' }),
      monocle: T('單片眼鏡', '紳士的單邊鏡片', 1.15, 'gold diamond', { slot: 'face', min: 3 }),
      cyber: T('電子目鏡', '顯示即時數據的發光目鏡', 1.4, 'aurora thunder chaos', { slot: 'face', min: 4 }),
      chain: T('鍊條項鍊', '粗獷的鍊條項鍊', 1, 'gray chrome gold', { slot: 'neck' }),
      medal: T('冠軍獎牌', '掛在胸前的獎牌', 1.1, 'red sapphire gold genesis', { slot: 'neck' }),
      bowtie: T('領結', '正式場合的領結', .9, 'black red tartan velvet', { slot: 'neck' }),
      tie: T('領帶', '斜紋領帶', .9, 'navy racer ruby', { slot: 'neck' }),
      towel: T('運動毛巾', '掛在脖子上的毛巾', .8, 'white orange paw', { slot: 'neck' }),
      headphones: T('頭戴耳機', '掛在頸上的大耳機', 1.05, 'black red bolt chrome nebula', { slot: 'neck' }),
      dogtag: T('軍牌', '刻名字的軍牌', .95, 'gray camo', { slot: 'neck' }),
      cape: T('披風', '隨風飄揚的披風', 1.2, 'red navy velvet ruby dragon galaxy', { slot: 'back' }),
      backpack: T('運動背包', '裝滿球具的背包', .95, 'black racer camo bumble', { slot: 'back' }),
      angelwings: T('天使之翼', '潔白的羽翼', 1.4, 'white angel genesis', { slot: 'back', min: 3 }),
      demonwings: T('惡魔之翼', '蝙蝠般的翅膀', 1.4, 'black shadow chaos', { slot: 'back', min: 3 }),
      dragonwings: T('龍翼', '巨龍的翅膀', 1.45, 'dragon lava chaos', { slot: 'back', min: 3 }),
      mechwings: T('機甲之翼', '發光的機械推進翼', 1.5, 'chrome aurora thunder', { slot: 'back', min: 3 }),
      halo: T('光環', '漂浮在頭頂的光環', 1.35, 'gold angel genesis rainbow', { slot: 'back', min: 4 }),
      sweatband: T('護腕', '吸汗毛巾護腕', .75, 'white red racer bumble', { slot: 'wrist' }),
      watch: T('運動錶', '計時運動手錶', .95, 'black chrome gold', { slot: 'wrist' }),
      beads: T('手串', '木珠手串', .85, 'natural emerald', { slot: 'wrist' }),
      spikes: T('鉚釘手環', '龐克鉚釘皮手環', 1, 'black leather shadow', { slot: 'wrist' }),
      bangle: T('金手環', '厚實的手環', 1.15, 'gold diamond rainbow', { slot: 'wrist', min: 3 }),
    },
    top: {
      tee: T('T恤', '純棉圓領 T 恤', .8, 'white black gray navy red sky grass orange marine racer camo bolt paw starry'),
      jersey: T('棒球衫', '鈕扣開襟的棒球球衣', 1.05, 'white navy marine racer bumble tartan starry sapphire gold thunder'),
      hoodie: T('連帽衫', '帽 T 附袋鼠口袋', 1, 'gray black forest camo bolt checker nebula'),
      varsity: T('棒球外套', '撞色袖的校隊外套', 1.2, 'navy red forest bumble velvet ruby gold'),
      polo: T('POLO 衫', '有領的短袖 POLO 衫', .9, 'white navy mint'),
      tank: T('運動背心', '無袖運動背心', .75, 'white black racer'),
      aloha: T('花襯衫', '度假風短袖襯衫', 1, 'aloha sunset ocean'),
      shirt: T('襯衫', '長袖正式襯衫', 1, 'white sky tartan'),
      suit: T('西裝外套', '剪裁合身的西裝', 1.3, 'black navy velvet sapphire gold'),
      leather: T('皮衣', '拉鍊騎士皮衣', 1.25, 'black leather lava shadow'),
      track: T('運動外套', '袖邊雙線的運動外套', 1, 'racer bumble chrome aurora'),
      sweater: T('毛衣', '粗針織毛衣', .95, 'cream gray forest frost'),
      armor: T('胸甲', '金屬打造的騎士胸甲', 1.5, 'chrome gold dragon chaos', { min: 3 }),
    },
    bottom: {
      shorts: T('運動短褲', '鬆緊帶運動短褲', .8, 'gray black navy red racer bumble'),
      cargo: T('工作短褲', '多口袋工作短褲', .9, 'khaki camo forest'),
      jeans: T('牛仔褲', '直筒牛仔褲', 1, 'denim black dusk'),
      ripped: T('破洞牛仔褲', '刷破的街頭牛仔褲', 1.1, 'denim black'),
      joggers: T('縮口褲', '舒適的縮口運動褲', .95, 'gray black racer camo nebula'),
      baseball: T('棒球褲', '七分棒球褲', 1, 'white gray navy marine chrome gold'),
      slacks: T('西裝褲', '筆挺的西裝褲', 1.15, 'black navy velvet sapphire'),
      hakama: T('袴', '寬大的日式袴褲', 1.25, 'navy black ruby dragon'),
      board: T('海灘褲', '寬鬆衝浪褲', .9, 'aloha ocean sunset'),
      armorlegs: T('鎧甲護腿', '鐵甲裙與護腿', 1.45, 'chrome gold chaos', { min: 3 }),
    },
    socks: {
      ankle: T('短襪', '低筒運動短襪', .75, 'white black gray'),
      crew: T('中筒襪', '彈性中筒襪', .85, 'white black navy racer bumble'),
      knee: T('長筒襪', '過小腿的長筒襪', .95, 'white navy red marine starry'),
      stirrup: T('棒球馬鐙襪', '經典馬鐙開口棒球襪', 1.1, 'navy red racer tartan sapphire gold'),
      striped: T('條紋長襪', '三條槓學院長襪', 1, 'white bumble checker velvet'),
      compression: T('壓縮襪', '高彈力機能壓縮襪', 1.05, 'black racer chrome aurora thunder'),
    },
    shoes: {
      sneaker: T('球鞋', '經典低筒球鞋', .85, 'white black red navy racer paw'),
      hightop: T('高筒鞋', '包覆腳踝的高筒籃球鞋', 1.05, 'white black bumble checker bolt aurora'),
      cleats: T('釘鞋', '棒球專用金屬釘鞋', 1.1, 'black navy red chrome gold dragon thunder'),
      slipon: T('懶人鞋', '一腳穿的帆布懶人鞋', .8, 'checker black'),
      boots: T('短靴', '防水工作短靴', 1, 'leather khaki black lava'),
      loafer: T('樂福鞋', '亮面皮革樂福鞋', 1.05, 'black leather ruby'),
      sandal: T('運動涼鞋', '魔鬼氈運動涼鞋', .8, 'black orange'),
      geta: T('木屐', '日式雙齒木屐', .95, 'natural black'),
      rocket: T('噴射靴', '鞋底噴火的飛行靴', 1.45, 'chrome dragon thunder chaos', { min: 4 }),
      winged: T('飛翼鞋', '鞋邊長出小翅膀', 1.4, 'gold angel genesis rainbow', { min: 4 }),
    },
    gloves: {
      mitt: T('野手手套', '內野手牛皮手套', 1, 'leather black navy red tartan chrome gold diamond rainbow'),
      catcher: T('捕手手套', '厚實的捕手手套', 1.1, 'leather black bumble camo emerald dragon'),
      first: T('一壘手套', '長型一壘手手套', 1.05, 'leather navy red sapphire shadow'),
      paw: T('貓掌手套', '肉球造型手套', 1.2, 'cream gray paw nebula galaxy'),
      gauntlet: T('鐵手套', '騎士金屬手甲', 1.45, 'chrome gold chaos thunder', { min: 3 }),
    },
    bat: {
      wood: T('木棒', '白蠟木實心球棒', .9, 'natural black red navy tartan'),
      metal: T('鋁棒', '輕量合金鋁棒', 1, 'gray red racer bumble chrome gold'),
      pro: T('職業長棒', '職業選手用的楓木長棒', 1.1, 'natural black ruby sapphire diamond'),
      fat: T('大頭棒', '甜蜜點超大的卡通球棒', 1, 'orange starry bolt'),
      bamboo: T('竹棒', '韌性十足的竹製球棒', .85, 'natural forest'),
      fish: T('鮪魚棒', '一整條鮪魚造型的球棒', 1.2, 'sky ocean gold'),
      baguette: T('法棍棒', '剛出爐的法國麵包', 1.05, 'natural'),
      dragonbone: T('龍骨棒', '遠古巨龍的骨頭', 1.45, 'dragon lava chaos', { min: 3 }),
      beam: T('光束球棒', '能量凝聚的光之球棒', 1.5, 'aurora thunder galaxy rainbow', { min: 4 }),
    },
    set: {
      pro: T('職棒明星套裝', '直條紋大聯盟球衣和球褲', 1, 'navy tartan sapphire gold', { min: 1 }),
      ninja: T('忍者裝束', '面罩與綁腿的忍者裝', 1.05, 'black navy shadow', { min: 2 }),
      pirate: T('海盜船長', '長大衣與骷髏腰帶', 1.1, 'navy ruby gold', { min: 2 }),
      detective: T('名偵探風衣', '雙排扣長風衣', 1.05, 'khaki gray velvet', { min: 2 }),
      astro: T('太空人裝', '白色太空衣與徽章', 1.15, 'white chrome nebula', { min: 2 }),
      rocker: T('搖滾巨星', '鉚釘皮衣與緊身褲', 1.1, 'black bolt lava', { min: 2 }),
      panda: T('熊貓布偶裝', '毛茸茸的熊貓連身裝', 1.05, 'white paw', { min: 2 }),
      prince: T('王子禮服', '金色肩章的白色禮服', 1.3, 'white sapphire gold genesis', { min: 3 }),
      samurai: T('武士甲冑', '漆紅大鎧與披甲', 1.35, 'ruby dragon chaos', { min: 3 }),
      knight: T('聖騎士鎧甲', '銀色鎧甲與十字披風', 1.35, 'chrome gold diamond thunder', { min: 3 }),
      emperor: T('龍皇戰袍', '金龍盤身的帝王戰袍', 1.5, 'dragon gold chaos', { min: 4 }),
    },
  },
  f: {
    hat: {
      cap: T('棒球帽', '後面留著馬尾孔的棒球帽', 1, 'white pink navy red candy hearts sakura gold rainbow'),
      beanie: T('毛球毛帽', '頂著毛球的針織帽', .9, 'cream pink lilac tartan frost'),
      bucket: T('漁夫帽', '圓圓的漁夫帽', .95, 'cream denim floral leopard'),
      hairband: T('運動髮帶', '吸汗的彈性髮帶', .8, 'white pink lemon mint'),
      visor: T('遮陽帽', '只有帽簷的運動遮陽帽', .9, 'white sky peach'),
      beret: T('貝雷帽', '微微斜戴的貝雷帽', 1.05, 'red black lilac tartan velvet ruby'),
      sunhat: T('寬簷帽', '綁著緞帶的大寬簷帽', 1.15, 'cream lemon floral pearl angel'),
      catears: T('貓耳髮箍', '一對毛茸茸的貓耳', 1.05, 'black pink paw leopard nebula starriver'),
      bunny: T('兔耳髮箍', '長長的兔耳朵', 1.05, 'white pink berry pearl'),
      bow: T('大蝴蝶結', '頭頂的超大蝴蝶結', 1, 'red pink polka candy hearts rosegold'),
      flowercrown: T('花環', '鮮花編成的花冠', 1.15, 'floral sakura eternal', { min: 2 }),
      witch: T('魔女帽', '尖頂寬簷的魔女帽', 1.3, 'black berry velvet nebula starriver', { min: 2 }),
      helmet: T('打擊頭盔', '亮面護耳打擊頭盔', 1.1, 'pink navy sakura rosegold'),
      minitop: T('迷你禮帽', '附面紗的小禮帽', 1.25, 'black ruby velvet', { min: 2 }),
      tiara: T('后冠', '公主的鑽石后冠', 1.5, 'rosegold diamond gold genesis rainbow', { min: 3 }),
    },
    acc: {
      round: T('圓框墨鏡', '復古圓框太陽眼鏡', .95, 'black pink rosegold gold', { slot: 'face' }),
      heartshades: T('愛心墨鏡', '愛心形狀的鏡片', 1.05, 'red pink hearts diamond', { slot: 'face' }),
      starshades: T('星星眼鏡', '星星形狀的派對眼鏡', 1.05, 'lemon starry aurora rainbow', { slot: 'face' }),
      glasses: T('細框眼鏡', '文青細框眼鏡', .8, 'black rosegold', { slot: 'face' }),
      stickers: T('臉頰貼紙', '亮晶晶的臉頰貼紙', .85, 'pink hearts starry', { slot: 'face' }),
      masq: T('舞會面具', '鑲羽毛的舞會面具', 1.3, 'velvet rosegold phoenix starriver', { slot: 'face', min: 3 }),
      pearls: T('珍珠項鍊', '一圈圓潤的珍珠', 1.1, 'white pearl diamond', { slot: 'neck' }),
      choker: T('頸鍊', '中間鑲寶石的頸鍊', .95, 'black velvet ruby sapphire', { slot: 'neck' }),
      ribbon: T('領口蝴蝶結', '甜美的大蝴蝶結', .85, 'red pink candy tartan', { slot: 'neck' }),
      scarf: T('圍巾', '柔軟的針織圍巾', .9, 'cream red tartan frost', { slot: 'neck' }),
      medal: T('冠軍獎牌', '掛在胸前的獎牌', 1.1, 'red sapphire gold genesis', { slot: 'neck' }),
      headphones: T('頭戴耳機', '掛在頸上的大耳機', 1.05, 'white pink lilac rosegold', { slot: 'neck' }),
      pendant: T('寶石墜鍊', '心形寶石墜鍊', 1.2, 'ruby sapphire emerald diamond eternal', { slot: 'neck' }),
      cape: T('斗篷', '連帽小斗篷', 1.15, 'red cream velvet berry starriver', { slot: 'back' }),
      backpack: T('小背包', '圓圓的小背包', .9, 'pink cream lemon paw', { slot: 'back' }),
      angelwings: T('天使之翼', '潔白的羽翼', 1.4, 'white angel genesis', { slot: 'back', min: 3 }),
      butterfly: T('蝶翼', '閃閃發亮的蝴蝶翅膀', 1.35, 'sakura aurora phoenix rainbow', { slot: 'back', min: 3 }),
      fairy: T('精靈翅膀', '透明的精靈翅膀', 1.3, 'mint pearl diamond starriver', { slot: 'back', min: 3 }),
      bigbow: T('背後大蝴蝶結', '腰後的超大緞帶', 1.1, 'pink red candy pearl', { slot: 'back' }),
      halo: T('光環', '漂浮在頭頂的光環', 1.35, 'gold angel genesis rainbow', { slot: 'back', min: 4 }),
      sweatband: T('護腕', '吸汗毛巾護腕', .75, 'white pink lemon', { slot: 'wrist' }),
      watch: T('細錶', '細錶帶的女錶', .95, 'cream rosegold gold', { slot: 'wrist' }),
      charm: T('幸運手鍊', '掛滿小吊飾的手鍊', 1, 'pink candy hearts', { slot: 'wrist' }),
      pearlbracelet: T('珍珠手鍊', '一串珍珠手鍊', 1.1, 'pearl diamond', { slot: 'wrist', min: 2 }),
      scrunchie: T('髮圈手環', '戴在手上的大腸圈', .75, 'pink polka floral', { slot: 'wrist' }),
      bangle: T('寶石手環', '鑲寶石的手環', 1.15, 'gold diamond eternal', { slot: 'wrist', min: 3 }),
    },
    top: {
      tee: T('修身 T 恤', '合身短袖 T 恤', .8, 'white pink black sky lilac marine candy hearts paw starry'),
      crop: T('短版上衣', '露出腰線的短版上衣', .9, 'white black lemon peach leopard'),
      blouse: T('蝴蝶結襯衫', '領口綁著緞帶的襯衫', 1, 'white cream pink pearl'),
      sailor: T('水手上衣', '大翻領的水手服上衣', 1.05, 'white navy marine sakura'),
      cardigan: T('開襟毛衣', '柔軟的針織開襟衫', .95, 'cream pink lilac mint'),
      offshoulder: T('露肩上衣', '一字領露肩上衣', 1.05, 'white peach floral berry'),
      hoodie: T('貓耳帽 T', '帽子有貓耳朵的帽 T', 1.1, 'gray pink lilac paw nebula'),
      jersey: T('棒球衫', '合身剪裁的棒球球衣', 1.05, 'white pink navy candy tartan sakura gold'),
      cami: T('細肩帶背心', '細肩帶小背心', .75, 'white pink black'),
      puff: T('泡泡袖上衣', '蓬蓬的泡泡袖', 1.05, 'cream lemon floral hearts pearl'),
      qipao: T('旗袍上衣', '立領盤扣的旗袍上衣', 1.2, 'red ruby emerald sapphire', { min: 1 }),
      bolero: T('短外套', '俐落的短版外套', 1.1, 'black denim velvet rosegold'),
      idol: T('舞台外套', '綴滿亮片的偶像外套', 1.35, 'pink rosegold diamond aurora starriver', { min: 3 }),
    },
    bottom: {
      shorts: T('運動短褲', '鬆緊帶運動短褲', .8, 'gray black navy pink'),
      pleated: T('百褶裙', '學院風百褶短裙', .95, 'navy black red tartan candy berry'),
      aline: T('A 字裙', '修飾腿型的 A 字裙', .95, 'cream denim black floral'),
      tutu: T('蓬蓬裙', '多層紗的芭蕾蓬蓬裙', 1.15, 'pink lilac mint pearl starriver'),
      long: T('長裙', '飄逸的及踝長裙', 1.1, 'cream lilac floral sakura velvet'),
      denimshorts: T('牛仔短褲', '反摺褲管的牛仔短褲', .9, 'denim black'),
      leggings: T('內搭褲', '彈性內搭褲', .8, 'black gray berry'),
      culottes: T('寬褲', '垂墜的寬褲', 1, 'cream khaki lilac'),
      baseball: T('棒球褲', '合身七分棒球褲', 1, 'white gray navy pink sakura gold'),
      tiered: T('蛋糕裙', '層層荷葉邊蛋糕裙', 1.15, 'white pink polka floral hearts'),
      jeans: T('牛仔褲', '高腰直筒牛仔褲', 1, 'denim black dusk'),
    },
    socks: {
      ankle: T('短襪', '低筒短襪', .75, 'white pink black'),
      crew: T('中筒襪', '彈性中筒襪', .85, 'white pink lilac lemon'),
      knee: T('長筒襪', '可愛的長筒襪', .95, 'white black navy candy starry'),
      thigh: T('過膝襪', '過膝的絕對領域長襪', 1.05, 'white black pink hearts velvet'),
      lace: T('蕾絲短襪', '襪口一圈蕾絲', 1, 'white pink cream pearl'),
      warmers: T('泡泡襪', '堆堆的泡泡襪', .95, 'cream pink lilac'),
      stirrup: T('棒球馬鐙襪', '經典馬鐙開口棒球襪', 1.1, 'navy pink red sakura gold'),
      striped: T('條紋長襪', '彩色條紋長襪', 1, 'candy marine berry'),
    },
    shoes: {
      sneaker: T('球鞋', '經典低筒球鞋', .85, 'white black pink lilac candy paw'),
      hightop: T('高筒鞋', '包覆腳踝的高筒鞋', 1.05, 'white pink hearts starry aurora'),
      cleats: T('釘鞋', '棒球專用釘鞋', 1.1, 'white pink navy rosegold gold'),
      maryjane: T('瑪莉珍鞋', '一字扣帶圓頭鞋', 1, 'black red pink pearl'),
      flats: T('芭蕾鞋', '有蝴蝶結的平底鞋', .9, 'cream pink lilac'),
      platform: T('厚底鞋', '增高的厚底鬆糕鞋', 1.05, 'white black candy leopard'),
      longboots: T('長靴', '過膝長靴', 1.2, 'black leather velvet ruby'),
      rollers: T('溜冰鞋', '四輪復古溜冰鞋', 1.15, 'white pink mint sunset'),
      glass: T('玻璃鞋', '閃耀的水晶玻璃鞋', 1.45, 'diamond aurora eternal', { min: 4 }),
      winged: T('飛翼鞋', '鞋邊長出小翅膀', 1.4, 'angel gold genesis rainbow', { min: 4 }),
    },
    gloves: {
      mitt: T('野手手套', '內野手牛皮手套', 1, 'leather pink white red candy pearl rosegold gold rainbow'),
      catcher: T('捕手手套', '厚實的捕手手套', 1.1, 'leather pink lilac emerald sakura'),
      first: T('一壘手套', '長型一壘手手套', 1.05, 'leather cream navy sapphire'),
      paw: T('貓掌手套', '肉球造型手套', 1.2, 'cream pink paw starriver eternal'),
      heart: T('愛心手套', '愛心造型的手套', 1.25, 'red pink hearts ruby diamond'),
    },
    bat: {
      wood: T('木棒', '白蠟木實心球棒', .9, 'natural pink cream'),
      metal: T('鋁棒', '輕量合金鋁棒', 1, 'pink lilac mint rosegold gold'),
      pro: T('職業長棒', '職業選手用的楓木長棒', 1.1, 'natural black ruby diamond'),
      candy: T('拐杖糖棒', '紅白相間的拐杖糖', 1.05, 'red candy'),
      lollipop: T('棒棒糖棒', '彩色漩渦棒棒糖', 1.1, 'pink berry rainbow'),
      fish: T('鮪魚棒', '一整條鮪魚造型的球棒', 1.2, 'sky ocean gold'),
      parasol: T('洋傘棒', '蕾絲洋傘造型球棒', 1.15, 'cream floral sakura pearl'),
      wand: T('魔法杖棒', '頂端鑲星星的魔杖球棒', 1.4, 'velvet diamond starriver eternal', { min: 3 }),
      heart: T('愛心權杖', '巨大愛心的權杖', 1.45, 'ruby rosegold genesis', { min: 3 }),
      beam: T('光束球棒', '能量凝聚的光之球棒', 1.5, 'aurora phoenix galaxy rainbow', { min: 4 }),
    },
    set: {
      cheer: T('啦啦隊服', '彩球與百褶裙的啦啦隊服', 1, 'red navy pink sapphire', { min: 1 }),
      tennis: T('網球裙裝', '白色網球洋裝', 1, 'white mint lilac', { min: 1 }),
      sailor: T('水手服', '經典水手服套裝', 1.05, 'navy white sakura', { min: 1 }),
      maid: T('咖啡廳制服', '荷葉邊圍裙洋裝', 1.1, 'black pink lilac', { min: 2 }),
      qipao: T('旗袍', '開衩的長旗袍', 1.15, 'red emerald sapphire gold', { min: 2 }),
      kimono: T('振袖和服', '長袖擺的華麗和服', 1.2, 'sakura ruby emerald', { min: 2 }),
      catsuit: T('貓咪布偶裝', '毛茸茸的貓咪連身裝', 1.05, 'cream gray paw', { min: 2 }),
      idol: T('偶像舞台裝', '亮片與蓬裙的舞台裝', 1.25, 'pink rosegold aurora', { min: 2 }),
      magical: T('魔法少女', '緞帶與星星的變身禮服', 1.3, 'hearts sakura starriver', { min: 2 }),
      lolita: T('甜點洛麗塔', '層層蕾絲的蛋糕洋裝', 1.2, 'cream pink berry', { min: 2 }),
      princess: T('公主禮服', '蓬蓬的公主舞會禮服', 1.4, 'pink sapphire gold diamond eternal', { min: 3 }),
      ice: T('冰晶女皇', '冰雪結晶的拖地禮服', 1.4, 'frost diamond aurora', { min: 3 }),
      bride: T('純白婚紗', '長頭紗的純白婚紗', 1.45, 'pearl angel genesis', { min: 3 }),
    },
  },
}

// 名人款有獨立名稱與說明。
const SIGNATURE = {
  'm-bat-beam-thunder': ['九霄雷霆棒', '揮棒的瞬間會劈下閃電。全伺服器最想要的男款球棒'],
  'm-bat-dragonbone-chaos': ['混沌龍骨棒', '用遠古混沌龍的脊骨磨成'],
  'm-set-emperor-chaos': ['混沌龍皇戰袍', '傳說中統一球界的龍皇所穿，連空氣都會震動'],
  'm-set-emperor-gold': ['金龍皇帝戰袍', '金龍盤身，帝王專屬'],
  'm-hat-crown-rainbow': ['萬色帝王冠', '每一顆寶石都在變色'],
  'm-acc-halo-genesis': ['創世神光環', '只有真正的球場之神戴得起'],
  'm-shoes-rocket-chaos': ['混沌噴射靴', '盜壘時會留下一道紅色火焰'],
  'm-gloves-mitt-rainbow': ['彩虹神光手套', '接殺的瞬間整個球場都看得見'],
  'f-set-princess-eternal': ['永恆花嫁公主禮服', '一走動就落下永不凋謝的花瓣'],
  'f-set-ice-aurora': ['極光冰晶女皇', '裙擺流動著極光'],
  'f-set-bride-genesis': ['創世聖光婚紗', '聖光環繞的夢幻婚紗'],
  'f-bat-wand-starriver': ['星河魔法杖棒', '揮出去的每一球都拖著流星'],
  'f-bat-beam-rainbow': ['七彩光束球棒', '彩虹能量凝聚成的球棒'],
  'f-hat-tiara-rainbow': ['彩虹女神后冠', '每一個角度都閃著不同顏色'],
  'f-acc-butterfly-rainbow': ['幻彩蝶翼', '會變色的全息蝴蝶翅膀'],
  'f-shoes-glass-eternal': ['永恆玻璃鞋', '午夜十二點也不會消失'],
  'f-gloves-mitt-rainbow': ['彩虹神光手套', '接殺的瞬間整個球場都看得見'],
}

// 熱賣與新品標籤，讓逛街更有目標。
const BADGES = {
  hot: ['m-top-varsity-gold', 'm-bat-beam-thunder', 'm-hat-cap-gold', 'm-acc-dragonwings-dragon', 'm-shoes-cleats-gold',
    'f-set-princess-eternal', 'f-top-idol-diamond', 'f-acc-butterfly-rainbow', 'f-hat-catears-paw', 'f-bat-wand-starriver',
    'm-gloves-paw-paw', 'f-gloves-paw-paw', 'm-acc-medal-gold', 'f-acc-medal-gold'],
  new: ['m-set-emperor-chaos', 'm-acc-mechwings-thunder', 'm-bat-fish-gold', 'm-hat-catbeanie-nebula',
    'f-set-ice-aurora', 'f-acc-fairy-starriver', 'f-bat-lollipop-rainbow', 'f-shoes-rollers-sunset'],
}

// 每種性別各給一套基本款，讓角色不會沒衣服穿。
export const STARTERS = {
  m: ['m-top-tee-white', 'm-bottom-shorts-gray', 'm-socks-crew-white', 'm-shoes-sneaker-white', 'm-gloves-mitt-leather', 'm-bat-wood-natural'],
  f: ['f-top-tee-white', 'f-bottom-shorts-gray', 'f-socks-crew-white', 'f-shoes-sneaker-white', 'f-gloves-mitt-leather', 'f-bat-wood-natural'],
}

function hash(text) {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return (h >>> 0) / 4294967296
}

// 2,980、16,888、128,888 這類順口的價格。
function nicePrice(value, tier) {
  const [lo, hi] = TIERS[tier].range
  let price
  if (value < 1000) price = Math.round(value / 10) * 10
  else if (value < 10000) price = Math.round(value / 100) * 100 - 20
  else if (value < 100000) price = Math.round(value / 1000) * 1000 - 112
  else price = Math.round(value / 10000) * 10000 - 1112
  return Math.min(hi, Math.max(lo, price))
}

function priceOf(id, tier, factor) {
  const [lo, hi] = TIERS[tier].range
  // 做工係數 0.75～1.5 對應稀有度區間的位置，加上一點個別差異。
  const t = Math.min(1, Math.max(0, (factor - .75) / .75 * .82 + hash(id) * .18))
  return nicePrice(lo * (hi / lo) ** t, tier)
}

export const items = []
export const byId = new Map()

for (const g of ['m', 'f']) {
  for (const cat of Object.keys(TEMPLATES[g])) {
    for (const [tpl, spec] of Object.entries(TEMPLATES[g][cat])) {
      for (const themeId of spec.themes) {
        const theme = THEMES[themeId]
        if (!theme) throw new Error('Unknown theme ' + themeId)
        if (theme.g && theme.g !== g) throw new Error(`Theme ${themeId} is not for ${g}`)
        const id = `${g}-${cat}-${tpl}-${themeId}`
        if (byId.has(id)) throw new Error('Duplicate item ' + id)
        // 套裝與高階款式至少是指定的稀有度。
        const tier = Math.max(theme.tier, spec.min ?? 0, cat === 'set' ? 1 : 0)
        const starter = STARTERS[g].includes(id)
        const [signature, story] = SIGNATURE[id] ?? []
        const item = {
          id, g, cat, tpl, theme: themeId, tier,
          slot: cat === 'acc' ? spec.slot : cat,
          name: signature ?? theme.name + spec.name,
          desc: story ?? `${spec.desc}。${theme.desc}。`,
          price: starter ? 0 : priceOf(id, tier, spec.factor + (cat === 'set' ? .25 : 0)),
          starter,
          badge: BADGES.hot.includes(id) ? 'hot' : BADGES.new.includes(id) ? 'new' : signature ? 'limited' : null,
        }
        items.push(item)
        byId.set(id, item)
      }
    }
  }
}
for (const list of Object.values(BADGES)) for (const id of list) if (!byId.has(id)) throw new Error('Unknown badge item ' + id)
for (const id of Object.keys(SIGNATURE)) if (!byId.has(id)) throw new Error('Unknown signature item ' + id)

export const itemsFor = (g, cat) => items.filter(item => item.g === g && (!cat || item.cat === cat))

export function rankFor(value, g = 'm') {
  let index = 0
  for (let i = 0; i < RANKS.length; i++) if (value >= RANKS[i].min) index = i
  const rank = RANKS[index]
  const next = RANKS[index + 1]
  const name = typeof rank.name === 'string' ? rank.name : rank.name[g]
  const nextName = next ? (typeof next.name === 'string' ? next.name : next.name[g]) : null
  return { index, name, color: rank.color, rainbow: !!rank.rainbow, min: rank.min, next: next?.min ?? null, nextName }
}

// 只計算同性別、且部位不衝突的單品。套裝會取代上衣和下衣。
export function wornItems(look) {
  const g = look?.g === 'f' ? 'f' : 'm'
  const worn = {}
  for (const id of Array.isArray(look?.o) ? look.o : []) {
    const item = byId.get(id)
    if (!item || item.g !== g) continue
    worn[item.slot] = item
  }
  if (worn.set) delete worn.top, delete worn.bottom
  return worn
}

export const outfitValue = look => Object.values(wornItems(look)).reduce((sum, item) => sum + item.price, 0)

// 線上傳遞的外觀只保留格式正確的欄位，避免奇怪的資料進入房間。
export function cleanLook(raw) {
  if (!raw || typeof raw !== 'object') return null
  const pick = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0
  const o = Array.isArray(raw.o) ? raw.o.filter(id => typeof id === 'string' && /^[mf]-[a-z]{2,8}-[a-z]{2,14}-[a-z]{2,12}$/.test(id)).slice(0, 14) : []
  return { g: raw.g === 'f' ? 'f' : 'm', s: pick(raw.s, SKINS.length), h: pick(raw.h, 6), c: pick(raw.c, HAIR_COLORS.length), e: pick(raw.e, EYE_COLORS.length), o }
}

// 每天換一批特價商品，台灣時間午夜更新。
export function dealsFor(day, g) {
  const pool = items.filter(item => item.g === g && item.tier >= 2 && !item.starter)
  const picks = []
  const used = new Set()
  for (let i = 0; picks.length < 4 && i < 40; i++) {
    const tier = [2, 3, 4, 5][picks.length]
    const options = pool.filter(item => item.tier === tier && !used.has(item.cat))
    if (!options.length) continue
    const item = options[Math.floor(hash(day + g + i) * options.length)]
    used.add(item.cat)
    picks.push({ id: item.id, off: [20, 25, 30, 15][picks.length] })
  }
  return picks
}
