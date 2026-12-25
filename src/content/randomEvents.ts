import { RandomEventDefinition, SceneDefinition } from '../engine/types';
import { getAgeYears } from '../engine/time';
import { isMajorArcMissed } from '../engine/systems';

export const RANDOM_EVENT_SCENES: Record<string, SceneDefinition> = {
  // ==================== 卷一随机事件（含新增明亮奇遇） ====================
  rand_act1_teahouse_rumor: {
    id: 'rand_act1_teahouse_rumor',
    act: 'act1',
    isRandomEvent: true,
    title: '茶肆残话',
    subtitle: '青岚偶遇',
    location: '青岚城 · 临河茶棚',
    paragraphs: [
      '你在河边茶棚歇脚，邻桌一名独臂老散修喝得半醉，指着万里晴空含混笑道：“都说三千年前长明真仙推开了古天门，可诸位听说过哪位飞升前辈托梦回九州报一声平安吗？没有！三千年一个归人都没有！”',
      '茶博士赶忙上前笑劝他少喝两盅。老散修撇撇嘴，拍了拍腰间干瘪的酒葫芦，问你愿不愿意出十五块下品灵石请他两壶灵米陈酿，换一桩外门听不着的青云旧闻。',
    ],
    choices: [
      {
        id: 'r1_tea_buy',
        label: '出十五灵石请他两壶灵米陈酿，顺势细问三千年飞升旧闻',
        requirement: { minSpiritStones: 15, lockReason: '需灵石 15' },
        insightTags: ['耗灵石', '心境', '九州旧闻'],
        effect: {
          spiritStones: -15,
          mind: 6,
          renown: 2,
          setFlags: { heard_ascension_doubt: true },
        },
        outcome: [
          '十五块下品灵石换来两壶醇冽的十年灵米陈酿。老散修痛饮半壶，左右张望一圈才压低嗓音：“小友敞亮。老朽年轻时替青云宗挑过山泉，听见藏经阁老执事闲谈，说禁地那座飞升碑背面刻着前代掌门留下的细字，提到了三千年灵潮起落与归途不易。”',
          '说完他拎着酒葫芦哼着小曲走了，留你对着微凉茶水思忖良久，随后起身折返喧嚣的青岚长街。',
        ],
        outcomeContinueLabel: '记下酒话 · 折返青岚长街',
        next: '__RETURN__',
      },
      {
        id: 'r1_tea_listen',
        label: '只默默听在耳里，饮尽冷茶便起身告辞',
        insightTags: ['心境微长', '无花费'],
        effect: { mind: 3 },
        outcome: [
          '你不露声色地饮尽盏中冷茶。老散修的话虽带着三分酒气，却勾起了你对九霄云外那片天地的好奇。出了茶棚，你顺着河岸折返青岚长街。',
        ],
        outcomeContinueLabel: '走出茶棚 · 折返青岚长街',
        next: '__RETURN__',
      },
    ],
  },

  rand_act1_fake_pill: {
    id: 'rand_act1_fake_pill',
    act: 'act1',
    isRandomEvent: true,
    title: '街角假丹',
    subtitle: '青岚偶遇',
    location: '青岚东街 · 牌坊下',
    paragraphs: [
      '一名油头粉面的游方道人拉住你衣袖，神秘兮兮地亮出一只紫檀药盒：“小友印堂发亮，乃天生修仙奇才！贫道这枚‘聚气正丹’原价五十灵石，今日有缘，三十灵石结个善缘！”',
      '药香虽浓，却隐隐透着一股劣质甘草混炒蜂蜡的焦苦气。',
    ],
    choices: [
      {
        id: 'r1_pill_expose',
        label: '当众点破这是甘草裹蜡的假丹，顺手从慌乱逃窜的骗子摊上收走真灵石',
        visible: (s) =>
          s.tags.includes('origin_herbalist') ||
          s.tags.includes('origin_orphan') ||
          s.tags.includes('origin_fallen_clan') ||
          s.tags.includes('merchant_manual'),
        insightTags: ['出身/商经专属识破', '灵石与声望'],
        effect: {
          spiritStones: 35,
          renown: 5,
        },
        outcome: [
          (s) =>
            s.tags.includes('origin_fallen_clan')
              ? '你一眼便认出盒底伪造的丹阁落款破绽百出，伸指在丹壳上一刮，冲鼻的生甘草气立刻散了开来！围观路人顿时大哗，那假道人脸色大变，连藏在摊底的三十五块灵石都顾不上收，一溜烟钻进人群逃得无影无踪。'
              : '你伸指在丹壳上一刮，一股冲鼻的生甘草与蜂蜡气立刻散了开来！围观路人顿时大哗，那假道人脸色大变，连藏在摊底的三十五块灵石都顾不上收，一溜烟钻进人群逃得无影无踪。',
          '街坊们纷纷夸你好眼力，你淡笑着收好这笔意外之财，顺着石道折返青岚长街。',
        ],
        outcomeContinueLabel: '收好意外之财 · 折返青岚长街',
        next: '__RETURN__',
      },
      {
        id: 'r1_pill_walk_away',
        label: '淡笑婉拒，修仙界哪有平白掉馅饼的好事',
        insightTags: ['稳妥', '心境'],
        effect: { mind: 4 },
        outcome: [
          '你抽回衣袖连药盒都没看便径直走开。假道人在身后嘀咕了两句“不识货”，很快又去纠缠别的新手散修。你心中更添几分警醒，转道折返青岚长街。',
        ],
        outcomeContinueLabel: '淡然离开 · 折返青岚长街',
        next: '__RETURN__',
      },
      {
        id: 'r1_pill_buy_gamble',
        label: '抱着万一淘到遗珍的心思花三十灵石买下细查',
        requirement: { minSpiritStones: 30, lockReason: '需灵石 30' },
        insightTags: ['耗灵石', '以石博运'],
        effect: {
          spiritStones: -30,
          mind: 2,
        },
        outcome: [
          '走过两条街，你满怀期待地掰开丹丸，里头竟真是一团揉了朱砂的甘草面团！回头再找，牌坊下早已空无一人。这三十灵石买了个刻骨铭心的历练，让你折返青岚长街时双目雪亮了许多。',
        ],
        outcomeContinueLabel: '自认吃亏 · 折返青岚长街',
        next: '__RETURN__',
      },
    ],
  },

  rand_act1_injured_fox: {
    id: 'rand_act1_injured_fox',
    act: 'act1',
    isRandomEvent: true,
    title: '寒林白狐',
    subtitle: '青岚奇遇',
    location: '青岚城外 · 乱石坡',
    paragraphs: [
      '城外林间薄雾未散，你听见草丛中传来微弱呜咽。一只耳尖雪白的小灵狐后腿被猎兽夹夹伤，眼瞳清亮如琥珀，正警惕地盯着你。',
      '它脖颈间松松系着一条褪色的红绳，显是山间通灵的瑞兽。',
    ],
    choices: [
      {
        id: 'r1_fox_save',
        label: '掰开兽夹替它敷上草药，任其欢快归山',
        insightTags: ['正道善因', '心境', '得灵草清心草'],
        effect: {
          righteous: 8,
          mind: 5,
          spiritStones: 20,
          grantMarketGoods: [{ goodId: 'qingxin_herb', qty: 1, unitCost: 20 }],
        },
        outcome: [
          '你放轻动作掰开铁夹，嚼碎路边止血草小心敷在它伤口上。小白狐通人性般蹭了蹭你的掌心，转身窜入林间，不一会儿竟叼来一株带露清心草与一块林间拾得的碎灵玉放在你脚边，回眸轻鸣一声便隐入深雾。',
          '你在城门药铺将碎灵玉折换了二十灵石，又把那株新鲜清心草仔细收入行囊，心情格外舒朗。',
        ],
        outcomeContinueLabel: '携善缘入城 · 折返青岚长街',
        next: '__RETURN__',
      },
      {
        id: 'r1_fox_ignore',
        label: '山野各有缘法，只记下精钢兽夹的灵丝手法后绕道而行',
        insightTags: ['出世定力', '修为与心境'],
        effect: { worldly: -5, might: 4, mind: 5 },
        outcome: [
          '你驻足片刻，未多涉山林因果，只蹲身看清那副兽夹上暗刻的灵丝手法，将这份防身见闻记入心底后踏回青石官道。',
        ],
        outcomeContinueLabel: '记法返道 · 折返青岚长街',
        next: '__RETURN__',
      },
    ],
  },

  rand_act1_rain_merchant: {
    id: 'rand_act1_rain_merchant',
    act: 'act1',
    isRandomEvent: true,
    title: '雨棚药商',
    subtitle: '青岚偶遇',
    location: '城南茶亭 · 骤雨',
    paragraphs: [
      '午后骤雨倾盆，一名浑身湿透的南来药商躲进同一座凉亭，叹气连连：“青州北麓听说起了怪异山瘴，官道查验得紧，我这批清心草一时运不过去，真怕受潮糟蹋了！”',
    ],
    choices: [
      {
        id: 'r1_rain_buy_cheap',
        label: '趁机以二十五灵石低价吃下他手头一捆清心草',
        requirement: { minSpiritStones: 25, lockReason: '需灵石 25' },
        insightTags: ['低价囤货', '青州风声'],
        effect: {
          spiritStones: -25,
          renown: 3,
          grantMarketGoods: [{ goodId: 'qingxin_herb', qty: 1, unitCost: 25 }],
          setFlags: {
            act1_rumor_plague: true,
            bought_rain_herb: true,
          },
        },
        outcome: [
          '药商见有人肯接手，千恩万谢地把油纸裹得严严实实的一捆上好清心草递给你。你摸了摸草叶干爽依旧，日后既可坊市出货，也能留着入洞府丹炉炼丹。',
          '雨势渐收，你背着这捆清心草大步折返青岚长街。',
        ],
        outcomeContinueLabel: '携药入城 · 折返青岚长街',
        next: '__RETURN__',
      },
      {
        id: 'r1_rain_chat',
        label: '分他半壶热茶，只细细打听青州山瘴的来龙去脉',
        insightTags: ['青州风声', '声望与心境'],
        effect: {
          mind: 4,
          renown: 3,
          setFlags: { act1_rumor_plague: true },
        },
        outcome: [
          '半壶热茶下肚，药商打开话匣子，绘声绘色地讲起青州北麓那桩专扰修士、却不伤寻常凡人的奇异山瘴。雨停之后两人抱拳作别，你带着这手新鲜风声折返青岚长街。',
        ],
        outcomeContinueLabel: '雨歇起身 · 折返青岚长街',
        next: '__RETURN__',
      },
    ],
  },

  rand_act1_old_grave: {
    id: 'rand_act1_old_grave',
    act: 'act1',
    isRandomEvent: true,
    title: '山腰古剑刻',
    subtitle: '青岚奇观',
    location: '青岚西郊 · 松崖古石',
    paragraphs: [
      '行过城西青松崖，一块丈余高的孤石上斜斜刻着三道如龙游走的古剑痕，石旁题着八字：“长明二千载，剑意留松风。”',
      '你驻足凝望良久，只觉数百年山风扑面而来。石痕深处竟隐约残留着一缕清越浩然的古老剑意，丝毫不见衰颓。',
    ],
    choices: [
      {
        id: 'r1_grave_comprehend',
        label: '静立崖畔半日，细细体悟前辈留下的清越剑意',
        insightTags: (s) => [
          '修为与心境',
          s.tags.includes('sword_intent_seed') ? '剑意精纯' : '得命格【剑意雏形】',
        ],
        effect: {
          might: 5,
          mind: 5,
          addTags: ['sword_intent_seed'],
        },
        outcome: [
          '你垂手静立松崖半日，闭目感受风过剑痕时的清亮剑鸣。胸口忽然一朗，千年前剑修留给后来者的这一缕浩然锋意落入心田。对着石刻一揖后，你步履轻快地折返青岚长街。',
        ],
        outcomeContinueLabel: '拜别古刻 · 折返青岚长街',
        next: '__RETURN__',
      },
      {
        id: 'r1_grave_salvage',
        label: '默礼过后细看石座暗格，取走前人留赠有缘后辈的三十灵石',
        insightTags: ['得30灵石', '入世'],
        effect: {
          spiritStones: 30,
          worldly: 4,
          mind: 2,
        },
        outcome: [
          '你在石座苔藓下发现一只雕着“赠有缘少年”的小石匣，里头静静躺着三十块品相温润的下品灵石。你恭敬作揖谢过前辈遗泽，收好灵石折返青岚长街。',
        ],
        outcomeContinueLabel: '谢过前辈 · 折返青岚长街',
        next: '__RETURN__',
      },
    ],
  },

  rand_act1_spirit_crane: {
    id: 'rand_act1_spirit_crane',
    act: 'act1',
    isRandomEvent: true,
    title: '青岚灵鹤',
    subtitle: '仙途奇观',
    location: '青岚城北 · 望云亭',
    paragraphs: [
      '晨曦初透云层，一对羽翼如雪的青云护山灵鹤掠过望云亭，清唳声震落满阶晨露。领头灵鹤盘旋半圈，嘴里竟衔着一片带着淡淡丹香的银杏叶，轻轻落在你肩头石栏上。',
      '叶脉间隐约用灵墨写着两行温润吐纳口诀，落款只画了一枚小小的云纹印，想是哪位青云长老兴致所至赠予城中有缘少年的见面礼。',
    ],
    choices: [
      {
        id: 'r1_crane_meditate',
        label: '趁着晨光依叶上口诀吐纳一周天，感受山河清气',
        insightTags: ['修为与心境双升', '耗时两月沉淀'],
        effect: {
          timeMonths: 2,
          might: 6,
          mind: 6,
          righteous: 4,
        },
        outcome: [
          '你依着叶上口诀调匀呼吸，初升朝阳洒满青石栏干，一缕从未有过的清润灵流顺着经脉缓缓化开。此后两月你每日晨起温习此诀，整个人神清气爽，离引气入体又近了一大步。',
        ],
        outcomeContinueLabel: '心旷神怡 · 折返青岚长街',
        next: '__RETURN__',
      },
      {
        id: 'r1_crane_share',
        label: '将口诀抄录一份送与同城清贫散修共参，广结善缘',
        insightTags: ['声望大增', '正道善缘'],
        effect: {
          renown: 8,
          righteous: 8,
          mind: 4,
        },
        outcome: [
          '你记熟口诀后，又用粗纸誊抄数份分给街坊几位苦修无门的少年散修。众人欣喜道谢，你在青岚坊间的好名声也悄悄传开。',
        ],
        outcomeContinueLabel: '广结善缘 · 折返青岚长街',
        next: '__RETURN__',
      },
    ],
  },

  // ==================== 卷二随机事件（明亮仙侠奇观 + 岁月沧桑 + 悬疑伏笔） ====================
  rand_act2_bandit_ambush: {
    id: 'rand_act2_bandit_ambush',
    act: 'act2',
    isRandomEvent: true,
    title: '荒道劫修',
    subtitle: '青岚游历 · 历练',
    location: '青岚官道 · 黑风峡',
    paragraphs: [
      '暮色沉了。黑风峡口三道黑影自崖壁扑落，为首刀疤散修晃着短刃横声喝道：“这年头灵石难挣、丹价又贵，道友识相便留下买路财！”',
    ],
    choices: [
      {
        id: 'r2_bandit_fight_sword',
        label: '催动胸中剑意先发制人，一剑荡开短刃震退劫修',
        visible: (s) => s.tags.includes('sword_intent_seed') || s.might >= 32,
        insightTags: ['实力/剑意压制', '反获灵石与声望'],
        effect: {
          might: 6,
          renown: 6,
          spiritStones: 75,
        },
        outcome: [
          '寒芒乍起！你的剑锋比对方更快三分，一式荡剑震飞为首劫修的短刀，剑气余波在崖石上削出半尺深痕。三名劫修见踢到铁板，骇得丢下储物袋狼狈窜进黑林。',
          '你清点战利品竟得了七十五块灵石，收剑归鞘，从容穿过黑风峡归去。',
        ],
        outcomeContinueLabel: '收剑入鞘 · 归返问途云海',
        bridgeNote: '黑风峡一剑击退三名劫修并反获灵石，你的锋芒已非昔日可比。',
        next: '__RETURN__',
      },
      {
        id: 'r2_bandit_pay',
        label: '孤身在外不欲缠斗，丢出五十灵石买路脱身',
        requirement: { minSpiritStones: 50, lockReason: '需灵石 50' },
        insightTags: ['破财免灾', '稳妥'],
        effect: {
          spiritStones: -50,
          mind: 3,
        },
        outcome: [
          '你面不改色地将五十灵石抛向半空，趁三名劫修伸手抢接的瞬间御风后撤数十丈。对方掂了掂灵石倒也识趣，并未追赶。留得青山在总比意气用事强。',
        ],
        outcomeContinueLabel: '全身而退 · 归返问途云海',
        bridgeNote: '黑风峡破财五十灵石避开缠斗，你愈发觉得实力才是仙途硬道理。',
        next: '__RETURN__',
      },
      {
        id: 'r2_bandit_cangming',
        label: '借识海苍溟一缕古剑威压外放，吓破对方胆魄',
        visible: (s) =>
          s.companions.cang_ming.met &&
          s.companions.cang_ming.stance !== 'rival' &&
          s.companions.cang_ming.stance !== 'estranged' &&
          !s.flags.cangming_sealed,
        insightTags: ['苍溟威压', '零损击退', '灵石与声望'],
        effect: {
          spiritStones: 80,
          might: 6,
          renown: 4,
        },
        outcome: [
          '你微垂眼眸，识海中苍溟嗤笑一声，放出一丝三千年前剑尊的残余威压！轰然间峡谷飞沙走石，三名劫修如遭雷击般双膝一软，惊呼“前辈饶命”，丢下八十块灵石连滚带爬逃得没了影。',
          '“几个不成器的剪径小贼，倒也省了本座活动筋骨。”苍溟懒洋洋缩回断玉，你笑着拾起灵石继续上路。',
        ],
        outcomeContinueLabel: '借威退敌 · 归返问途云海',
        bridgeNote: '苍溟一缕剑威便惊散黑风峡群匪，让你白赚了八十灵石。',
        next: '__RETURN__',
      },
      {
        id: 'r2_bandit_hard_escape',
        label: '拼着受些轻伤硬撼破围，绝不低头交石',
        insightTags: ['以战养勇', '修为与心境'],
        effect: {
          timeMonths: 4,
          might: 5,
          mind: 4,
        },
        outcome: [
          '一番苦斗，你肩头虽被短刃划开一道浅口，却也一拳震退为首劫修，杀出一条出路遁出峡谷。此后静养四月方愈，实战胆魄倒更凝实了。',
        ],
        outcomeContinueLabel: '养伤初愈 · 归返问途云海',
        bridgeNote: '黑风峡苦战脱身休养四月，伤愈之后气海反倒凝练了几分。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_old_acquaintance: {
    id: 'rand_act2_old_acquaintance',
    act: 'act2',
    isRandomEvent: true,
    title: '故人白头',
    subtitle: '青岚游历 · 岁月沧桑',
    location: '青州官道 · 老渡口',
    paragraphs: [
      (s) => {
        const bondText = s.tags.includes('origin_fallen_clan')
          ? '昔年常伴你跑马放纸鸢的家仆之子'
          : s.tags.includes('origin_orphan')
          ? '昔年在青岚水巷一块抢热饼的旧友'
          : s.tags.includes('origin_scout')
          ? '早年在北境营外替军马割草的同乡'
          : '年少时与你同龄、曾一起在村口爬树掏鸟的旧友';
        return `你在老渡口等船时，撑篙的船夫反复偷瞄了你好几眼，忽然颤巍巍地试探着喊出你的小名。你定睛细看，竟是${bondText}。`;
      },
      (s) => {
        const ageYears = getAgeYears(s.ageMonths);
        const spanText =
          ageYears >= 46
            ? '数十载光阴。'
            : ageYears >= 26
            ? '十余载光阴。'
            : '不过数载光阴。';
        const agedDesc =
          ageYears >= 26
            ? '他早已弯了脊梁、两鬓生霜'
            : '他终日顶风冒雨撑船谋生，已弯了脊梁、眼角爬满风霜';
        const faceText = s.tags.includes('origin_orphan')
          ? '当年水巷分别时的年轻模样'
          : '当年离乡时的年轻模样';
        return `${spanText}${agedDesc}，而你立在船头衣袂生风，面容竟还停在${faceText}。他局促搓着手连声改口唤你“仙师”，那只手终究没敢拍上你的肩。`;
      },
    ],
    choices: [
      {
        id: 'r2_old_gift',
        label: '像当年一样坐到船尾陪他喝半壶浊酒，临岸悄悄塞下三十灵石银钱',
        requirement: { minSpiritStones: 30, lockReason: '需灵石 30' },
        insightTags: ['耗 30 灵石', '红尘长情', '心境大进'],
        effect: {
          spiritStones: -30,
          mind: 10,
          worldly: 10,
          righteous: 6,
          logSummary: '于老渡口偶遇早衰的年少旧友，方知“仙凡殊途”四字之悠长。',
        },
        outcome: [
          (s) => {
            const placeText = s.tags.includes('origin_orphan')
              ? '水巷里'
              : s.tags.includes('origin_fallen_clan')
              ? '旧宅坊里'
              : s.tags.includes('origin_scout')
              ? '北境乡里'
              : '村里';
            return `你笑着拉他坐下，自己拔开酒塞先灌了一口。几盏浊酒下去，老友拘谨的眉眼渐渐舒展，絮絮说起${placeText}谁家娶了亲、添了胖小子。靠岸时你悄悄把三十灵石折成的银票压在船舱蓑衣下，站在芦苇荡边目送乌篷船摇远。`;
          },
          '江风吹过，芦苇伏了一片。你立在渡口，看着那条乌篷船摇进温柔暮色。',
        ],
        outcomeContinueLabel: '目送孤舟 · 归返问途云海',
        bridgeNote: '老渡口与年少旧友共饮半壶浊酒，江风温柔，让你道心沉淀良多。',
        next: '__RETURN__',
      },
      {
        id: 'r2_old_sigh',
        label: '温和微笑放下丰厚船资离去，长生路上本就各自安好',
        insightTags: ['出世定力', '心境'],
        effect: {
          mind: 8,
          worldly: -8,
        },
        outcome: [
          '你温和地摇了摇头，未再勾起他太多尘缘旧绪，只在船头多留了几倍船资便踏岸离去。回头时，他正笑着向你的方向远远挥手。',
        ],
        outcomeContinueLabel: '踏岸远行 · 归返问途云海',
        bridgeNote: '老渡口重逢年少旧友，令你愈发体会到漫长仙途的悠远。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_sky_omen: {
    id: 'rand_act2_sky_omen',
    act: 'act2',
    isRandomEvent: true,
    title: '夜雨星沙',
    subtitle: '青岚游历 · 星象奇观',
    location: '青岚荒原 · 观星坡',
    paragraphs: [
      '入夜后微雨初歇，整片青岚荒原忽被一片柔和的银白星光映亮。抬头望去，高空云层深处竟飘落点点如萤火般的灰白星沙，落在掌心微温，隐约能嗅到一缕清雅古墨的焦香。',
      '半刻钟后星光敛去，唯有几片没完全烧尽的灰白微屑落在草尖，顺着微弱灵流飘向青州北麓深山的方向。',
    ],
    choices: [
      {
        id: 'r2_omen_eye',
        label: '以天生异瞳凝视星沙落向，记下北麓古阵的微光方位',
        visible: (s) => s.tags.includes('spirit_eyes'),
        insightTags: (s) => [
          '天生异瞳专属',
          '心境大进',
          s.completedThreads.includes('thread_ancient_vein') ||
          isMajorArcMissed(s, 'act2', 'thread_ancient_vein')
            ? '印证北麓古阵星象'
            : '引出古脉线索',
        ],
        effect: (s) => ({
          mind: 12,
          setFlags: {
            ancient_vein_disturbed: true,
            r2_omen_vein_done: s.completedThreads.includes('thread_ancient_vein'),
            r2_omen_vein_missed: isMajorArcMissed(s, 'act2', 'thread_ancient_vein'),
          },
          activateThreads:
            s.completedThreads.includes('thread_ancient_vein') ||
            isMajorArcMissed(s, 'act2', 'thread_ancient_vein')
              ? []
              : ['thread_ancient_vein'],
        }),
        outcome: [
          '双目微热，你借着天生异瞳看清了奇景：那飘落的银白星沙分明在呼应青州北麓地底某座沉睡古阵，残灰上甚至闪过半笔似曾相识的古老篆字！',
          (s) =>
            s.flags.r2_omen_vein_done
              ? '星光消散，你轻轻舒出一口气。方才所见再度印证了青州北麓地底接引古阵的奥妙，九霄之上果然藏着前人留书。'
              : s.flags.r2_omen_vein_missed
              ? '星光消散，你轻轻舒出一口气。北麓古脉虽已暂封，方才那一瞥却让你记住了星沙呼应的玄奇方位。'
              : '星光消散，你拭去眼角清露，心中已多了一条想去青州北麓古脉亲眼探访的念想。',
        ],
        outcomeContinueLabel: '记下星位 · 归返问途云海',
        bridgeNote: '夜雨星沙飘落之际，你的异瞳看清了青州北麓古脉阵纹的呼应方向。',
        next: '__RETURN__',
      },
      {
        id: 'r2_omen_steady',
        label: '收起一撮微温星灰细细感悟，记下这一夜星海奇景',
        insightTags: ['心境', '修为'],
        effect: {
          mind: 7,
          might: 4,
          setFlags: { ancient_vein_disturbed: true },
        },
        outcome: [
          '那点灰白星沙在你指尖化作一缕极轻的清气散去，竟让人神魂为之一清。你仰望重归深蓝的夜穹，愈发好奇三千年前推开天门的前辈们，如今究竟在星河彼岸过着怎样的光景。',
        ],
        outcomeContinueLabel: '仰望星河 · 归返问途云海',
        bridgeNote: '荒原夜遇银白星沙飘落，让你对九霄彼岸的奥秘生出无限向往。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_jade_gamble: {
    id: 'rand_act2_jade_gamble',
    act: 'act2',
    isRandomEvent: true,
    title: '暗市赌石',
    subtitle: '青岚游历 · 商机',
    location: '青岚坊市 · 碎玉摊',
    paragraphs: [
      '坊市角落围了一圈修士，一名采矿老汉正叫卖三块沾满灰泥的古脉原石，声称是从老矿深处挖出来的，每块一口价六十灵石，切开全凭眼力与运气。',
    ],
    choices: [
      {
        id: 'r2_jade_see_through',
        label: (s) => {
          const sources: string[] = [];
          if (s.tags.includes('spirit_eyes')) sources.push('天生异瞳');
          if (s.tags.includes('merchant_manual')) sources.push('货殖商经');
          if (
            s.companions.cang_ming.met &&
            s.companions.cang_ming.stance !== 'rival' &&
            s.companions.cang_ming.stance !== 'estranged' &&
            !s.flags.cangming_sealed
          ) {
            sources.push('苍溟眼力');
          }
          return `借${sources.join('与') || '敏锐眼力'}挑中最不起眼的那块灰石买下切开`;
        },
        visible: (s) =>
          s.tags.includes('spirit_eyes') ||
          s.tags.includes('merchant_manual') ||
          (s.companions.cang_ming.met &&
            s.companions.cang_ming.stance !== 'rival' &&
            s.companions.cang_ming.stance !== 'estranged' &&
            !s.flags.cangming_sealed),
        requirement: { minSpiritStones: 60, lockReason: '需灵石 60' },
        insightTags: ['稳赚盈余', '高额灵石回报'],
        effect: {
          spiritStones: 130,
          renown: 6,
        },
        outcome: [
          '你指尖点中角落那块布满铁锈纹的灰皮原石，干脆付了六十灵石。石刀落下不过三寸，满棚顿时亮起澄澈碧光，石心竟裹着一拳大小的上品地心灵晶！',
          '旁观玉商当场高价收走，除去本钱净赚一百三十块灵石。满场惊叹声里，你拱手致意，从容隐入长街。',
        ],
        outcomeContinueLabel: '满载而归 · 归返问途云海',
        bridgeNote: '坊市赌石一刀切出地心灵晶净赚百余灵石，手头顿时宽裕不少。',
        next: '__RETURN__',
      },
      {
        id: 'r2_jade_try_luck',
        label: '花六十灵石凭直觉挑一块试试手气',
        requirement: { minSpiritStones: 60, lockReason: '需灵石 60' },
        insightTags: ['盈亏自负', '可能切垮'],
        effect: (s) => {
          const won = (s.totalActions + s.seasonIndex) % 2 === 0;
          return {
            spiritStones: won ? 35 : -30,
            mind: won ? 2 : 5,
            setFlags: { r2_jade_won: won },
          };
        },
        outcome: [
          (s) =>
            s.flags.r2_jade_won
              ? '石屑纷飞，好在运气不差，里头切出一块成色温润的中品灵玉，转手扣掉本钱倒也净赚三十五灵石。你见好就收，笑着离开了碎玉摊。'
              : '石刀一路剖到石心，里头只嵌着一指宽的杂色废玉，连本钱都只折回了一半，净亏三十灵石。你暗笑自己手痒，拍去衣尘离开摊位，反倒长了几分定力。',
        ],
        outcomeContinueLabel: (s) =>
          s.flags.r2_jade_won ? '见好就收 · 归返问途云海' : '引以为戒 · 归返问途云海',
        bridgeNote: (s) =>
          s.flags.r2_jade_won
            ? '坊市赌石小赚一笔，倒也算旅途中的一桩乐事。'
            : '坊市赌石切垮小亏一笔，更觉还是真本事靠得住。',
        next: '__RETURN__',
      },
      {
        id: 'r2_jade_pass',
        label: '十赌九输，微笑离开',
        insightTags: ['心境稳健'],
        effect: { mind: 4 },
        outcome: [
          '你负手看了两场旁人切垮叹气的热闹，更觉稳扎稳打方是正途，微笑着转身离去。',
        ],
        outcomeContinueLabel: '转身离去 · 归返问途云海',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_engagement_echo: {
    id: 'rand_act2_engagement_echo',
    act: 'act2',
    isRandomEvent: true,
    title: '旧帖重逢',
    subtitle: '昔年宿缘 · 沧海桑田',
    location: '青岚城 · 望月酒楼',
    paragraphs: [
      (s) => {
        const realmText =
          s.realm === 'qi_peak'
            ? '炼气圆满'
            : s.realm === 'qi_late'
            ? '炼气后期'
            : s.realm === 'qi_mid'
            ? '炼气中期'
            : '炼气初期';
        const sealText = s.flags.kept_clan_seal
          ? '他瞥见你腰间悬着那枚未曾变卖的祖传赤铜家印，神色更是窘迫了几分，'
          : '';
        const agePhrase =
          getAgeYears(s.ageMonths) <= 35 ? '年纪轻轻已踏入' : '如今已踏入';
        return `你在望月酒楼独饮，楼梯口忽然传来一阵局促的请安声。你抬眼望去，认出那人正是当年退你婚约的那家小族家主。他打听到你近来常在此歇脚，特地寻上门来满脸陪笑，见你${agePhrase}${realmText}、在青岚声名鹊起，${sealText}竟想托词赔礼、重提旧好。`;
      },
      '那张泛黄的旧庚帖，其实还压在你行囊最底层。',
    ],
    choices: [
      {
        id: 'r2_eng_burn',
        label: '指尖弹出一缕灵火将旧庚帖烧成飞灰：“前尘已清，不必再提。”',
        insightTags: ['心境圆满', '声望大增', '潇洒了结宿缘'],
        effect: (s) => ({
          mind: 12,
          renown: s.flags.kept_clan_seal ? 16 : 10,
          removeTags: ['broken_engagement'],
          setFlags: { engagement_echo_done: true },
          logSummary: '于望月酒楼焚毁旧日退婚庚帖，前尘意气尽消，道心豁然开朗。',
        }),
        outcome: [
          '幽青灵火在指尖一闪而灭，泛黄庚帖化作细灰飘出雕花木窗。那家主面色涨红，连半句辩解也吐不出，只得拱手退下楼去。',
          (s) =>
            s.flags.kept_clan_seal
              ? '你独饮完最后半盏清茶，顺手按了按腰间完好无损的赤铜家印，昔年郁结在胸口的那点意气也随之散尽。山高水长，你早已走得比他们仰望的高度还要远。'
              : '你独饮完最后半盏清茶，昔年郁结在胸口的那点意气也随之散尽。山高水长，你早已走得比他们仰望的高度还要远。',
        ],
        outcomeContinueLabel: '了却前尘 · 归返问途云海',
        bridgeNote: '望月酒楼一火焚尽旧日退婚庚帖，胸中意气尽消，道心格外通透。',
        next: '__RETURN__',
      },
      {
        id: 'r2_eng_demand_pay',
        label: '淡笑收下他们奉上的八十灵石赔罪礼，从此两不相欠',
        insightTags: ['务实得灵石', '了结宿缘'],
        effect: (s) => ({
          spiritStones: s.flags.kept_clan_seal ? 105 : 80,
          mind: 6,
          removeTags: ['broken_engagement'],
          setFlags: { engagement_echo_done: true },
          logSummary: '受领昔日退婚小族奉上的赔罪礼，一笑泯去旧日尘怨。',
        }),
        outcome: [
          (s) =>
            s.flags.kept_clan_seal
              ? '“旧好就不必提了，但这赔罪礼我倒可以收下。”你指节轻叩腰间赤铜家印，将旧庚帖轻飘飘掷回托盘。对方见旧族骨气未折，生怕失礼，又额外添了二十五灵石凑足一百零五块奉上，这才如蒙大赦般作揖退去。'
              : '“旧好就不必提了，但这赔罪礼我倒可以收下。”你将旧庚帖轻飘飘掷回托盘，顺手拿走了那袋沉甸甸的八十灵石。对方如蒙大赦般连连作揖退去，你也省下口舌，揣着这笔实实在在的破境灵石回了居所。',
        ],
        outcomeContinueLabel: '收礼了账 · 归返问途云海',
        bridgeNote: '昔日退婚小族奉上赔礼后两清，昔年旧事就此翻篇。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_fallen_alchemist: {
    id: 'rand_act2_fallen_alchemist',
    act: 'act2',
    isRandomEvent: true,
    title: '老丹师手札',
    subtitle: '青岚游历 · 奇遇',
    location: '青岚旧巷 · 温润丹坊',
    paragraphs: [
      '丹炉刚熄，巷口须发皆白的老丹师守着青铜炉叹气，见你经过苦笑开口：“暗市廉价残烬丹搅乱了行市，正经药材又涨得厉害，老夫实在周转不开。小友若肯出七十灵石相帮，这两瓶地脉灵膏连同我一辈子整理的筑基炼丹心得一并相赠。”',
    ],
    choices: [
      {
        id: 'r2_alch_help',
        label: '掏出七十灵石助他渡过难关，收下地脉灵膏与炼丹心得',
        requirement: { minSpiritStones: 70, lockReason: '需灵石 70' },
        insightTags: ['耗灵石换实力、心境与地脉灵膏', '正道'],
        effect: {
          spiritStones: -70,
          might: 9,
          mind: 7,
          righteous: 6,
          grantMarketGoods: [{ goodId: 'spirit_marrow_oil', qty: 1, unitCost: 70 }],
        },
        outcome: [
          '老丹师接过七十灵石时，枯瘦的双手微微一暖。他郑重取出温润的【地脉灵膏】与一本写满朱批的丹道手札塞进你怀里，反复叮嘱了三处洞府控火与气海液化的关窍。这些浸着一辈子心血的经验，远非七十灵石可买。',
        ],
        outcomeContinueLabel: '珍藏丹道手札 · 归返问途云海',
        bridgeNote: '得老丹师赠予地脉灵膏与丹道心得，你对洞府炼丹与筑基破境多了几分笃定。',
        next: '__RETURN__',
      },
      {
        id: 'r2_alch_pass',
        label: '拱手致意，婉拒离去',
        insightTags: ['保留灵石'],
        effect: { mind: 2 },
        outcome: [
          '你心知自己也正值攒灵石筑基的紧要关头，只得叹息一声拱手告别。',
        ],
        outcomeContinueLabel: '轻叹离开 · 归返问途云海',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_mortal_funeral: {
    id: 'rand_act2_mortal_funeral',
    act: 'act2',
    isRandomEvent: true,
    title: '青州药车',
    subtitle: '青岚游历 · 世局线索',
    location: '青州南郊 · 山村道旁',
    paragraphs: [
      '官道旁停着两辆盖着油布的运药马车，几名青州药童正神色焦急地给路边一位高热不退的散修灌汤药。车夫抹着汗叹道：“北麓山谷不知从哪漏出怪异山瘴，但凡测出灵根、修过气的孩童和散修一吸就发高热；可村里天生没有灵根的寻常百姓天天在田里干活，反倒一点事也没有！”',
    ],
    choices: [
      {
        id: 'r2_funeral_investigate',
        label: '记下这违背常理的怪事，动念前往青州杏林帮苏知微一探究竟',
        insightTags: ['心境', '开启青州山瘴药荒之局'],
        effect: (s) => ({
          mind: 6,
          righteous: 5,
          setFlags: { arc_plague_active: true },
          activateThreads:
            s.completedThreads.includes('thread_qingzhou_plague') ||
            isMajorArcMissed(s, 'act2', 'thread_qingzhou_plague')
              ? []
              : ['thread_qingzhou_plague'],
        }),
        outcome: [
          '专扰身具灵根之人，天生没有灵根的凡人却安然无恙——这哪里像寻常山岚瘴气，倒更像某些暗坊炼丹漏出的灵灰废气！你暗暗决定，若有余暇务必往青州杏林查明真相。',
        ],
        outcomeContinueLabel: '记下异象 · 归返问途云海',
        bridgeNote: '南郊道旁听闻青州山瘴专扰修士却不伤凡人的奇事，也许该去杏林看看究竟。',
        next: '__RETURN__',
      },
      {
        id: 'r2_funeral_donate',
        label: '赠药童二十灵石添买清热草药，顺道详询山瘴源头',
        requirement: { minSpiritStones: 20, lockReason: '需灵石 20' },
        insightTags: ['耗20灵石', '心境与正道声望', '开启青州山瘴药荒之局'],
        effect: (s) => ({
          spiritStones: -20,
          mind: 8,
          righteous: 10,
          renown: 5,
          worldly: 6,
          setFlags: { arc_plague_active: true },
          activateThreads:
            s.completedThreads.includes('thread_qingzhou_plague') ||
            isMajorArcMissed(s, 'act2', 'thread_qingzhou_plague')
              ? []
              : ['thread_qingzhou_plague'],
        }),
        outcome: [
          '药童千恩万谢收下灵石，低声告诉你：怪瘴最先是从北麓暗坊排烟的溪谷下游飘出来的，城外苏大夫已经连熬了三夜替人施针退热。你记下线索后折返青岚。',
        ],
        outcomeContinueLabel: '辞别药车 · 归返问途云海',
        bridgeNote: '南郊相助药车听得青州山瘴源头，你对杏林医馆之行愈发挂心。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_heart_whisper: {
    id: 'rand_act2_heart_whisper',
    act: 'act2',
    isRandomEvent: true,
    title: '静夜星韵',
    subtitle: '青岚游历 · 道心澄明',
    location: '深夜静室',
    paragraphs: [
      '子夜吐纳时，窗外忽有极轻的一阵天风掠过，你识海里骤然浮起一道浮躁杂念——仿佛有人在耳边催促你不必苦修数百年，不如早早服下速成捷径丹药一步登天。',
      {
        when: (s) => s.tags.includes('old_daoist_talisman'),
        text: '刹那间，怀中当年雨夜古庙老道赠你的暗红护心符微微一亮，将那缕焦躁心魔荡得无影无踪！你恍然想起老道大笑时的话：“莫贪快，慢修稳行，才有底气看清天门彼岸！”',
      },
    ],
    choices: [
      {
        id: 'r2_whisper_talisman',
        label: '借荒庙旧符定住灵台，细细沉淀此番破障悟道',
        visible: (s) => s.tags.includes('old_daoist_talisman'),
        insightTags: ['荒庙旧符护心', '心境大进'],
        effect: {
          mind: 12,
          might: 5,
          removeTags: ['old_daoist_talisman'],
          setFlags: { old_talisman_echo_done: true },
          logSummary: '子夜静室心魔浮躁，昔年荒庙旧符化烟护心，令灵台愈发空明。',
        },
        outcome: [
          '暗红旧符在震散杂念后化作一缕青烟散去，完成了当年雨夜游道留给你的护道善缘。你长舒一口气，灵台竟因这场交锋愈发澄澈坚固。',
        ],
        outcomeContinueLabel: '敛息静坐 · 归返问途云海',
        bridgeNote: '昔年荒庙旧符助你斩去深夜浮躁杂念，道心比先前更稳了一层。',
        next: '__RETURN__',
      },
      {
        id: 'r2_whisper_resist',
        label: '放缓呼吸守住本心清明，将浮躁杂念缓缓化去',
        insightTags: ['心境磨砺'],
        effect: {
          mind: 8,
        },
        outcome: [
          '你按捺住急于求成的躁气，一呼一吸间守住灵台清明。待东方微白时，胸中杂念尽消，反倒提前领悟了筑基问心关的几分门径。',
        ],
        outcomeContinueLabel: '收摄心神 · 归返问途云海',
        bridgeNote: '深夜吐纳化解心魔躁气，道心经此一炼愈发沉稳。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_black_auction_tip: {
    id: 'rand_act2_black_auction_tip',
    act: 'act2',
    isRandomEvent: true,
    title: '酒楼密语',
    subtitle: '青岚游历 · 商机风声',
    location: '青岚城 · 醉仙楼',
    paragraphs: [
      '隔座两名商会管事酒过三巡，压低声音议论，说大坊市近期因各路风波震荡，正统丹药与古碑拓片的价差越来越大，懂得在风波前后低买高卖的修士，短短两载便攒出了一枚上品筑基丹的本钱。',
    ],
    choices: [
      {
        id: 'r2_tip_note',
        label: '替隔壁结了半壶酒钱，换来坊市货单并顺手赚一笔短差',
        insightTags: ['坊市行情提示', '声望与30灵石'],
        effect: {
          renown: 5,
          spiritStones: 30,
          setFlags: { tavern_market_tip: true },
        },
        outcome: [
          '两名管事见你谈吐得体，爽快递来一份坊市紧俏货单，还顺口介绍了一笔转手即赚三十灵石的短差。你拱手谢过，心里已盘算起聚宝阁的行情。',
        ],
        outcomeContinueLabel: '收好货单 · 归返问途云海',
        bridgeNote: '醉仙楼里摸清了青岚大坊行情脉络，手头又添一笔活钱。',
        next: '__RETURN__',
      },
      {
        id: 'r2_tip_buy_talisman',
        label: '趁两人酒酣，出四十灵石顺手吃下他们急抛的一张【破障符】',
        requirement: { minSpiritStones: 40, lockReason: '需灵石 40' },
        insightTags: ['四十灵石趁贱购入破障符', '待涨出货'],
        effect: {
          spiritStones: -40,
          renown: 3,
          grantMarketGoods: [{ goodId: 'po_zhang_talisman', qty: 1, unitCost: 40 }],
          setFlags: { tavern_market_tip: true },
        },
        outcome: [
          '管事正愁手头一张余货懒得回库入账，见你痛快掏出四十灵石便当场画押脱手。这张二阶破障符待大坊波动时转卖，至少能翻出一截差价。',
        ],
        outcomeContinueLabel: '收符离楼 · 归返问途云海',
        bridgeNote: '醉仙楼里以低价吃进一张【破障符】，静待大坊涨价出货。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act2_cloud_tea_gather: {
    id: 'rand_act2_cloud_tea_gather',
    act: 'act2',
    isRandomEvent: true,
    title: '松崖茶会',
    subtitle: '仙途雅事',
    location: '青云山麓 · 听松茶坪',
    paragraphs: [
      '秋晴云净，青云剑宗几位温润随和的内门师兄在山腰茶坪设下散修雅集，以山泉烹煮新采灵茶，邀路过修士不论出身共论吐纳剑理。',
      '山风送来茶香与清越琴音，几名少年修士正兴奋地谈论三千年前初代先贤御剑入云的传说，丝毫不见门户之见。',
    ],
    choices: [
      {
        id: 'r2_tea_spar',
        label: '登坪以木剑与同辈切磋三招，印证炼气剑势',
        insightTags: ['修为与声望双升', '耗时半年切磋沉淀'],
        effect: {
          timeMonths: 6,
          might: 8,
          renown: 6,
          righteous: 5,
        },
        outcome: [
          '木剑相击清脆悦耳，几番点到即止的切磋让你豁然补齐两处运剑滞涩。临别时一位青云师兄赠你一包灵茶，笑约他日筑基后再来山巅对饮。',
        ],
        outcomeContinueLabel: '抱拳作别 · 归返问途云海',
        bridgeNote: '听松茶坪与青云同道以剑会友，修为与人脉皆添一分厚重。',
        next: '__RETURN__',
      },
      {
        id: 'r2_tea_listen',
        label: '静坐松荫品茗听琴，记下长老讲演的灵草配伍之法',
        insightTags: ['心境大进', '得清心草一株'],
        effect: {
          timeMonths: 6,
          mind: 9,
          grantMarketGoods: [{ goodId: 'qingxin_herb', qty: 1, unitCost: 30 }],
        },
        outcome: [
          '一盏灵茶入腹，清气直透灵台。你静静听完外门药堂长老讲完清心草与地脉灵膏的文火配伍之理，临走还领了一株茶坪回礼清心草，正合洞府丹炉之用。',
        ],
        outcomeContinueLabel: '满怀茶香 · 归返问途云海',
        bridgeNote: '听松茶坪品茗听琴，得了清心草与几分炼丹悟性。',
        next: '__RETURN__',
      },
    ],
  },

  // ==================== 卷三 / 卷四新增明亮漫修奇遇 ====================
  rand_act3_beast_tribulation: {
    id: 'rand_act3_beast_tribulation',
    act: 'act3',
    isRandomEvent: true,
    title: '荒泽护鹤',
    subtitle: '九州游历 · 灵兽结缘',
    location: '青州南泽 · 芦花洲',
    paragraphs: [
      '游历青州南泽之际，天际聚起一小片清朗雷云。洲心古柳下，一只羽色如银的百年玄鹤正仰首迎劫，欲褪凡羽化作三阶通灵灵禽，身旁却有两只贪婪的赤尾毒蟒趁虚偷袭。',
    ],
    choices: [
      {
        id: 'r3_crane_guard',
        label: '挥袖布下剑幕逼退毒蟒，替玄鹤护法度过雷劫',
        insightTags: ['正道善缘', '得凝神琥珀与修为心境', '耗时两载游历'],
        effect: {
          timeMonths: 24,
          might: 12,
          mind: 10,
          righteous: 10,
          renown: 8,
          grantMarketGoods: [{ goodId: 'soul_amber', qty: 1, unitCost: 220 }],
        },
        outcome: [
          '剑光掠过芦花，两条毒蟒仓皇潜入深水。三道清雷过后，玄鹤双翼骤生银辉，凌空长鸣三声向你深深颔首，自古柳树洞叼出一块蕴藏灵息的【凝神琥珀】轻放于你袖前，振翅直上云霄。',
        ],
        outcomeContinueLabel: '目送仙鹤入云 · 归返青州',
        bridgeNote: '芦花洲护佑百年玄鹤渡劫化灵，获赠一块温润的【凝神琥珀】。',
        next: '__RETURN__',
      },
      {
        id: 'r3_crane_watch',
        label: '立于远岸观摩灵兽引雷化形之妙，顺势体悟雷火大道',
        insightTags: ['修为与心境大进', '耗时两载'],
        effect: {
          timeMonths: 24,
          might: 15,
          mind: 12,
        },
        outcome: [
          '玄鹤终以羽翼硬抗双蟒与三道天雷成功脱胎换骨。你隔岸细观雷光运转与灵气聚散之妙，对日后结丹渡劫的火候多了几分胸有成竹。',
        ],
        outcomeContinueLabel: '观雷有悟 · 归返青州',
        bridgeNote: '南泽观摩灵鹤化形渡劫，令你对天地雷火法则领悟更深。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act4_star_letter_rain: {
    id: 'rand_act4_star_letter_rain',
    act: 'act4',
    isRandomEvent: true,
    title: '中州星笺雨',
    subtitle: '中州游历 · 星海浪漫奇观',
    location: '中州北岭 · 望星台',
    paragraphs: [
      '秋夜澄澈无云，中州北岭忽然降下一场无声的银灰微雨。那并非寻常尘土，而是数百片闪着微光的灰白残笺——每片残笺落地前都浮现出一瞬模糊墨迹，隐约可见“沧溟星海安好”“吾宗灯火犹在”“待灵潮回涌再会故山”等断续字句。',
      '山崖上几十名金丹、元婴修士停下剑步，仰望着这场跨越三千年的无声来信，竟一时无人舍得开口打破这份辽阔宁静。',
    ],
    choices: [
      {
        id: 'r4_star_rain_sense',
        label: '以金丹神识轻托一片未燃尽的星灰残笺，记下其中星海方位',
        subtext: '归来参悟星意，耗时八载。',
        insightTags: ['修为与心境大进'],
        effect: {
          timeMonths: 96,
          might: 18,
          mind: 20,
          renown: 8,
        },
        outcome: [
          '残笺在神识轻托下多亮了三息，一道浩瀚如银河的剑道韵意缓缓映入识海，随即化作清辉散尽。此后八载你常于夜半回味那一瞬的星海气象，金丹灵光愈发浑圆通透。',
        ],
        outcomeContinueLabel: '胸怀星海 · 归返中州',
        bridgeNote: '北岭夜遇三千年星灰残笺雨，亲眼见到彼岸前辈报平安的断续墨迹，心胸骤然开阔。',
        next: '__RETURN__',
      },
      {
        id: 'r4_star_rain_share',
        label: '将所见断续家书录于玉简公之于众，破除坊间悲观谣传',
        subtext: '编录玉简、遍传诸州，耗时五载。',
        insightTags: ['声望大涨', '正道人心'],
        effect: {
          timeMonths: 60,
          renown: 18,
          mind: 14,
          righteous: 10,
        },
        outcome: [
          '玉简传遍中州三十六城，许多忧心飞升无归的修士读罢长舒一口气，连各大宗门弟子都重燃了潜心问道、仰望星空的志气。',
        ],
        outcomeContinueLabel: '传书四海 · 归返中州',
        bridgeNote: '你将北岭星灰残笺上的平安字句传遍中州，九州仙途士气大振。',
        next: '__RETURN__',
      },
    ],
  },
};

export const RANDOM_EVENTS: RandomEventDefinition[] = [
  { sceneId: 'rand_act1_teahouse_rumor', act: 'act1', weight: 10, once: true },
  { sceneId: 'rand_act1_fake_pill', act: 'act1', weight: 10, once: true },
  { sceneId: 'rand_act1_injured_fox', act: 'act1', weight: 10, once: true },
  { sceneId: 'rand_act1_rain_merchant', act: 'act1', weight: 11, once: true },
  { sceneId: 'rand_act1_old_grave', act: 'act1', weight: 9, once: true },
  { sceneId: 'rand_act1_spirit_crane', act: 'act1', weight: 11, once: true },
  { sceneId: 'rand_act2_bandit_ambush', act: 'act2', weight: 9, once: true },
  {
    sceneId: 'rand_act2_old_acquaintance',
    act: 'act2',
    weight: 12,
    once: true,
    when: (s) => getAgeYears(s.ageMonths) >= 24,
  },
  { sceneId: 'rand_act2_sky_omen', act: 'act2', weight: 12, once: true },
  { sceneId: 'rand_act2_jade_gamble', act: 'act2', weight: 10, once: true },
  { sceneId: 'rand_act2_fallen_alchemist', act: 'act2', weight: 11, once: true },
  { sceneId: 'rand_act2_cloud_tea_gather', act: 'act2', weight: 12, once: true },
  {
    sceneId: 'rand_act2_mortal_funeral',
    act: 'act2',
    weight: 11,
    once: true,
    when: (s) =>
      !s.completedThreads.includes('thread_qingzhou_plague') &&
      !s.truthClues.includes('clue_mortal_blindspot') &&
      !isMajorArcMissed(s, 'act2', 'thread_qingzhou_plague'),
  },
  { sceneId: 'rand_act2_black_auction_tip', act: 'act2', weight: 10, once: true },
  { sceneId: 'rand_act3_beast_tribulation', act: 'act3', weight: 13, once: true },
  { sceneId: 'rand_act4_star_letter_rain', act: 'act4', weight: 14, once: true },
];
