import { ChoiceEffect, GameState, SceneDefinition } from '../engine/types';
import { getAgeYears, toChineseYearNumber, yearsSinceAgeMonths } from '../engine/time';
import { isSuZhiweiAlive } from './companions';
import {
  canCommitMajorArc,
  evaluateCoercion,
  getRemainingMajorArcSlots,
  hasOtherDaoPartner,
  isCompanionHostile,
  isMajorArcMissed,
} from '../engine/systems';
import {
  evaluateTribulationResult,
  getCultivationMethodDef,
  getMaxNurturedRelicLevel,
  getMethodTribulationBonus,
} from '../engine/cultivation';

function nextQiRealm(state: GameState) {
  if (state.realm === 'qi_early') return 'qi_mid' as const;
  if (state.realm === 'qi_mid') return 'qi_late' as const;
  if (state.realm === 'qi_late') return 'qi_peak' as const;
  return state.realm;
}

/** 自上次别过算起，隔了多久再见她病倒 */
function describeSuParting(state: GameState): string {
  const yrs = yearsSinceAgeMonths(
    state.ageMonths,
    state.companions.su_zhiwei.lastSeenAgeMonths
  );
  if (yrs < 1) return '别后又是数月。';
  return yrs === 1 ? '一别又是一年有余。' : `一别已是${yrs === 2 ? '两' : toChineseYearNumber(yrs)}年。`;
}

const ACT2_THREAD_IDS = [
  'thread_sword_trial',
  'thread_blood_pill',
  'thread_qingzhou_plague',
  'thread_ancient_vein',
] as const;

function countActiveAct2Threads(state: GameState): number {
  return ACT2_THREAD_IDS.filter((id) => state.activeThreads.includes(id)).length;
}

export const ACT2_SCENES: Record<string, SceneDefinition> = {
  // ==================== 三大卷二开篇（由卷一终章动态路由） ====================
  act2_opening_qingyun: {
    id: 'act2_opening_qingyun',
    act: 'act2',
    title: '青云外山',
    subtitle: '卷二 · 问途（试剑大势启）',
    location: '青云剑宗 · 外门石阶',
    checkpoint: true,
    checkpointLabel: '卷二初启 · 拜入青云外门',
    paragraphs: [
      '三千六百级青石阶穿云而上，山风卷着松涛与清越剑鸣。{{year}}，身着素青道袍的{{name}}领了外门青铜剑令，成为青云剑宗最年轻的一批炼气弟子。',
      '青云一脉素来清正厚道，可山门近来却暗藏几分不安。刚安顿下来，你便听见{{dormMate}}压低声音议论，说距外门试剑大典不过两载，已有三名急于筑基的外门精英暗服暗市流传的速成劣丹后灵脉灼伤、被执法堂悄然带往后山静思，对外一律称作“下山历练”。',
      {
        when: (s) => s.companions.shen_qingshuang.met,
        text: '傍晚你在剑坪炼气时，一道熟悉白影自竹林间掠过。沈清霜驻足片刻，淡淡抛给你一瓶静心露：“既入了青云，便莫只埋头苦修。外头流进山里的速成劣丹极伤道基，近期若听见后山古碑异响，切勿独自靠近。”',
      },
      {
        when: (s) => !s.companions.shen_qingshuang.met,
        text: '寒风压台。高耸试剑台上一名白衣女修独剑自试，剑过处霜气清冽，台下众弟子交口称道那是内门首座沈清霜，也是宗内唯一敢顶着保守长老压力、执意查清同门丹伤与古碑旧案的人。',
      },
    ],
    choices: [
      {
        id: 'act2_qy_enter_hub',
        label: '记住山中暗流，先理清眼下可行的几条线索与生计',
        insightTags: ['进入问途云海', '修为微升'],
        effect: {
          might: 5,
          mind: 4,
        },
        bridgeNote: '你在青云外山听松居安顿下来，山门丹伤旧案与山下残烬丹风波正双双发酵。',
        next: 'act2_hub',
      },
    ],
  },

  act2_opening_darkmarket: {
    id: 'act2_opening_darkmarket',
    act: 'act2',
    title: '灯火暗市',
    subtitle: '卷二 · 问途（残烬丹局启）',
    location: '青岚城西 · 地下暗市',
    checkpoint: true,
    checkpointLabel: '卷二初启 · 扎根青岚暗市',
    paragraphs: [
      '白日的青岚城属于仙门规矩，入夜后的城西地下长街才属于灵石与机缘。{{year}}，已成炼气修士的{{name}}不再是当年寄人篱下的凡人，推开百宝斋后院那扇沉重的乌木门时，伙计已懂得拱手唤一声“{{honorific}}”。',
      '可暗市眼下正处于风暴眼。一批号称“三成价钱、七成筑基”的残烬速成丹在散修间疯传，惹得仙盟执法队连夜封锁了半条灵药街。另一边，青州方向也不断有流民涌入，称城外起了专令身具灵根者高热萎靡的怪异山瘴。',
      {
        when: (s) => s.companions.xie_wujiu.met,
        text: '二楼雅间里，谢无咎替你斟了盏热茶，眼底藏着冷光：“来得正好。青岚这潭浑水马上要烧开了，跟我联手做一笔大局，还是借机查清那批残烬速成丹到底是谁在背后供货？”',
      },
      {
        when: (s) => !s.companions.xie_wujiu.met,
        text: '屏风后转出一名摇着玄铁折扇的玄衣青年，含笑打量你：“在下百宝斋谢无咎。听闻{{honorific}}在青岚颇有胆识，眼下残烬丹风波将起，不知可愿入雅间共谋几笔大买卖？”',
      },
    ],
    choices: [
      {
        id: 'act2_dm_enter_hub',
        label: '与谢无咎交换消息，开始在暗市风云中谋篇布局',
        insightTags: ['进入问途云海', '谢无咎结缘', '坊市风声'],
        effect: {
          renown: 6,
          setFlags: { xie_market_tip: true },
          companionUpdates: {
            xie_wujiu: {
              meet: true,
              affectionDelta: 8,
              chronicle: '炼气初成时邀你入百宝斋雅间，共议青岚残烬丹与坊市变局。',
            },
          },
        },
        outcome: [
          '雅间茶烟袅袅，你与谢无咎各自摊开手里的风声。残烬丹暴利与仙盟封查，再加上青州传来的怪异山瘴，三桩事明面上各不相干，细算之下却全指向青岚坊市即将倾覆的平衡。',
          '“消息我已经给你铺好了，接下来先动哪颗棋子，全凭{{honorific}}定夺。”谢无咎合扇含笑，命人替你在百宝别院备下一间静室作为落脚点。',
        ],
        outcomeContinueLabel: '步入百宝别院 · 统筹暗流',
        bridgeNote: '自百宝斋雅间议定风向后，暗市残烬丹与青州瘴局两条暗线同时摆在你案前。',
        next: 'act2_hub',
      },
    ],
  },

  act2_opening_wanderer: {
    id: 'act2_opening_wanderer',
    act: 'act2',
    title: '南下青州',
    subtitle: '卷二 · 问途（古脉瘴局启）',
    location: '青州官道 · 暮色长亭',
    checkpoint: true,
    checkpointLabel: '卷二初启 · 散修南下青州',
    paragraphs: [
      '{{year}}，炼气初成的{{name}}背着一口粗铁剑踏入青州地界。',
      '甫一靠近青州城，风中的气息便叫你心头一紧。这片土地的灵气比青岚更淡薄，城外搭起了十余座避疫草棚，病倒的全是身具微弱灵根的游方散修与富户子弟，反倒是天生没有灵根的普通农夫个个安好。',
      '更奇异的是，每逢子夜，青州北麓地底深处便会传出如古钟沉鸣般的低响，似有一座尘封千年的上古阵枢正随山河灵潮隐隐共鸣。',
    ],
    choices: [
      {
        id: 'act2_wd_enter_hub',
        label: '在青州落脚安顿，逐一探查怪疫与地底古脉的真相',
        insightTags: ['进入问途云海', '心境微升'],
        effect: {
          mind: 6,
        },
        bridgeNote: '你在青州城外租下客舍，城外杏林的药烟与北麓夜半的地鸣，都在催着你给出答案。',
        next: 'act2_hub',
      },
    ],
  },

  // ==================== 卷二动态并发枢纽（核心玩法舞台） ====================
  act2_hub: {
    id: 'act2_hub',
    act: 'act2',
    title: '问途云海',
    subtitle: (s) =>
      s.actBeat >= 4
        ? '卷二 · 气海将满，风云汇聚'
        : '卷二 · 暗流并发，择机而行',
    location: (s) =>
      s.flags.act2_primary_route === 'qingyun'
        ? s.flags.qingyun_elders_hostile
          ? '青岚外麓 · 山间客舍'
          : '青云山麓 · 听松居'
        : s.flags.act2_primary_route === 'darkmarket'
        ? isCompanionHostile(s, 'xie_wujiu')
          ? '青岚暗市 · 自赁小院'
          : '青岚暗市 · 百宝别院'
        : '青州城外 · 客舍青灯',
    isHub: true,
    paragraphs: [
      {
        when: (s) => Boolean(s.lastBridgeNote),
        text: (s) => s.lastBridgeNote ?? '',
      },
      {
        when: () => true,
        text: (s) =>
          `光阴似水，转眼已是{{year}}，你今岁已{{age}}岁，修为已至【${
            s.realm === 'qi_peak'
              ? '炼气圆满'
              : s.realm === 'qi_late'
              ? '炼气后期'
              : s.realm === 'qi_mid'
              ? '炼气中期'
              : '炼气初期'
          }】。青岚界域的风浪正围绕着你做过的选择悄然合拢。`,
        again: '{{year}}，你今岁{{age}}岁。',
      },
      (s) => {
        const lines: string[] = [];
        const remSlots = getRemainingMajorArcSlots(s, 'act2');
        if (remSlots > 0) {
          lines.push(
            `【本卷九州大局】青岚界域四方暗流齐涌，你分身乏术，本卷至多尚可亲身介入${remSlots === 1 ? '一' : '两'}处大势；未及插手之地，世局将随光阴自行演进。`
          );
        } else {
          const missed: string[] = [];
          if (isMajorArcMissed(s, 'act2', 'thread_sword_trial')) {
            missed.push('青云保守长老已悄然封山息事，坊间传闻沈清霜因坚持查清古碑旧案暂被罚去后山静思');
          }
          if (isMajorArcMissed(s, 'act2', 'thread_blood_pill')) {
            missed.push('青岚暗市残烬速成丹流散无人遏制，天机商行激进执事趁势攥紧了丹药货源');
          }
          if (isMajorArcMissed(s, 'act2', 'thread_qingzhou_plague')) {
            missed.push(
              isSuZhiweiAlive(s)
                ? '青州怪异山瘴连绵未绝，听闻城外杏林医女独撑数月已积劳成疾'
                : '青州城外杏林旧疫早已熄作陈年旧闻，唯老杏树下留下一座素碑与尘封医案'
            );
          }
          if (isMajorArcMissed(s, 'act2', 'thread_ancient_vein')) {
            missed.push('青州北麓枯脉悄然塌陷，地底那道古钟般的回响已被山岩彻底埋死');
          }
          if (missed.length > 0) {
            lines.push(`【分身乏术 · 世局余波】${missed.join('；')}。`);
          }
        }
        if (s.activeThreads.includes('thread_sword_trial')) {
          const shenHostile =
            Boolean(s.flags.shen_rival_tension) ||
            s.companions.shen_qingshuang.stance === 'rival' ||
            s.companions.shen_qingshuang.stance === 'estranged';
          const missingLabel = s.tags.includes('qingyun_outer') ? '受丹伤被隐匿的同门' : '受丹伤被隐匿的青云弟子';
          lines.push(
            s.flags.sword_arc_step1
              ? shenHostile
                ? `【青云试剑案】${missingLabel}究竟去了何处，线索直指后山禁地飞升古碑。寒松林既已不欢而散，月晦之夜你便只凭自己摸上禁地。`
                : `【青云试剑案】${missingLabel}究竟去了何处，线索已指向后山禁地，沈清霜正暗中约你一探飞升古碑。`
              : '【青云试剑案】外门试剑大典渐近，几名待筑基弟子的离奇伤病与隐匿令山中人心浮动。'
          );
        }
        if (s.activeThreads.includes('thread_blood_pill')) {
          lines.push(
            s.flags.blood_arc_step1
              ? '【青岚残烬丹局】残烬丹坊的幕后执事与百宝斋密账已现端倪，仙盟执法队与暗市的最终碰撞一触即发。'
              : s.companions.xie_wujiu.met
              ? '【青岚残烬丹局】暗市残烬速成丹肆虐，坊市丹药行市紊乱，谢无咎正等着看你站向哪一边。'
              : '【青岚残烬丹局】暗市残烬速成丹肆虐，坊市丹药行市紊乱，传闻百宝斋地下秘库正压着这桩黑幕的底账。'
          );
        }
        if (s.activeThreads.includes('thread_qingzhou_plague')) {
          lines.push(
            s.flags.plague_arc_step1
              ? isSuZhiweiAlive(s)
                ? '【青州怪疫】瘴势已逼近杏林医馆，苏知微独撑危局、油尽灯枯，急需灵药或断然决断。'
                : '【青州怪疫】城外杏林医馆旧瘴早已成尘，遗留素碑脉案正待了结。'
              : isSuZhiweiAlive(s)
              ? '【青州怪疫】城外山瘴愈演愈烈，唯独天生没有灵根的普通凡人安然无恙，透着说不出的蹊跷。'
              : '【青州怪疫】数十载光阴匆匆而过，当年青州怪疫旧案仍封存于城外杏林素碑之下。'
          );
        }
        if (s.activeThreads.includes('thread_ancient_vein')) {
          lines.push(
            s.flags.vein_arc_step1
              ? s.relics.includes('charred_jade_relic') && s.companions.cang_ming.met
                ? '【青州古脉】北麓地底的上古青铜接引残阵已露冰山一角，断玉与古阵的共鸣直指三千年前长明元年远航旧事。'
                : '【青州古脉】北麓地底的上古青铜接引残阵已露冰山一角，岩壁深处残留的太古剑息直指长明元年旧事。'
              : '【青州古脉】北麓地底夜夜传来古钟般的低鸣，荒废古脉深处似藏着三千年前的遗迹。'
          );
        }
        return lines.length > 0
          ? lines
          : '青岚几桩大风波暂告段落，你的气海鼓荡不息，筑基大关已然迫在眉睫。';
      },
      (s) => `【坊市风声】${s.market.rumorText}`,
    ],
    choices: [
      {
        id: 'hub_sword_1',
        category: 'story',
        label: (s) =>
          s.tags.includes('qingyun_outer')
            ? '赴青云山试剑台，探查同门丹伤疑云与沈清霜的隐秘调查'
            : '赴青云山试剑台，探查青云弟子丹伤疑云与沈清霜的隐秘调查',
        subtext: (s) =>
          s.tags.includes('qingyun_outer')
            ? '外门试剑大典将近，松林剑坪下藏着外门同门丹伤与古碑的端倪（占本卷 1 处大局席位）。'
            : '外门试剑大典将近，松林剑坪下藏着青云弟子丹伤与古碑的端倪（占本卷 1 处大局席位）。',
        visible: (s) =>
          s.activeThreads.includes('thread_sword_trial') &&
          !s.flags.sword_arc_step1 &&
          canCommitMajorArc(s, 'act2', 'thread_sword_trial'),
        insightTags: ['青云秘辛', '故人同行', '本卷大局席位'],
        effect: {
          timeMonths: 16,
          beatDelta: 1,
          commitMajorArc: { act: 'act2', threadId: 'thread_sword_trial' },
        },
        next: 'act2_arc_sword_1',
      },
      {
        id: 'hub_sword_2',
        category: 'story',
        label: (s) =>
          s.flags.shen_rival_tension ||
          s.companions.shen_qingshuang.stance === 'rival' ||
          s.companions.shen_qingshuang.stance === 'estranged'
            ? '月晦夜独自摸上青云后山飞升碑，强探三千年无归之谜'
            : '夜探青云后山飞升碑，与沈清霜共揭三千年无归之谜',
        subtext: '月晦无光，正是潜入青云后山禁地查验古碑背面的良机。',
        visible: (s) =>
          s.activeThreads.includes('thread_sword_trial') && Boolean(s.flags.sword_arc_step1),
        insightTags: ['飞升古碑', '星海秘闻', '关键抉择'],
        effect: { timeMonths: 18, beatDelta: 1 },
        next: 'act2_arc_sword_2',
      },
      {
        id: 'hub_blood_1',
        category: 'story',
        label: (s) =>
          s.companions.xie_wujiu.met
            ? '深入青岚地下暗坊，追查残烬速成丹货源与谢无咎的底牌'
            : '循暗市风声潜入百宝斋秘库，追查残烬速成丹幕后货源',
        subtext: '暗市廉价残烬丹已搅乱青岚药价，总账背后的影子渐渐浮出水面（须占本卷一席大局）。',
        visible: (s) =>
          s.activeThreads.includes('thread_blood_pill') &&
          !s.flags.blood_arc_step1 &&
          canCommitMajorArc(s, 'act2', 'thread_blood_pill'),
        insightTags: ['百宝暗潮', '行情剧烈变动', '本卷大局席位'],
        effect: {
          timeMonths: 16,
          beatDelta: 1,
          commitMajorArc: { act: 'act2', threadId: 'thread_blood_pill' },
        },
        next: 'act2_arc_blood_1',
      },
      {
        id: 'hub_blood_2',
        category: 'story',
        label: '直面暗市残烬丹总账，决断揭发清剿、暗拓取证还是与谢无咎反挟商行',
        subtext: '仙盟执法队与暗市势力一触即发，此番落子将改写青岚坊市格局。',
        visible: (s) =>
          s.activeThreads.includes('thread_blood_pill') && Boolean(s.flags.blood_arc_step1),
        insightTags: ['残烬丹总账', '星海秘闻', '灵石与正邪分叉'],
        effect: { timeMonths: 18, beatDelta: 1 },
        next: 'act2_arc_blood_2',
      },
      {
        id: 'hub_plague_1',
        category: 'story',
        label: (s) =>
          !isSuZhiweiAlive(s)
            ? '重返青州城外杏林旧址，凭吊素碑并查验尘封怪疫医案'
            : s.companions.su_zhiwei.met
            ? '驰赴青州城外杏林医馆，探看苏知微与山瘴异象'
            : '驰赴青州城外避疫药棚，查探山瘴异象与守棚凡医',
        subtext: (s) =>
          !isSuZhiweiAlive(s)
            ? '数十年光阴已逝，老杏树下尚存当年山瘴病案与故人遗录（须占本卷一席大局）。'
            : '城外避疫草棚日渐增多，专扰有灵根者的怪异山瘴透着蹊跷（须占本卷一席大局）。',
        visible: (s) =>
          s.activeThreads.includes('thread_qingzhou_plague') &&
          !s.flags.plague_arc_step1 &&
          canCommitMajorArc(s, 'act2', 'thread_qingzhou_plague'),
        insightTags: ['青州瘴局', '星海秘闻', '本卷大局席位'],
        effect: {
          timeMonths: 16,
          beatDelta: 1,
          commitMajorArc: { act: 'act2', threadId: 'thread_qingzhou_plague' },
        },
        next: 'act2_arc_plague_1',
      },
      {
        id: 'hub_plague_2',
        category: 'story',
        label: (s) =>
          isSuZhiweiAlive(s)
            ? '重返青州杏林，应对瘴毒反扑与苏知微的宿命危局'
            : '重返青州杏林空庐，凭吊素碑并收检故人遗笺',
        subtext: (s) =>
          isSuZhiweiAlive(s)
            ? '杏林药火摇曳欲熄，你须在仙途与红尘之间做出决断。'
            : '数十载闭关已错过凡尘一世，空庐药炉前唯余旧笺待收。',
        visible: (s) =>
          s.activeThreads.includes('thread_qingzhou_plague') &&
          Boolean(s.flags.plague_arc_step1),
        insightTags: (s) =>
          isSuZhiweiAlive(s)
            ? ['杏林危局', '续命抉择', '红尘归途']
            : ['杏林旧冢', '故人遗笺', '红尘归途'],
        effect: { timeMonths: 20, beatDelta: 1 },
        next: 'act2_arc_plague_2',
      },
      {
        id: 'hub_vein_1',
        category: 'story',
        label: '孤身潜入青州北麓古老灵脉裂隙，探寻夜半古钟沉鸣之源',
        subtext: '北麓地底夜夜低鸣，荒废的灵脉深处似藏着三千年前的上古星阵（须占本卷一席大局）。',
        visible: (s) =>
          s.activeThreads.includes('thread_ancient_vein') &&
          !s.flags.vein_arc_step1 &&
          canCommitMajorArc(s, 'act2', 'thread_ancient_vein'),
        insightTags: ['北麓古脉', '上古阵纹', '本卷大局席位'],
        effect: {
          timeMonths: 16,
          beatDelta: 1,
          commitMajorArc: { act: 'act2', threadId: 'thread_ancient_vein' },
        },
        next: 'act2_arc_vein_1',
      },
      {
        id: 'hub_vein_2',
        category: 'story',
        label: '再入北麓深谷古阵，唤醒苍溟关于长明元年远航的尘封记忆',
        subtext: '地底古阵剑意未散，三千年前长明古星台旧事正待揭晓。',
        visible: (s) =>
          s.activeThreads.includes('thread_ancient_vein') && Boolean(s.flags.vein_arc_step1),
        insightTags: ['北麓古阵', '星海秘闻', '千年重誓'],
        effect: { timeMonths: 18, beatDelta: 1 },
        next: 'act2_arc_vein_2',
      },
      {
        id: 'hub2_engagement_echo',
        category: 'story',
        label: '望月酒楼独饮，忽见昔日退婚小族家主登门请安',
        subtext: '当年一纸退婚庚帖压在行囊深处，今日旧事主动找上了门。',
        visible: (s) =>
          s.tags.includes('broken_engagement') &&
          !s.flags.engagement_echo_done &&
          s.actBeat >= 1 &&
          countActiveAct2Threads(s) <= 3,
        insightTags: ['退婚旧缘应劫', '心境与灵石'],
        effect: {
          timeMonths: 2,
          setFlags: { engagement_echo_done: true },
          setReturnSceneId: 'act2_hub',
        },
        next: 'rand_act2_engagement_echo',
      },
      {
        id: 'hub2_talisman_echo',
        category: 'story',
        label: '子夜静室吐纳，怀中【荒庙旧符】发烫示警',
        subtext: '识海深处响起诡异温柔的呢喃，疯道人留下的旧符似有异动。',
        visible: (s) => {
          const engVisible =
            s.tags.includes('broken_engagement') && !s.flags.engagement_echo_done;
          return (
            s.tags.includes('old_daoist_talisman') &&
            !s.flags.old_talisman_echo_done &&
            s.actBeat >= 1 &&
            countActiveAct2Threads(s) + (engVisible ? 1 : 0) <= 3
          );
        },
        insightTags: ['荒庙旧符应劫', '心境大进'],
        effect: {
          timeMonths: 2,
          setFlags: { old_talisman_echo_done: true },
          setReturnSceneId: 'act2_hub',
        },
        next: 'rand_act2_heart_whisper',
      },
      {
        id: 'hub2_cultivate',
        category: 'plan',
        label: '闭门潜修炼气气海（苦修 / 租灵眼 / 启聚灵阵盘）',
        subtext: '筑基前至多自主闭关两回，稳步推升炼气小阶。',
        requirement: {
          maxUsesInAct: {
            key: 'cultivate',
            max: 2,
            reason: '气海已臻当前瓶口，单靠闭门枯坐难有寸进，须历风波或直叩筑基',
          },
        },
        insightTags: ['自主潜修', '本卷限二回'],
        next: 'act2_action_cultivate',
      },
      {
        id: 'hub2_errands',
        category: 'plan',
        label: '出城行迹：炼气悬赏、暗桩买讯与山野游历',
        subtext: '接执事堂悬赏赚灵石、去听风酒肆撬开跨线风波，或御风游历青岚山野。',
        insightTags: ['不耗光阴', '悬赏、买讯与游历'],
        next: 'act2_action_errands',
      },
      {
        id: 'hub_open_market',
        category: 'market',
        label: '入青岚大坊与百宝暗拍，查看行市或购置筑基丹与延寿露',
        subtext: '随时入坊查价不耗光阴，行市正随当前青岚与青州风波起伏。',
        insightTags: (s) => {
          const wares = [
            ...(s.relics.includes('foundation_pill') ? [] : ['筑基丹']),
            ...(s.relics.includes('longevity_dew') ||
            s.flags.su_zhiwei_saved_longlife ||
            s.flags.longevity_dew_self_used
              ? []
              : ['延寿露']),
          ];
          return [
            '坊市行商',
            '入坊不耗光阴',
            ...(wares.length > 0 ? [`可购${wares.join('与')}`] : []),
          ];
        },
        next: 'act2_market_grand',
      },
      {
        id: 'hub2_companion_visit',
        category: 'companion',
        label: (s) =>
          Object.values(s.companions).some((c) => c.met)
            ? '抽身寻访故人旧识（论剑 / 访商 / 问药 / 叩玉）'
            : '循已有门路登门拜访（论剑 / 访商 / 问药）',
        subtext: '按已有交情或门路主动登门，不耗光阴即可先行筹度去向。',
        visible: (s) => {
          const canShen =
            (s.companions.shen_qingshuang.met ||
              s.tags.includes('qingyun_outer') ||
              Boolean(s.flags.shen_invited_player)) &&
            s.companions.shen_qingshuang.stance !== 'estranged' &&
            s.companions.shen_qingshuang.stance !== 'rival' &&
            !s.flags.betrayed_shen_at_stele &&
            !s.flags.shen_rival_tension &&
            !isMajorArcMissed(s, 'act2', 'thread_sword_trial');
          const canXie =
            (s.companions.xie_wujiu.met ||
              s.tags.includes('dark_market_broker') ||
              Boolean(s.flags.xie_invited_player) ||
              s.relics.includes('baibao_token')) &&
            s.companions.xie_wujiu.stance !== 'estranged' &&
            s.companions.xie_wujiu.stance !== 'rival';
          const canSu =
            isSuZhiweiAlive(s) &&
            !s.flags.su_zhiwei_fading &&
            !(
              Boolean(s.flags.plague_arc_step1) &&
              s.activeThreads.includes('thread_qingzhou_plague')
            ) &&
            (s.companions.su_zhiwei.met ||
              Boolean(s.flags.arc_plague_active) ||
              Boolean(s.flags.act1_rumor_plague));
          const canCm =
            s.companions.cang_ming.met &&
            s.companions.cang_ming.stance !== 'estranged' &&
            s.companions.cang_ming.stance !== 'rival' &&
            !s.flags.cangming_sealed;
          return canShen || canXie || canSu || canCm;
        },
        insightTags: ['寻访旧识故人'],
        next: 'act2_companion_visit',
      },
      {
        id: 'hub_foundation_gate',
        category: 'breakthrough',
        label: '【闭关筑基】冲击筑基大关，跨越凡仙第二道天堑',
        subtext: (s) => {
          const readiness: string[] = [];
          if (s.relics.includes('foundation_pill')) readiness.push('已备上品筑基丹');
          if (s.relics.includes('broken_gathering_array') && s.spiritStones >= 60) {
            readiness.push('聚灵阵盘配60灵石可启');
          } else if (s.relics.includes('broken_gathering_array')) {
            readiness.push('已备阵盘（尚差60灵石驱动）');
          } else {
            const hasArrayPrereq =
              s.tags.includes('merchant_fame') ||
              s.tags.includes('merchant_manual') ||
              s.tags.includes('dark_market_broker') ||
              s.mind >= 55;
            if (hasArrayPrereq && s.spiritStones >= 220) {
              readiness.push('商道阵理与220灵石齐备可布阵');
            }
          }
          return readiness.length > 0
            ? `当前筹备：${readiness.join(' · ')}。你随时可拍板闭关破境。`
            : '破境凶险，建议先备妥筑基丹与阵盘，或通晓商道阵理且攒足二百二十灵石后再入关。';
        },
        visible: (s) => s.actBeat >= 3 || s.completedThreads.length >= 2 || s.might >= 38,
        insightTags: (s) => [
          '筑基破境关口',
          `当前修为+心境 ${s.might + s.mind}`,
          '无丹硬冲≥95（稳渡≥145）',
          '布阵须商道身份或心境≥55',
        ],
        next: 'act2_foundation_gate',
      },
    ],
  },

  // ==================== 动态坊市与百宝暗拍 ====================
  act2_market_grand: {
    id: 'act2_market_grand',
    act: 'act2',
    title: '青岚大坊与暗拍',
    subtitle: '卷二 · 灵石博弈',
    location: '青岚城 · 聚宝阁与暗市雅间',
    market: {
      venueName: '青岚大坊 · 实时行情与秘宝寄售',
      venueDesc:
        '大势动荡之秋，正是有人倾家荡产、有人一步登天之时。看准风声低买高卖货品，或一掷千金拍下决定命运的稀世奇物。',
      goodsIds: ['qingxin_herb', 'po_zhang_talisman', 'ancient_rubbing', 'spirit_marrow_oil'],
      relicOffers: [
        {
          relicId: 'foundation_pill',
          basePrice: 280,
          category: 'elixir',
          when: (s) => !s.relics.includes('foundation_pill'),
        },
        {
          relicId: 'longevity_dew',
          basePrice: 240,
          category: 'elixir',
          when: (s) =>
            !s.relics.includes('longevity_dew') &&
            !s.flags.su_zhiwei_saved_longlife &&
            !s.flags.longevity_dew_self_used,
        },
        {
          relicId: 'broken_gathering_array',
          basePrice: 150,
          category: 'artifact',
          when: (s) => !s.relics.includes('broken_gathering_array'),
        },
        {
          relicId: 'blood_foundation_pill',
          basePrice: 95,
          category: 'elixir',
          when: (s) =>
            !s.flags.blood_pill_exposed &&
            !s.relics.includes('blood_foundation_pill'),
        },
      ],
    },
    paragraphs: [
      {
        when: () => true,
        text: '聚宝阁内檀香缭绕，玉牌翻动间便是数百灵石易主。隔着一层珠帘，散修们低声交换着青云试剑、暗市封查与青州怪疫的最新风声，每一次消息落地，牌价便随之微颤。',
        again: '聚宝阁檀香依旧，珠帘那头的议价低语时断时续。',
      },
      {
        when: (s) => s.relics.includes('baibao_token'),
        text: (s) =>
          s.companions.xie_wujiu.stance === 'rival' ||
          s.companions.xie_wujiu.stance === 'estranged'
            ? '你亮出【百宝斋玄铁令】，管事瞥了一眼便神色一冷，将木牌推回案沿：“谢少东家早已销了阁下这块铁令的账，今日奇物一律照市价算。”'
            : '你亮出怀中【百宝斋玄铁令】，管事立刻满脸堆笑地奉上香茗，全场奇物按谢少东家吩咐一律予你折让一成半礼遇。',
        again: (s) =>
          s.companions.xie_wujiu.stance === 'rival' ||
          s.companions.xie_wujiu.stance === 'estranged'
            ? '管事推回你的【百宝斋玄铁令】：“谢少东家已销了这块令的账，奇物照市价算。”'
            : '管事认得你怀中的【百宝斋玄铁令】，奇物依例折让一成半。',
      },
      {
        when: (s) => s.spiritStones >= 600,
        text: '你袖中灵石之丰厚，已令阁中几位筑基执事暗暗侧目。放眼整个青岚炼气修士，能握着这等身家谈笑自若的屈指可数。',
        again: '你袖中灵石丰厚，引得阁中几位筑基执事暗暗侧目。',
      },
    ],
    choices: [
      {
        id: 'market_merchant_ending',
        label: '【弃仙从商】长生虚妄、天门无音，不如盘下青岚三座灵阁执掌一城商脉',
        subtext:
          '放下仙途争逐，借手中厚实本钱与商脉眼光坐断青岚财路。此择将收束此世，另辟商道终局【灵石通神】。',
        visible: (s) =>
          s.spiritStones >= 650 ||
          (s.spiritStones >= 350 &&
            (s.tags.includes('merchant_fame') ||
              Number(s.flags.total_trade_profit ?? 0) >= 260)),
        insightTags: [
          '商道终局【灵石通神】',
          '灵石≥650，或商名/行商净利≥260且现持≥350灵石',
        ],
        effect: {
          addTags: ['merchant_fame'],
          logSummary: '看淡虚无缥缈的天门飞升，以惊人财力执掌青岚灵市商脉。',
        },
        outcome: [
          '珠帘之外，又有几名白发炼气散修为了半瓶筑基丹争得面红耳赤。你忽然合上灵石匣。这逐仙一途实在可笑，世人追着三千年无回音的虚影拼死拼活，却忘了脚下万千烟火皆系于灵石一字。',
          '当夜你唤来聚宝阁大掌柜，以雷霆手腕签下青岚城三座核心灵阁的契书。笔锋落下那一瞬，你放下了长剑，却将整座仙城的命脉握进了掌心。',
        ],
        outcomeContinueLabel: '展卷终局 · 【灵石通神】',
        next: 'ending_merchant_lord',
      },
      {
        id: 'market_return_hub',
        label: '合上账簿收好奇物，离开聚宝阁重回局中',
        insightTags: ['返回问途云海'],
        bridgeNote: '你自青岚大坊归来，袖中筹码已重新盘整，窗外天色愈发晦暗。',
        next: 'act2_hub',
      },
    ],
  },

  // ==================== 暗线一：青云试剑与失踪案（沈清霜长线） ====================
  act2_arc_sword_1: {
    id: 'act2_arc_sword_1',
    act: 'act2',
    title: '试剑暗影',
    subtitle: '卷二 · 青云试剑案（上）',
    location: '青云剑宗 · 寒松试剑坪',
    paragraphs: [
      '山风扫过试剑坪，数百柄青钢长剑在白玉石阶下寒光如林。锣鼓旗幡热闹非常，可你细心比对名册时，却发现去年名列外门前三的弟子名字均被朱笔悄悄圈出，对外只称闭关疗伤，再未露面。',
      '散场后你在松林后截住了独自擦拭佩剑的沈清霜。剑锋映着她清冷的眉眼，她并未否认你的猜测，只低声道：“那三名急于筑基的师弟偷服了暗市流传的残烬速成丹，灵脉被丹中焦灰灼伤，被保守长老悄悄送去后山静思封口。我验过丹渣——那缕灰白星屑根本不是凡间草木，竟与后山飞升古碑下的陈年落灰同出一源。”',
      {
        when: (s) => Boolean(s.flags.heard_ascension_doubt),
        text: '你心头一凛，记起早年在青岚临河茶棚听过的老散修酒话，青云禁地那座飞升碑阴面果然另有蹊跷。',
      },
      {
        when: (s) => Boolean(s.flags.act1_helped_darkmarket) || s.alignment.righteous <= -10,
        text: (s) =>
          s.tags.includes('qingyun_outer')
            ? '说到此处，她忽然抬眸直视你，剑意微凝：“只是我听说你在青岚暗市素有往来。今日找我问这些，究竟是想护同门，还是替暗市探听宗门虚实？”'
            : '说到此处，她忽然抬眸直视你，剑意微凝：“只是我听说你在青岚暗市素有往来。今日找我问这些，究竟是存心查明真相，还是替暗市探听青云虚实？”',
      },
    ],
    choices: [
      {
        id: 'sword1_ally_shen',
        label: '坦诚相告自己所见异象，愿与她联手暗查禁地古碑',
        subtext: '与青云首座站在一起，意味着直面宗门保守长老的压力。',
        insightTags: ['沈清霜深厚好感', '剑意精进', '正道'],
        effect: (s) => ({
          might: 8,
          mind: 10,
          righteous: 10,
          addTags: ['sword_intent_seed'],
          setRealm: nextQiRealm(s),
          setFlags: {
            sword_arc_step1: true,
            shen_trusted_ally: true,
            sword1_already_peak: s.realm === 'qi_peak',
          },
          companionUpdates: {
            shen_qingshuang: {
              meet: true,
              markSeen: true,
              affectionDelta: 12,
              setStage: 2,
              chronicle: '试剑坪后松林夜话，你毫无保留地站在她身侧，二人定下夜探后山古碑之约。',
            },
          },
          logSummary: '与沈清霜在松林立约，联手追查青云外门丹伤旧案与禁地古碑隐秘。',
        }),
        outcome: [
          (s) => {
            const knowsDust = Boolean(
              s.flags.act1_bought_blood_pill_sample ||
                s.flags.act1_observed_dust ||
                s.truthClues.includes('clue_blood_pill_dust') ||
                s.relics.includes('blood_foundation_pill')
            );
            return knowsDust
              ? '你将初入炼气时瞥见的九霄星芒落灰与暗市残烬丹上的灰白微尘和盘托出。沈清霜听罢指节微紧，霜剑归鞘，发出一声清越寒鸣：“……原来不止青云宗。难怪保守长老宁可封禁后山古碑，也不肯让年轻弟子追问飞升旧事。”'
              : '你将初入炼气时瞥见的九霄星芒落灰与青岚坊市诸多劣丹怪闻和盘托出。沈清霜听罢指节微紧，霜剑归鞘，发出一声清越寒鸣：“……原来不止青云宗。难怪保守长老宁可封禁后山古碑，也不肯让年轻弟子追问飞升旧事。”';
          },
          (s) =>
            `松影落在她肩头。她声线放缓：“执法堂耳目太多，眼下不可妄动。待风声松懈，再择一个月晦之夜，我们在后山飞升崖外会合。”临别她顺手点拨了两处运剑滞涩。${
              s.flags.sword1_already_peak
                ? '你一身圆满真元流转无碍，剑势又利落了几分。'
                : '你气海豁然一通，境界顺势再进一层。'
            }`,
        ],
        outcomeContinueLabel: '辞别寒松林 · 静候月晦之约',
        bridgeNote: '与沈清霜在寒松林定下月晦夜探飞升碑之约后，山中巡逻明显比往日森严。',
        next: 'act2_hub',
      },
      {
        id: 'sword1_clash_shen',
        label: '冷笑直言正道宗门也不过藏污纳垢，转身独行查案',
        subtext: '不愿受她剑意逼问，宁可与她分庭抗礼、各凭本事揭开真相。',
        insightTags: ['沈清霜对立张力', '心境与修为', '孤峭'],
        effect: (s) => ({
          might: 9,
          mind: 6,
          righteous: -8,
          setRealm: nextQiRealm(s),
          setFlags: {
            sword_arc_step1: true,
            shen_rival_tension: true,
            sword1_already_peak: s.realm === 'qi_peak',
          },
          companionUpdates: {
            shen_qingshuang: {
              meet: true,
              markSeen: true,
              affectionDelta: -16,
              setStance: 'rival',
              setStage: 2,
              chronicle: '松林间言语交锋，她认定你行事偏激难测，却也在剑影交错间记住了你的锐气。',
            },
          },
          logSummary: '于青云松林与沈清霜理念相左，决意凭一己之力撬开后山禁地之谜。',
        }),
        outcome: [
          '“正道首座倒挺会审人。”你迎着她的霜寒剑意半步不退，冷笑反击，“若青云宗当真清白，又何必把失踪弟子的名字从宗祠抹个干净？”',
          (s) =>
            `枯枝应声而断。沈清霜眸冷如冰，终未拔剑：“各凭本事。若叫我发现你勾结暗市祸乱同门，下回落的就不是松枝了。”你转身下山，胸中激荡的锋芒${
              s.flags.sword1_already_peak
                ? '久久未平，把一身圆满真元又磨利了几分。'
                : '竟顺势冲破一重炼气瓶颈。一剑抵一境。'
            }`,
        ],
        outcomeContinueLabel: '拂袖离林 · 暗自摸查后山',
        bridgeNote: '寒松林与沈清霜不欢而散，你已打定主意独自在月晦之夜摸上后山禁地。',
        next: 'act2_hub',
      },
      {
        id: 'sword1_buy_insider',
        label: '暗中花一百灵石买通看守命牌堂的老杂役，套出禁地守卫换班时辰',
        requirement: { minSpiritStones: 100, lockReason: '需灵石 100' },
        insightTags: ['以财破局', '沈清霜赞许', '稳妥情报'],
        effect: (s) => ({
          spiritStones: -100,
          renown: 8,
          mind: 6,
          setRealm: nextQiRealm(s),
          setFlags: { sword_arc_step1: true, sword_bribed_guard: true },
          companionUpdates: {
            shen_qingshuang: {
              meet: true,
              markSeen: true,
              affectionDelta: 14,
              setStage: 2,
              chronicle: '你以极务实的法子弄来禁地换班图，她虽不惯此道，却也由衷道了一声谢。',
            },
          },
          logSummary: '重金买通命牌堂老杂役，摸清青云禁地暗哨虚实，为夜探古碑铺平道路。',
        }),
        outcome: [
          '世上没有灵石撬不开的嘴。一百块灵石悄悄塞进老杂役袖中后，你不出半日便拿到了一张画着执法堂巡哨盲区与换班刻度的草图。',
          '你将草图递给沈清霜时，向来恪守规矩的青云首座愣了一瞬，耳尖竟微微泛红，随即轻叹一声郑重收好：“是我拘泥了。有了这张图，月晦之夜我们至少多了五成全身而退的把握。”',
        ],
        outcomeContinueLabel: '收好暗哨图 · 静待月晦夜探',
        bridgeNote: '手握重金换来的禁地暗哨换班图，你与沈清霜已做好夜探飞升碑的万全准备。',
        next: 'act2_hub',
      },
    ],
  },

  act2_arc_sword_2: {
    id: 'act2_arc_sword_2',
    act: 'act2',
    title: '飞升碑背',
    subtitle: '卷二 · 青云试剑案（终章）',
    location: '青云后山 · 禁地飞升崖',
    checkpoint: true,
    checkpointLabel: '卷二 · 夜探青云飞升古碑',
    paragraphs: [
      '月晦无光，寒星稀疏，你避开巡山禁制摸上了云雾缭绕的飞升崖。崖顶矗立着一座十丈青石古碑，正面密密麻麻刻着三千年来青云宗七位踏至化神极境、“白日飞升”大能的道号与功绩。',
      (s) =>
        s.flags.shen_rival_tension ||
        s.companions.shen_qingshuang.stance === 'rival' ||
        s.companions.shen_qingshuang.stance === 'estranged'
          ? '沈清霜已先你一步立在碑后。听见你落步声，她反手按住霜剑冷声道：“你果然还是摸上来了。自己看罢，看看前代掌门为何宁可封禁后山也不许后人轻言飞升！”火折微亮，古碑背面光滑的石面上，赫然藏着一道被人用清冽剑气刻下、又被岁月风霜磨淡的深凿反文：'
          : '沈清霜已先你一步立在碑后。火折微亮，你顺着她指尖望去，古碑背面原本光滑的石面上，竟藏着一道被人用清冽剑气刻下、又被后人封禁遮掩的深凿反文：',
      '“长明以来，七度登门，竟无一纸归音；非彼岸绝情，实乃九州灵潮渐退，单程易去而逆航难返。慎叩其门。”',
      {
        when: (s) => Boolean(s.flags.sword_bribed_guard),
        text: '你提前按着那张重金买来的换班草图盯紧了山道转角。果然比寻常早了半柱香，远处林梢先闪出执法堂探路的赤色灵灯，让你与沈清霜抢先占住了崖侧撤离盲区。',
      },
      (s) => {
        const knowsDust = Boolean(
          s.flags.act1_bought_blood_pill_sample ||
            s.flags.act1_observed_dust ||
            s.truthClues.includes('clue_blood_pill_dust') ||
            s.relics.includes('blood_foundation_pill')
        );
        const pillPhrase = knowsDust ? '掺着九霄落灰的残烬速成丹' : '来历不明的古怪速成劣丹';
        return s.flags.shen_rival_tension ||
          s.companions.shen_qingshuang.stance === 'rival' ||
          s.companions.shen_qingshuang.stance === 'estranged'
          ? `风声骤紧，山道尽头亮起数盏执法堂的巡山赤灯！沈清霜收回指尖，眉宇沉静却声音微哑：“七位化神先祖远赴天门竟因灵潮低谷而一去难返，保守长老为了稳住宗门人心，不仅封死了古碑传闻，连外门弟子误服${pillPhrase}伤及道基之事也要一并遮掩。执法长老到了，你是趁机告发领赏，还是各凭本事脱身，随你。”`
          : `风声骤紧。山道尽头亮起数盏执法堂巡山赤灯！沈清霜按剑而立，面白如雪，目清如铁：“原来前辈并非绝情，只是单程易去、逆航难返。可保守长老怕动摇宗门根基，不仅封死古碑真相，连暗商往山门渗透${pillPhrase}也要捂着不查！”她顿了顿，“我绝不肯装聋作哑。”`;
      },
    ],
    choices: [
      {
        id: 'sword2_protect_shen',
        label: '拓下碑背反文，拉住沈清霜的手杀出重围护她逃离执法暗哨',
        subtext: '从此惹怒青云保守执法长老，却与沈清霜生死相托。',
        insightTags: ['得秘闻【飞升碑三千年无归记】', '沈清霜深厚羁绊', '得古碑残拓'],
        effect: (s) => ({
          might: 10,
          mind: s.flags.sword_bribed_guard ? 13 : 8,
          renown: s.flags.sword_bribed_guard ? 6 : 0,
          righteous: 10,
          addRelics: ['ancient_stele_rubbing'],
          addTruthClues: ['clue_stele_gap'],
          completeThreads: ['thread_sword_trial'],
          setFlags: {
            shen_saved_from_sect: true,
            qingyun_elders_hostile: true,
            shen_rival_tension: false,
            arc_sword_trial_active: false,
          },
          companionUpdates: {
            shen_qingshuang: {
              markSeen: true,
              affectionDelta: 16,
              setStance:
                s.companions.shen_qingshuang.affection + 16 >= 75
                  ? 'bonded'
                  : 'confidant',
              setStage: 3,
              chronicle: '飞升崖夜半见真章，你冒死护她脱险并拓下碑背反文，她首次在你面前卸下首座孤冷。',
            },
          },
          logSummary: '夜探飞升崖得【飞升碑三千年无归记】，护沈清霜脱出禁地，令青云保守长老震怒。',
        }),
        outcome: [
          (s) =>
            s.flags.sword_bribed_guard
              ? '“走西侧松崖盲区！”你飞快撕下湿墨拓纸塞入怀中，攥住沈清霜手腕直切老杂役所画的换班空当。执法堂剑网慢了半拍，你们仅接下一道偏斜缚灵索，便从容纵出禁地！'
              : '“别发愣，走！”你飞快撕下湿墨拓纸塞入怀中，一把攥住沈清霜冰凉的手腕。执法堂的赤灯与剑网迎面罩落，你与她并肩突围，霜寒剑气劈开山雾，你替她挡下侧翼袭来的一道缚灵索，两人硬生生从百丈断崖借松枝连纵脱身！',
          '直至逃入山外荒溪边，两人才靠着青石大口喘息。清冷星辉洒在沈清霜凌乱的白衣上，她望着你替她挡剑擦伤的手臂，轻声道：“宗门里保守长老只求闭门自保，却没人肯追查前辈为何一去无音、暗商又从何处弄来星灰劣丹。既已知晓碑背真相，这一剑我不会再收回。你也莫死在我前头。”',
          '她暂时隐匿行踪去联络宗内赞同拓荒查明的开明师叔，约定待你筑基之后再汇合。你捂紧怀中带着松烟墨香的【飞升古碑残拓】，在黎明前折返落脚处。',
        ],
        outcomeContinueLabel: '藏好古碑残拓 · 归返筹谋筑基',
        bridgeNote: '飞升崖一夜突围，你护着沈清霜离开青云禁地，碑背那行三千年无归的反文仍回荡在心头。',
        next: 'act2_hub',
      },
      {
        id: 'sword2_calm_retreat',
        label: (s) =>
          s.tags.includes('qingyun_outer')
            ? '劝沈清霜切莫打草惊蛇，悄然拓印反文后各自伪装退回山门蛰伏'
            : '劝沈清霜切莫打草惊蛇，悄然拓印反文后各自隐匿行迹暂且蛰伏',
        subtext: (s) =>
          s.tags.includes('qingyun_outer')
            ? '敌众我寡，留着青云身份在暗处积蓄筑基之力方为上策。'
            : '敌众我寡，保住她在青云的身份、各自在暗处积蓄筑基之力方为上策。',
        insightTags: ['得秘闻【飞升碑三千年无归记】', '沈清霜知己', '保全声望与隐蔽'],
        effect: (s) => ({
          mind: s.flags.sword_bribed_guard ? 17 : 12,
          renown: s.flags.sword_bribed_guard ? 14 : 8,
          addRelics: ['ancient_stele_rubbing'],
          addTruthClues: ['clue_stele_gap'],
          completeThreads: ['thread_sword_trial'],
          setFlags: {
            shen_covert_pact: true,
            shen_rival_tension: false,
            arc_sword_trial_active: false,
          },
          companionUpdates: {
            shen_qingshuang: {
              markSeen: true,
              affectionDelta: 12,
              setStance: 'confidant',
              setStage: 3,
              chronicle: '飞升崖上你冷静劝她蛰伏待时，二人各自藏起残拓，约定筑基后再谋查明真相。',
            },
          },
          logSummary: '于飞升崖暗拓反文并冷静脱身，与沈清霜结成隐秘同盟。',
        }),
        outcome: [
          '你一把摁住她欲拔剑的腕骨，压低声音：“此刻与执法堂正面翻脸，你我反倒查不清星灰来路。先装作什么都不知道！”',
          (s) =>
            s.flags.sword_bribed_guard
              ? '沈清霜深吸一口气，压下翻涌剑意。你按着买来的换班草图精准错开两拨巡哨，拓完反文、拂去足迹后分道折返，连执法堂半缕神识也未惊动。擦肩前，她在暗夜里低声道：“那张暗哨图救了大急。等彼此筑基，再把真相摆上大殿。”'
              : '沈清霜深深吸了一口气，瞬间压下翻涌的剑意。你以灵力飞快拓完碑背反文、拂去石阶足迹，两人借着崖边浓雾分道悄然折返。擦肩前，她在暗夜里极轻地道了一句：“多亏你冷静。等我筑基，你也筑基，到时候我们再一起查清沧溟归途。”',
        ],
        outcomeContinueLabel: '借夜雾脱身 · 蛰伏待时',
        bridgeNote: '飞升崖上的碑背反文已被你悄然收入囊中，表面风平浪静之下，你与沈清霜已结成隐秘同盟。',
        next: 'act2_hub',
      },
      {
        id: 'sword2_betray_for_pill',
        label: '暗中记下真相，却在执法长老现身时佯装不知情，反借功领赏一枚上品筑基丹',
        subtext: '极度冷静甚至凉薄的抉择，你将彻底失去沈清霜的信任，但换来货真价实的破境重宝。',
        insightTags: (s) => [
          s.relics.includes('foundation_pill') ? '易得260灵石' : '得【上品筑基丹】+80灵石',
          '得秘闻【飞升碑三千年无归记】',
          '沈清霜决裂',
        ],
        effect: (s) => {
          const hadPill = s.relics.includes('foundation_pill');
          return {
            spiritStones: hadPill ? 260 : 80,
            righteous: -28,
            addRelics: hadPill ? undefined : ['foundation_pill'],
            addTruthClues: ['clue_stele_gap'],
            completeThreads: ['thread_sword_trial'],
            setFlags: {
              betrayed_shen_at_stele: true,
              arc_sword_trial_active: false,
              sword2_pill_converted: hadPill,
            },
            companionUpdates: {
              shen_qingshuang: {
                markSeen: true,
                affectionDelta: -40,
                setStance: 'estranged',
                setStage: 3,
                chronicle: '飞升崖寒夜中，她望着你向执法长老拱手领赏的背影，一剑斩断衣袂自此陌路。',
              },
            },
            logSummary: hadPill
              ? '虽窥得飞升碑反文，却选择向宗门示顺领赏，暗兑多丹共得二百六十灵石，与沈清霜彻底决裂。'
              : '虽窥得飞升碑反文，却选择明哲保身向宗门示顺换得上品筑基丹，与沈清霜彻底决裂。',
            notice: hadPill
              ? '你已备有上品筑基丹，下山后托暗坊将多出赏丹易得一百八十灵石。'
              : undefined,
          };
        },
        outcome: [
          (s) =>
            s.tags.includes('qingyun_outer')
              ? '执法长老阴沉现身的那一刻，你垂下眼帘将反文尽数咽回腹中，拱手禀报：“弟子夜巡误入禁地，见沈师姐神色有异，特来相劝。”'
              : '执法长老阴沉现身的那一刻，你垂下眼帘将反文尽数咽回腹中，拱手禀报：“晚辈追查失踪风声误入贵宗外山，见沈首座在禁地神色有异，特来禀明。”',
          '长老眯眼打量你半晌，当场赏下一枚封存完好的【上品筑基丹】与八十灵石，挥手命人把沈清霜押回思过崖。转身前，她没骂你一个字。剑光一闪，半截素白衣袖坠入深渊。那一眼冷得像三九寒霜。',
          (s) =>
            s.flags.sword2_pill_converted
              ? '筹码在袖中沉甸甸的。下山后，你托暗坊将多出的那枚赏丹暗中易得一百八十灵石——你拿到了最稳妥的破境本钱，也亲手断了飞升崖上一段旧缘。'
              : '筹码在袖中沉甸甸的。你拿到了最稳妥的破境本钱，也亲手断了飞升崖上一段旧缘。',
        ],
        outcomeContinueLabel: (s) =>
          s.flags.sword2_pill_converted ? '揣紧赏银灵石 · 独自离崖' : '收好筑基药匣 · 独自离崖',
        bridgeNote: (s) =>
          s.flags.sword2_pill_converted
            ? '你揣着自飞升崖领赏折换的二百六十灵石，可沈清霜斩袖离去的那一眼，却久久挥之不去。'
            : '你手握自飞升崖换来的【上品筑基丹】，可沈清霜斩袖离去的那一眼，却久久挥之不去。',
        next: 'act2_hub',
      },
    ],
  },

  // ==================== 暗线二：残烬丹风波与坊市震荡（谢无咎长线） ====================
  act2_arc_blood_1: {
    id: 'act2_arc_blood_1',
    act: 'act2',
    title: '残烬密账',
    subtitle: '卷二 · 残烬丹风波（上）',
    location: '青岚地下暗市 · 百宝斋秘库',
    paragraphs: [
      (s) =>
        s.companions.xie_wujiu.met
          ? '穿过三道刻着隔音阵的铁门，谢无咎将一卷泛黄的厚重账册推到灯下，又捏碎了一枚暗市疯抢的残烬速成丹。焦褐药粉散落桌面，在灵灯下竟析出一撮微温却烈性灼人的灰白细尘——绝非凡间草木所能炼出。'
          : '你循着暗市风声递上拜帖，被百宝斋管事引过三道刻着隔音阵的铁门，终于在地下秘库初见那名传闻中的玄衣东家。谢无咎合上玄铁算盘，待你落座便捏碎一枚暗市疯抢的残烬速成丹，焦褐药粉散落灯下，析出一撮微温却带奇异高阶大道余韵的灰白细尘。',
      (s) =>
        s.companions.xie_wujiu.met
          ? '“看清了吗？”谢无咎收起了平日那副玩世不恭的笑意，声音轻得像刀背贴颈，“青岚坊市卖残烬丹的后台并非寻常魔修，坐庄的是‘天机商行’里几名手眼通天的激进执事。他们趁着九州灵潮低谷，暗中把三百年来青州矿脉大半灵石虚报亏损、转入封库暗仓囤积抬价，还把不知从何处收罗来的高天星灰胡乱掺进速成丹里高价兜售。更要命的是，我刚接手百宝斋不久，分号里几名老掌柜早已暗中倒向他们。”'
          : '“初见便请阁下看这本黑账，是我谢无咎唐突了。”他声音轻得像刀背贴颈，“青岚坊市卖残烬丹的后台并非寻常魔修，而是‘天机商行’里几名激进执事。他们趁着灵潮低谷把青州矿脉大半灵石虚报亏空转入封库暗仓，还拿不明星灰私炼速成劣丹，连百宝斋里几名老掌柜都暗中倒向了他们。”',
      (s) =>
        (s.companions.xie_wujiu.milestoneStage ?? 0) >= 1
          ? '他抬眼看你，眼神比那夜暗楼对坐时更冷：“先前同你提过我哥的事——他昔年修至金丹巅峰，追查这批灰白星屑与封矿黑账时误入城外古阵光柱，众人皆以为他破格远赴星海，可从此连半张家书都没落回凡尘。眼下天机商行有筑基后期管事坐镇青岚，硬碰必死。这趟浑水，你是愿替我暗布后手、截断货源，还是另作打算？”'
          : '他抬眼看你：“我哥哥昔年修至金丹巅峰，追查这批灰白星屑与封矿黑账时误入城外古阵光柱，众人皆以为他破格远赴星海，可从此连半张家书都没落回凡尘。眼下天机商行有筑基后期管事坐镇青岚，硬碰必死。这趟浑水，你是愿替我暗布后手、截断货源，还是另作打算？”',
    ],
    choices: [
      {
        id: 'blood1_partner_xie',
        label: (s) =>
          s.relics.includes('baibao_token')
            ? '与谢无咎联手截断残烬丹原料，并提前在青岚暗桩寄存「死手账本」防备灭口'
            : '与谢无咎联手截断残烬丹原料，并提前在暗市茶楼寄存「死手抄本」以备反制',
        subtext: '既查真相、趁势稳住正丹市价，更为后续直面高阶商行管事埋下保命死手。',
        insightTags: (s) => [
          '布下【暗桩死手】',
          '谢无咎好感',
          s.relics.includes('baibao_token') ? '分红 140 灵石' : '得百宝斋玄铁令 + 100 灵石',
        ],
        effect: (s) => {
          const hadToken = s.relics.includes('baibao_token');
          return {
            spiritStones: hadToken ? 140 : 100,
            mind: hadToken ? 5 : 3,
            renown: 8,
            setRealm: nextQiRealm(s),
            addRelics: hadToken ? undefined : ['baibao_token'],
            addTruthClues: ['clue_blood_pill_dust'],
            setFlags: {
              blood_arc_step1: true,
              xie_market_tip: true,
              xie_allied: true,
              act2_deadman_switch: true,
              blood1_had_token_already: hadToken,
            },
            companionUpdates: {
              xie_wujiu: {
                meet: true,
                markSeen: true,
                affectionDelta: 13,
                setStage: 2,
                chronicle:
                  (s.companions.xie_wujiu.milestoneStage ?? 0) >= 1
                    ? '秘库孤灯下你与他联手布下死手暗桩，携手深查当年他兄长失踪背后的黑账。'
                    : '秘库孤灯下你选择与他联手布下死手暗桩，他首次对你吐露兄长追查黑账失踪的旧痛。',
              },
            },
            logSummary: '识破残烬速成丹中混有【九霄星灰残渣】，与谢无咎联手截货并在青岚暗桩埋下死手抄本。',
          };
        },
        outcome: [
          (s) =>
            s.flags.blood1_had_token_already
              ? '“高境修士最擅长私下封口，要掀翻他们的黑仓，得先把底牌撒进全城耳目里。”你与谢无咎不谋而合，先将初步账页抄成六份密寄百宝暗桩，约定你二人若逾时未归便满城张贴，随后截断两批劣丹灵药船，分得一百四十灵石。'
              : '“高境修士最擅长私下封口，要掀翻他们的黑仓，得先把底牌撒进全城耳目里。”你与谢无咎不谋而合，将初步账页抄成六份密寄暗桩作死手，随后截断两批劣丹灵药船，分得一百灵石。',
          (s) =>
            s.flags.blood1_had_token_already
              ? '谢无咎瞥见你腰间早已悬着玄铁令，挑眉笑道：“既早是自家持令人，客套话便省了。有了这层死手压阵，下回大雨夜天机分号总账靠岸，纵然对方筑基管事坐镇也不敢轻易灭我们的口！”'
              : '谢无咎将一块镌着私印的【百宝斋玄铁令】推到你面前，收起惯常的戏谑：“多谢你肯信我，还想出死手牵制这一招。等大雨夜总账船靠岸，我们便去会一会天机商行！”',
        ],
        outcomeContinueLabel: '静候雨夜收网 · 归返筹谋',
        bridgeNote: '你与谢无咎已布下青岚暗桩死手并截断残烬丹原料，静候总账船靠岸。',
        next: 'act2_hub',
      },
      {
        id: 'blood1_take_bribe_pills',
        label: '不动声色稳住谢无咎，私下低价囤积残烬速成丹与星灰样本',
        subtext: '管他商行恩怨，先借乱局把自己的筹码捏紧；但未布死手且易惹正道反感。',
        insightTags: (s) => [
          s.relics.includes('blood_foundation_pill')
            ? '多余残烬丹转售共得 150 灵石'
            : '得【残烬速成丹】+80 灵石',
          '伤基风险',
          ...(s.companions.shen_qingshuang.met ? ['沈清霜微愠'] : []),
        ],
        effect: (s) => {
          const hadBloodPill = s.relics.includes('blood_foundation_pill');
          return {
            spiritStones: hadBloodPill ? 150 : 80,
            righteous: -12,
            setRealm: nextQiRealm(s),
            addRelics: hadBloodPill ? undefined : ['blood_foundation_pill'],
            addTruthClues: ['clue_blood_pill_dust'],
            setFlags: {
              blood_arc_step1: true,
              hoarded_blood_pills: true,
              blood1_pill_converted: hadBloodPill,
            },
            companionUpdates: {
              xie_wujiu: {
                meet: true,
                markSeen: true,
                affectionDelta: 3,
                setStage: 2,
                chronicle: '他看穿你暗自囤丹的算盘，挑眉笑道：“倒是个比我还精明的生意人。”',
              },
              ...(s.companions.shen_qingshuang.met
                ? {
                    shen_qingshuang: {
                      affectionDelta: -6,
                      chronicle: '听闻你在青岚暗市囤积伤基残烬劣丹，松林间的眉峰沉了几分。',
                    },
                  }
                : {}),
            },
            logSummary: hadBloodPill
              ? '洞悉残烬丹星灰后未布同盟，倒手转卖多余残烬丹共获一百五十灵石。'
              : '洞悉残烬丹星灰后未布同盟，暗中低价收入残烬速成丹静观其变。',
          };
        },
        outcome: [
          (s) =>
            s.flags.blood1_pill_converted
              ? '你并未答应谢无咎的豪赌，转身借着他漏出的风声低价吃进一批残烬丹倒卖，净落一百五十灵石现银入囊。'
              : '你并未答应谢无咎的豪赌，转身借着暗线低价吃进一批残烬丹差价，给自己留下一枚成色最浓的【残烬速成丹】作为后手。',
          '几天后在暗市走廊擦肩，谢无咎摇着折扇似笑非笑：“{{honorific}}这手两头吃筹码的本事倒利落。只是没百宝暗桩托底，总账船靠岸那夜可得掂量好天机筑基管事的脾气。”',
        ],
        outcomeContinueLabel: '揣紧筹码 · 静观暗市风云',
        bridgeNote: '你暗中囤下了残烬丹样本与灵石，却并未在暗市布下防备灭口的死手。',
        next: 'act2_hub',
      },
    ],
  },

  act2_arc_blood_2: {
    id: 'act2_arc_blood_2',
    act: 'act2',
    title: '坊市翻盘夜',
    subtitle: '卷二 · 残烬丹风波（终章）',
    location: '青岚南市 · 天机商行分号外',
    checkpoint: true,
    checkpointLabel: '卷二 · 残烬丹案终局抉择',
    paragraphs: [
      '暴雨倾盆的亥时，天机商行分号密库灯火通明。谢无咎的暗桩已截下三箱三百年灵矿总账。账本上触目惊心地记着：九州灵潮虽处自然低谷，可近三百年青州矿脉大半灵石根本不是枯竭减产，而是被几名激进执事暗中虚报亏空、划入私设封库暗仓囤积居奇！',
      '门外脚步骤紧，坐镇分号的筑基后期大管事已提着赤铜剑带人合围，周身威压直逼炼气修士心肺！谢无咎压低嗓音、眸光冷冽：“对方是筑基后期，正面硬拼讨不了好。要么立刻点火烧坊、把罪证甩给赶来的仙盟执法队；要么凭暗桩死手或硬实力镇住管事敲他一笔；要么干脆趁乱拓走密账与星灰样本抽身脱险——你定！”',
    ],
    choices: [
      {
        id: 'blood2_expose_all',
        label: '火烧残烬丹坊并将罪证甩给仙盟执法队，借公势逼退天机管事',
        subtext: (s) =>
          s.relics.includes('blood_foundation_pill')
            ? '【改写大势】仙盟被迫封查劣丹、正丹暴涨，随身【残烬速成丹】亦须当众上缴封存，换额外六十灵石赏银。'
            : '【改写大势】借满城散修与执法队之眼掀翻黑坊，全城正统丹药暴涨，安全脱身并赢得清名。',
        insightTags: (s) => [
          '得秘闻【灵矿虚报总账】',
          '丹药行情暴涨',
          '谢无咎好感',
          ...(s.relics.includes('blood_foundation_pill')
            ? ['呈交残烬丹样本额外+60石']
            : ['正道声望']),
        ],
        effect: (s) => {
          const hadSample = s.relics.includes('blood_foundation_pill');
          return {
            renown: hadSample ? 20 : 14,
            righteous: 14,
            spiritStones: hadSample ? 185 : 125,
            removeRelics: hadSample ? ['blood_foundation_pill'] : undefined,
            addTags: ['blood_pill_whistleblower', 'merchant_fame'],
            addTruthClues: ['clue_vein_drain'],
            completeThreads: ['thread_blood_pill'],
            setFlags: {
              blood_pill_exposed: true,
              tianji_chamber_hostile: true,
              blood2_submitted_sample: hadSample,
            },
            companionUpdates: {
              xie_wujiu: {
                markSeen: true,
                affectionDelta: 14,
                setStage: 3,
                chronicle: '暴雨夜借公势同烧残烬丹暗坊，大火映红半座青岚城。他笑着说这是他生平最痛快的一笔险账。',
              },
              ...(s.companions.shen_qingshuang.met
                ? {
                    shen_qingshuang: {
                      affectionDelta: 6,
                    },
                  }
                : {}),
            },
            logSummary: hadSample
              ? '暴雨夜火烧残烬丹坊并当众呈交劣丹样本铁证，夺得【灵矿虚报总账】，获额外悬赏共百八十五灵石。'
              : '暴雨夜与谢无咎联手火烧残烬丹坊并借公势公开黑账，夺得【灵矿虚报总账】，青岚丹价骤涨。',
          };
        },
        outcome: [
          (s) =>
            s.flags.blood2_submitted_sample
              ? '“烧！”赤焰符脱手！你顺势将蜡封的【残烬速成丹】样本与罪证一并抛向破门而入的执法队。满街散修围观之下，天机筑基管事纵有怒火也不敢众目睽睽斩杀证人，只得铁青着脸弃坊遁走。执法队按例记你六十灵石赏金。'
              : '“烧！”你反手甩出一道赤焰符，谢无咎同时将几十卷劣丹罪证散入雨夜长街！火龙冲天，赶到的仙盟执法队与围观散修瞬间堵死巷口，天机筑基管事纵然目眦欲裂也不敢当众杀人灭口，只得狠狠剜了你们一眼破瓦逃走。',
          '雨雾朦胧的屋檐上，谢无咎护着怀中那卷最要紧的【灵矿虚报总账】，笑得肆意飞扬：“借满城众目当盾牌，筑基管事也只能干瞪眼！明日正丹必涨，咱们早先备下的货够赚一笔——更重要的是，总算顺藤摸瓜摸到囤矿暗仓的尾巴了。”',
          (s) =>
            s.flags.blood2_submitted_sample
              ? '加上谢无咎分来的一百二十五灵石红利，此夜实收一百八十五灵石。你们碰杯相约，待筑基之后再查明那些封存的灵石与星灰究竟运往何处。'
              : '他分予你一百二十五灵石红利，与你相约待筑基之后，再查清青州暗仓与兄长旧案的来龙去脉。',
        ],
        outcomeContinueLabel: '踏过雨夜灰烬 · 归返布局',
        bridgeNote: '暴雨夜火烧残烬丹坊后，全城正统丹药身价暴涨，你的名字已传遍青岚坊市。',
        next: 'act2_hub',
      },
      {
        id: 'blood2_blackmail_chamber',
        label: '密藏总账副本，径直推门与天机筑基大管事摊牌勒索灵石与上品筑基丹',
        subtext: (s) => evaluateCoercion(s, 'act2_tianji_steward').warningText,
        insightTags: (s) => {
          const ev = evaluateCoercion(s, 'act2_tianji_steward');
          return ev.canSucceed
            ? [
                `底牌已成：${ev.leverageSummary}`,
                s.relics.includes('foundation_pill') ? '易石共四百二十' : '240灵石+【上品筑基丹】',
                '正道好感下降',
              ]
            : [
                '【极险】无越阶战力/暗桩死手',
                ev.canSurviveFail ? '恐遭筑基管事重创逃亡' : '恐遭当场杀人灭口（陨落）',
              ];
        },
        effect: (s): ChoiceEffect => {
          const ev = evaluateCoercion(s, 'act2_tianji_steward');
          if (!ev.canSucceed) {
            if (!ev.canSurviveFail) {
              return {
                timeMonths: 0,
                setFlags: {
                  killed_by_silencing: true,
                  silencing_killer: '天机商行青岚分号筑基大管事',
                  silencing_context: 'act2_blood',
                  blood2_coercion_result: 'killed',
                },
                logSummary: '炼气之身无底牌强行拿账本要挟天机商行筑基大管事，惨遭当场格杀灭口。',
              };
            }
            return {
              timeMonths: 6,
              spiritStones: -Math.min(s.spiritStones, 60),
              might: -3,
              lifespanBonus: -3,
              addTruthClues: ['clue_vein_drain'],
              completeThreads: ['thread_blood_pill'],
              setFlags: {
                tianji_chamber_hostile: true,
                escaped_silencing_act2: true,
                blood2_coercion_result: 'escaped',
              },
              companionUpdates: {
                xie_wujiu: {
                  markSeen: true,
                  affectionDelta: -4,
                  chronicle: '你未备死手便强胁筑基管事，险些丧命密室，靠保命底牌负伤杀出雨巷。',
                },
              },
              logSummary: '无暗桩死手却强行拿账本要挟筑基大管事，遭对方暴起灭口，折寿三载、重伤逃出生天。',
            };
          }

          const hadPill = s.relics.includes('foundation_pill');
          const leveragePhrase =
            ev.switchOk && ev.powerOk
              ? '死手暗桩与越阶锋芒'
              : ev.switchOk
              ? '死手暗桩'
              : '越阶锋芒';
          return {
            spiritStones: hadPill ? 420 : 240,
            renown: 10,
            righteous: -16,
            worldly: 12,
            addTags: ['merchant_fame'],
            addRelics: hadPill ? undefined : ['foundation_pill'],
            addTruthClues: ['clue_vein_drain'],
            completeThreads: ['thread_blood_pill'],
            setFlags: {
              black_market_boom: true,
              blackmailed_tianji: true,
              blood2_pill_converted: hadPill,
              blood2_coercion_result: 'success',
              blood2_used_power: ev.powerOk,
              blood2_used_switch: ev.switchOk,
            },
            companionUpdates: {
              xie_wujiu: {
                markSeen: true,
                affectionDelta: 12,
                setStage: 3,
                chronicle: `你凭${leveragePhrase}逼退天机筑基管事，分账那夜他举杯叹服。`,
              },
              ...(s.companions.shen_qingshuang.met
                ? {
                    shen_qingshuang: {
                      affectionDelta: -8,
                      chronicle: '得知你借残烬丹黑账勒索天机分号私分重宝，她眼底泛起一层冷霜。',
                    },
                  }
                : {}),
              ...(s.companions.su_zhiwei.met && isSuZhiweiAlive(s)
                ? {
                    su_zhiwei: {
                      affectionDelta: -6,
                      chronicle: '听闻青岚残烬丹暗市未除反盛，你竟从中大发横财，她微叹一声未再多问。',
                    },
                  }
                : {}),
            },
            logSummary: hadPill
              ? `凭${leveragePhrase}反挟天机分号筑基管事，将多余筑基丹暗兑易石，共取四百二十灵石。`
              : `凭${leveragePhrase}反挟天机分号筑基管事，逼出二百四十灵石与【上品筑基丹】。`,
          };
        },
        outcome: [
          (s) => {
            if (s.flags.blood2_coercion_result === 'killed') {
              return '你推开密室门，将一页账本拍在案上欲逼对方出石封口。案后那名筑基后期大管事却合上账册，唇角泛起一丝市侩冷笑：“区区炼气小辈，没靠山、没后手，就敢拿一页孤账进天机密室讨价还价？杀你省下的封口费，比这笔账划算得多！”';
            }
            if (s.flags.blood2_coercion_result === 'escaped') {
              return '你刚把账页拍上茶案，那名筑基后期大管事便拨着玉算盘冷笑暴起：“区区炼气散修，连外头暗桩都没留，还敢拿孤账要挟老夫？拿你性命平账岂不更省事！”磅礴筑基威压瞬间碾碎半边木案，赤铜剑罡直劈咽喉！';
            }
            const hasBaibaoSwitch = Boolean(
              s.flags.xie_deadman_switch || s.flags.xie_allied
            );
            const switchDesc = hasBaibaoSwitch
              ? '百宝暗桩早已压了六份抄本'
              : '青岚暗市六处茶肆驿馆早已压了六份抄本';
            if (s.flags.blood2_used_switch && s.flags.blood2_used_power) {
              return `你推开密室，将账本副本拍在案上，周身凝练剑意震碎桌上茶盏。天机筑基管事刚欲暴起灭口，你冷笑弹指：“${switchDesc}，亥时三刻我若走不出南市，明日全城茶楼便会贴满你的罪证；你大可试试能不能在我捏碎传讯玉符前留住我！”`;
            }
            if (s.flags.blood2_used_switch) {
              return hasBaibaoSwitch
                ? '你推开密室拍出副本，天机筑基管事杀机骤起、剑已出鞘三寸。你却稳稳亮出百宝暗记：“早知你筑基修为捏死我易如反掌，所以我与百宝暗桩把六份抄本押在了城西六处据点，半个时辰我不去取回，全城散修与执法队都会瞧见你虚报封矿、私炼劣丹的大罪！”'
                : '你推开密室拍出副本，天机筑基管事杀机骤起、剑已出鞘三寸。你神色不动，将六张茶肆寄存回执推上桌面：“早知你筑基修为捏死我易如反掌，所以我把六份散抄副本分押在城西六处暗市茶肆，半个时辰我不去取回，全城散修与执法队都会瞧见你虚报封矿、私炼劣丹的大罪！”';
            }
            return '天机筑基管事本欲冷笑灭口，一掌拍来却骤然脸色大变！你体内爆发出的越阶锋芒竟硬生生震偏了他的筑基护体罡气，剑尖反指其咽喉半寸：“动静闹大把执法队引来，猜猜你我谁先见不得光？”';
          },
          (s) => {
            if (s.flags.blood2_coercion_result === 'killed') {
              return '筑基赤铜剑光如山压顶，你连护体灵气都未能撑过半息，胸口便已被剑气洞穿。雨声灌入窗棂，你倒在血泊里，最后看见那张账本被对方随手丢进炭盆烧成灰烬。';
            }
            if (s.flags.blood2_coercion_result === 'escaped') {
              return '生死一瞬，你拼死催动随身护命底牌硬挨了这一记剑罡，经脉如裂、呕血撞破后窗跌入雨巷！虽拼着折损三年寿元与数十灵石药资，总算保住性命及一页账纸，筑基丹与封口灵石早已成了泡影。';
            }
            return s.flags.blood2_pill_converted
              ? '管事眸底寒意森然，死死盯了你十息，终究投鼠忌器缓缓归剑入鞘。半个时辰后，对方奉上二百四十灵石与一枚【上品筑基丹】求封口；你怀中早备正丹，谢无咎顺手托暗坊易得一百八十灵石，共落四百二十灵石。'
              : '管事眸底寒意森然，死死盯了你十息，终究投鼠忌器缓缓归剑入鞘。不到半个时辰，对方乖乖奉上二百四十灵石与一枚【上品筑基丹】买你二人暂闭其口。';
          },
        ],
        outcomeContinueLabel: (s) =>
          s.flags.blood2_coercion_result === 'killed'
            ? '怀璧灭口 · 展卷终局'
            : s.flags.blood2_coercion_result === 'escaped'
            ? '带伤遁走 · 痛定思痛'
            : '收妥筹码 · 归返暗市',
        bridgeNote: (s) => {
          if (s.flags.blood2_coercion_result === 'escaped') {
            return '强胁筑基管事反遭灭口重创，你折寿养伤半年方愈，再不敢轻视境界鸿沟。';
          }
          const basis =
            s.flags.blood2_used_switch && s.flags.blood2_used_power
              ? '死手暗桩与越阶锋芒'
              : s.flags.blood2_used_switch
              ? '死手暗桩'
              : '越阶锋芒';
          const gossip =
            s.companions.shen_qingshuang.met && !isCompanionHostile(s, 'shen_qingshuang')
              ? '正道故人却多有微词'
              : '坊间说起你的名字，也多了几分忌惮';
          return `你凭${basis}迫使天机分号低头吐出重资，暗市风声骤紧，${gossip}。`;
        },
        next: (s) =>
          s.flags.blood2_coercion_result === 'killed' ? 'ending_silenced' : 'act2_hub',
      },
      {
        id: 'blood2_quiet_evidence',
        label: '不惊动高阶管事，趁雨夜拓全灵矿虚报账与星灰样本，留作日后实证',
        subtext: '稳健查案路线：避开以弱搏强之险，完整留存物证并提升心境。',
        insightTags: ['稳妥取证', '得秘闻【灵矿虚报总账】', '心境大进', '补布暗桩死手'],
        effect: {
          mind: 12,
          spiritStones: 75,
          renown: 6,
          addTruthClues: ['clue_vein_drain'],
          completeThreads: ['thread_blood_pill'],
          setFlags: {
            act2_deadman_switch: true,
            blood2_quiet_copied: true,
          },
          companionUpdates: {
            xie_wujiu: {
              markSeen: true,
              affectionDelta: 10,
              setStage: 3,
              chronicle: '暴雨夜你冷静劝住正面硬拼，完整拓下灵矿虚报总账后全身而退，他赞你极沉得住气。',
            },
          },
          logSummary: '暴雨夜未惊动天机筑基管事，悄然拓全【灵矿虚报总账】与星灰样本留作实证。',
        },
        outcome: [
          '“我们眼下只是炼气，不该拿性命替执法队打头阵。”你一把按住谢无咎，以留影拓纸飞速拓完三百年灵矿虚报账页，又用玉瓶封存一撮残烬丹里的灰白星屑，赶在筑基管事合围前顺着暗渠悄然撤离。',
          '雨巷深处，谢无咎抹去脸颊雨水低笑一声：“沉得住气。分号只是冰山一角，留着这本干净无缺的账底，等我们踏入筑基，再去青州找总坛算总账。”',
        ],
        outcomeContinueLabel: '藏妥账拓与样本 · 归返布局',
        bridgeNote: '你冷静拓全青岚灵矿虚报账册并安然退走，线索与实力俱未折损。',
        next: 'act2_hub',
      },
    ],
  },

  // ==================== 暗线三：青州怪疫与红尘岁月（苏知微长线） ====================
  act2_arc_plague_1: {
    id: 'act2_arc_plague_1',
    act: 'act2',
    title: '杏林疫火',
    subtitle: '卷二 · 青州怪疫（上）',
    location: '青州城外 · 避疫药棚',
    paragraphs: [
      (s) => {
        if (!isSuZhiweiAlive(s)) {
          return '静室闭关多年，再赴青州城外十里，当年的疫火早已熄作旧闻。当年那排避疫草棚翻修成了青砖药庐，药架后守着一名束发清秀的年轻医徒。';
        }
        const yrs = yearsSinceAgeMonths(s.ageMonths, s.companions.su_zhiwei.lastSeenAgeMonths);
        if (s.companions.su_zhiwei.met && yrs >= 2) {
          return `距离上次别过杏林，光阴竟已悄然滑过${toChineseYearNumber(yrs)}载。你已踏入炼气之境、容颜如初，可推开竹篱再见苏知微时，她眼下已有难以遮掩的倦色，鬓边一缕碎发被药烟熏得微枯。`;
        }
        return '青州城外十里已不见往日杏花盛景，只剩连绵的避疫草棚与昼夜不息的煎药黑烟。素衣挽袖的医女苏知微正在棚间奔走，声音已哑得不成样子。';
      },
      (s) => {
        if (!isSuZhiweiAlive(s)) {
          return s.companions.su_zhiwei.met
            ? '提起苏知微的名字，年轻医徒神色一黯，引你走到院后老杏树下一方素碑前：“师父多年前便积劳成疾安然去了。她临终前反复翻看青州怪疫旧案，嘱托若有一位名唤{{name}}的故人回来，务必要把这摞手抄医案转交。”'
            : '问起苏知微，年轻医徒眼圈一红。“去了。”他转身捧出一匣封存严密的麻纸手抄，“师父积劳成疾，临终把青州怪疫病案逐字誊完，说若有查疫的仙师路过，便请一观。”';
        }
        return s.companions.su_zhiwei.met || s.tags.includes('qingzhou_vow')
          ? '见你走近，苏知微愣了愣，眼底露出一丝疲惫而真切的笑：“你成仙师了。容貌一点也没老，真好。”'
          : '见你佩剑步入疫棚，苏知微先是一愣，听你报出姓名与查疫来意后，苦笑着抬袖一礼：“原是{{name}}仙师。这棚里疫气重，连累{{honorific}}走这一趟了。”';
      },
      (s) => {
        if (!isSuZhiweiAlive(s)) {
          return '翻开泛黄医案，字字沉静却叫人豁然警醒。那场漫过青州北麓的怪异山瘴专扰身具微弱灵根、体内流转灵气的孩童与散修，吸入便灵脉燥热萎靡；唯独天生没有灵根的普通凡人守在病榻旁反倒安然无恙。纸页末行留着一行清秀批注：“此瘴认灵不认人，莫非上游暗坊炼丹漏出的灵灰废气混入了山泉？”';
        }
        return s.companions.su_zhiwei.met || s.tags.includes('qingzhou_vow')
          ? '她领你翻开厚厚一摞脉案，眉头深锁：“这场山瘴极反常。凡身具半丝灵根的孩童、散修，一入青州北麓便高热萎靡，像经脉被焦躁异气搅乱。可像我这般天生没有灵根的普通凡人，日日守在病榻前反倒安然无恙。{{name}}，你说，是不是北麓暗坊私炼丹药漏出的废气混进了山泉？”'
          : '她领你翻开厚厚一摞脉案，眉头深锁：“这场山瘴极反常。凡身具半丝灵根的孩童、散修，一入青州北麓便高热萎靡，像经脉被焦躁异气搅乱。可像我这般天生没有灵根的普通凡人，日日守在病榻前反倒安然无恙。{{honorific}}，你说，是不是北麓暗坊私炼丹药漏出的废气混进了山泉？”';
      },
    ],
    choices: [
      {
        id: 'plague1_fund_clinic',
        label: '留下一百灵石托车马搜罗乡野散存的清心药苗，并运灵力助她稳住重症病患',
        visible: (s) => isSuZhiweiAlive(s),
        requirement: { minSpiritStones: 100, lockReason: '需灵石 100' },
        insightTags: ['耗灵石救人', '苏知微深厚羁绊', '得秘闻【凡人独免异毒之谜】'],
        effect: (s) => ({
          spiritStones: -100,
          mind: 10,
          righteous: 14,
          worldly: 12,
          setRealm: nextQiRealm(s),
          addTags: ['qingzhou_guardian'],
          addTruthClues: ['clue_mortal_blindspot'],
          setFlags: {
            plague_arc_step1: true,
            funded_qingzhou_clinic: true,
            plague1_old_friend:
              s.companions.su_zhiwei.met || s.tags.includes('qingzhou_vow'),
          },
          companionUpdates: {
            su_zhiwei: {
              meet: true,
              markSeen: true,
              affectionDelta: 15,
              setStage: 2,
              chronicle: '青州山瘴中你慷慨解囊、不避凶险相助杏林，她深夜为你煮了碗桂花汤圆，久久未语。',
            },
          },
          logSummary: '掷百枚灵石相助苏知微抗击青州山瘴，从医案中悟得【凡人独免异毒之谜】。',
        }),
        outcome: [
          '你二话不说掏出一百灵石，托镇上车马分赴周边三县山村搜罗乡野散存的清心草药苗——凡俗山野初采的青草虽远不如坊市精炼入丹的灵草昂贵，却足以熬汤压住燥热；你又连续七昼夜以自身灵力替重症孩童护脉镇热。原本死气沉沉的药棚，终于第一次传出孩童退烧后的啼哭声。',
          (s) =>
            `深夜药棚熄灯后，苏知微端来两碗热腾腾的桂花汤圆。她看着你${
              s.flags.plague1_old_friend ? '依旧年轻如昔的侧脸' : '被炉火映亮的侧脸'
            }，轻声道：“若是修仙界的人都像你一样，长生或许也没那么遥远清冷。”而你握着那卷医案，心头却隐有所悟——暗坊漏出的残烬星灰废气专扰灵窍，反倒伤不到天生没有灵根的寻常百姓。`,
        ],
        outcomeContinueLabel: '珍藏医案线索 · 暂别杏林',
        bridgeNote: '你倾资相助青州杏林后，苏知微医案中【凡人独免异毒之谜】的规律令你久久思索。',
        next: 'act2_hub',
      },
      {
        id: 'plague1_help_labor',
        label: (s) =>
          s.relics.includes('qingzhou_silver_needle')
            ? '取出【杏林银针匣】驻留药棚四月，施针逼毒并共理医案'
            : '手头灵石紧俏，便亲身留驻杏林半载以灵气逼毒、照料伤患',
        visible: (s) => isSuZhiweiAlive(s),
        subtext: (s) =>
          s.relics.includes('qingzhou_silver_needle')
            ? '银针定脉事半功倍，省去两月光阴且心境更稳。'
            : '虽耗去半年光阴与精力，却也能护住大半病人并记下宝贵医案。',
        insightTags: (s) => [
          s.relics.includes('qingzhou_silver_needle') ? '银针省时至4月' : '耗时半载',
          '苏知微好感',
          '得秘闻【凡人独免异毒之谜】',
        ],
        effect: (s) => {
          const hasNeedle = s.relics.includes('qingzhou_silver_needle');
          return {
            timeMonths: hasNeedle ? 4 : 6,
            mind: hasNeedle ? 15 : 12,
            righteous: 10,
            worldly: 10,
            setRealm: nextQiRealm(s),
            addTags: ['qingzhou_guardian'],
            addTruthClues: ['clue_mortal_blindspot'],
            setFlags: {
              plague_arc_step1: true,
              plague1_used_needle: hasNeedle,
              plague1_already_peak: s.realm === 'qi_peak',
            },
            companionUpdates: {
              su_zhiwei: {
                meet: true,
                markSeen: true,
                affectionDelta: 13,
                setStage: 2,
                chronicle: '你放下仙途争逐，在青州药棚陪她熬过漫长苦夜。',
              },
            },
            logSummary: '于青州杏林驻守相助苏知微，共参山瘴异象，得【凡人独免异毒之谜】线索。',
          };
        },
        outcome: [
          (s) =>
            s.flags.plague1_used_needle
              ? `你解下剑囊，取出她早年相赠的【杏林银针匣】按穴渡气。银针引脉极省灵力，不过四月便稳住了大半重症药棚，气海反在反复温养间${
                  s.flags.plague1_already_peak ? '又沉实了几分' : '水磨般跨过一重炼气关隘'
                }。`
              : `你解下剑囊，换上粗布衣裳在药棚一住便是整整半载。白日煎药抬水，夜里与苏知微对着油灯一页页核对脉案。在反复以灵力替人祛寒的过程里，你的气海竟也${
                  s.flags.plague1_already_peak ? '磨得愈发沉实' : '水磨般跨过了一重炼气关隘'
                }。`,
          '瘴势稍缓，苏知微眼里却多了一抹难以化开的疲惫。临别时她塞给你一份亲手抄录的《青囊医案》，嘱咐你千万保重，自己却仍坚持守在最后几间病棚不肯歇息。',
        ],
        outcomeContinueLabel: (s) =>
          s.flags.plague1_used_needle
            ? '辞别四月杏林 · 重回尘途'
            : '辞别半载杏林 · 重回尘途',
        bridgeNote: (s) =>
          s.flags.plague1_used_needle
            ? '青州药棚四月相伴令你道心愈发澄明，可苏知微日渐消瘦的身影仍牵动着你的心弦。'
            : '青州药棚半载相伴令你道心愈发澄明，可苏知微日渐消瘦的身影仍牵动着你的心弦。',
        next: 'act2_hub',
      },
      {
        id: 'plague1_record_leave',
        label: '抄录这份惊人医案后婉言告辞，凡尘劫难非我一人之力可挽',
        subtext: '求道者须斩牵挂，你带走了最重要的线索。',
        visible: (s) => isSuZhiweiAlive(s),
        insightTags: ['冷眼出世', '心境', '得秘闻【凡人独免异毒之谜】'],
        effect: {
          mind: 8,
          worldly: -14,
          addTruthClues: ['clue_mortal_blindspot'],
          setFlags: { plague_arc_step1: true, left_qingzhou_coldly: true },
          companionUpdates: {
            su_zhiwei: {
              meet: true,
              markSeen: true,
              affectionDelta: -10,
              setStage: 2,
              chronicle: '你抄录医案后便匆匆离去，她站在药烟里轻声道了句“仙师珍重”。',
            },
          },
          logSummary: '记下青州山瘴【凡人独免异毒之谜】后抽身离去，未深陷红尘瘴局。',
        },
        outcome: [
          '你迅速将“唯天生没有灵根的凡人不受废气侵染”的核心规律誊抄入玉简，旋即起身拱手告辞：“苏姑娘，此事牵扯北麓暗坊异气，非区区草药可解，我须尽早回青岚筹备破境。”',
          '苏知微手里那半碗刚晾温的药茶微微晃了晃。她没有挽留，只是垂眸轻轻笑了笑：“是啊，仙师本就该往云端去，是我耽误你了。珍重。”你转身踏出浓重药烟，背后再无脚步声追来。',
        ],
        outcomeContinueLabel: '收好医案玉简 · 抽身离去',
        bridgeNote: '你带着【凡人独免异毒之谜】的惊人医案离开了青州，只是偶尔想起药烟中那道孤单背影。',
        next: 'act2_hub',
      },
      {
        id: 'plague1_read_late_records',
        label: '于老杏树碑前焚香三拜，抄录她遗留的《青囊医案》后悄然离去',
        subtext: '枯坐数十载已错过凡尘一世，唯有带走她用性命记下的真相。',
        visible: (s) => !isSuZhiweiAlive(s),
        insightTags: ['得秘闻【凡人独免异毒之谜】', '心境沉凝', '收束青州疫线'],
        effect: (s) => ({
          mind: 14,
          worldly: 4,
          addTruthClues: ['clue_mortal_blindspot'],
          completeThreads: ['thread_qingzhou_plague'],
          setFlags: {
            plague_arc_step1: true,
            su_zhiwei_passed: true,
            arc_plague_active: false,
          },
          companionUpdates: s.companions.su_zhiwei.met
            ? {
                su_zhiwei: {
                  markSeen: true,
                  markDeceased: true,
                  silentNotice: true,
                  chronicle: '你闭关数十载后再返青州杏林，故人早已积劳辞世，只余老杏树下一碑与半生青囊医案。',
                },
              }
            : undefined,
          logSummary: '枯坐数十年后再返青州，苏知微早已辞世，于碑前收下【凡人独免异毒之谜】遗案。',
        }),
        outcome: [
          '你在老杏树下立了半日。山风吹落满地碎白杏瓣，将碑角轻轻盖住。修士一闭关便是半生，凡人的一辈子就在石门开合间无声烧完了。',
          '你替碑前添了三炷清香，将那卷《青囊医案》收入袖中。纸背墨痕犹新，唯余心头思绪翻涌：山瘴异气专扰灵窍、独漏普通凡人，背后究竟藏着何等源头？',
        ],
        outcomeContinueLabel: '拜别素碑 · 重返尘途',
        bridgeNote: '青州故人已成冢中旧影，你怀揣【凡人独免异毒之谜】遗案折返青岚。',
        next: 'act2_hub',
      },
    ],
  },

  act2_arc_plague_2: {
    id: 'act2_arc_plague_2',
    act: 'act2',
    title: '白发与长生',
    subtitle: '卷二 · 青州怪疫（终章）',
    location: '青州城外 · 杏林草庐',
    checkpoint: true,
    checkpointLabel: '卷二 · 青州杏林宿命抉择',
    paragraphs: [
      (s) =>
        isSuZhiweiAlive(s)
          ? `${describeSuParting(s)}青州北麓那股怪异山瘴总算缓缓散去，可连年操劳加上为护住几名垂死孩童强行吸出寒毒，苏知微终究倒在了药炉旁。`
          : '石门开合之间，数十年光阴无声倾泻。当你再度回到青州城外杏林，昔日山瘴早已消散多年，只剩一间打扫得干干净净的空草庐与树下一抔青冢。',
      (s) => {
        if (!isSuZhiweiAlive(s)) {
          return '守庐的年轻医徒红着眼眶递来一只素布小包，里头是晒干的桂花与几页墨迹清秀的残笺：“师父临走前说，长生客闭关动辄数十载，您若迟了些回来，莫要自责。”';
        }
        const suAge = getAgeYears(s.ageMonths) + 4;
        const agePhrase =
          suAge < 30
            ? '不过二十余岁的年纪'
            : suAge < 40
            ? '不过三十余岁的年纪'
            : suAge < 60
            ? '尚不及花甲之年'
            : '已是花甲之年';
        return s.tags.includes('origin_orphan')
          ? `你推开竹门时，她靠在藤椅上盖着厚棉被，${agePhrase}，两鬓已生出刺眼的霜白。而你站在灯影里，气海丰盈、面容如初，一如当年在青岚南市檐下听雨时的模样。`
          : `你推开竹门时，她靠在藤椅上盖着厚棉被，${agePhrase}，两鬓已生出刺眼的霜白。而你站在灯影里，气海丰盈、面容如初，一如当年十六岁离乡时的模样。`;
      },
      {
        when: (s) => isSuZhiweiAlive(s),
        text: '她抬头看你，指尖摩挲着茶杯沿，笑得比山风还轻：“{{name}}，凡人的一辈子原是这么短啊……你若筑了基，便有两百多年好活。我这副身子怕是熬不过几个寒暑了。可别为我耽误了你的仙途。”',
      },
      {
        when: (s) => isSuZhiweiAlive(s),
        text: '炉火噼啪一响，檐雨打湿了青阶。她搁在膝上的手背瘦得透出青筋，你腰间剑柄却还冰凉。',
      },
    ],
    choices: [
      {
        id: 'plague2_use_longevity_dew',
        label: '取出倾尽财力求来的【九转延寿露】，亲手喂她服下续命五十余载',
        subtext: '以稀世地乳换她病骨重春、延寿五十余载；地乳药力醇烈，没有灵根的凡躯毕生只堪承此一瓶，却也替日后另寻医道长生之法留住生机。',
        visible: (s) => isSuZhiweiAlive(s) && s.relics.includes('longevity_dew'),
        insightTags: ['消耗【九转延寿露】', '苏知微至深羁绊', '保她安康入后途'],
        effect: (s) => ({
          removeRelics: ['longevity_dew'],
          mind: 14,
          righteous: 10,
          worldly: 14,
          completeThreads: ['thread_qingzhou_plague'],
          setFlags: {
            su_zhiwei_saved_longlife: true,
            arc_plague_active: false,
          },
          companionUpdates: {
            su_zhiwei: {
              markSeen: true,
              affectionDelta: 24,
              setStance:
                s.companions.su_zhiwei.stance === 'bonded' ||
                s.companions.su_zhiwei.affection + 24 >= 75
                  ? 'bonded'
                  : 'confidant',
              setStage: 3,
              chronicle: '油尽灯枯之际，你以稀世【九转延寿露】为她洗去沉疴、续命五十余载，约定来日山河重逢。',
            },
          },
          logSummary: '以【九转延寿露】救活油尽灯枯的苏知微，护住这份红尘深情，继续踏上问仙之路。',
        }),
        outcome: [
          '“谁说凡人的命就只能任由岁月催老？”你拔开玉瓶塞子，一缕清冽生机瞬间盈满整间草庐。苏知微认出那是坊市千金难买的延寿奇珍，急忙推拒，却被你轻柔而坚定地按住手背，一点点喂她服下。',
          '半个时辰后，温润地乳化作暖流游遍她的肺腑，苍白如纸的脸颊竟肉眼可见地泛起血色，连折磨她数月的寒咳都彻底平息！你替她切过脉象，知这地乳药力醇厚，天生没有灵根的凡人躯体毕生只堪承此一瓶；可仅这一瓶，也足以替她硬生生续出五十余载安康阳寿，甚至替日后若能在洞府炼成温润草木仙丹、寻得医道延年之法留下一线生机。她怔怔摸着自己重新温热起来的掌心，泪珠大颗滚落下来，哽咽道：“你把这样贵重的东西给了我……{{name}}，那你一定要平安筑基，不许食言，我在杏林等你回来。”',
          '雨声渐停，你替她重新燃旺炭炉，第一次觉得脚下的长生路不再那么孤单。',
        ],
        outcomeContinueLabel: '定下重逢之约 · 昂首归途',
        bridgeNote: '【九转延寿露】已替苏知微续命五十余载，你与她约定筑基之后再回青州看杏花。',
        next: 'act2_hub',
      },
      {
        id: 'plague2_spend_stones_medicine',
        label: (s) =>
          s.flags.funded_qingzhou_clinic
            ? '再出一百灵石延请青州府名医并以本命灵气替她温养肺腑'
            : '散尽一百八十灵石延请青州府名医并以本命灵气替她温养肺腑',
        subtext: (s) =>
          s.flags.funded_qingzhou_clinic
            ? '你先前已掷百石捐药，丹阁老医感念义举仅收药材成本百石。'
            : '以重金请动丹阁老医并耗真元护脉，替她争回往后的安稳岁月。',
        visible: (s) => isSuZhiweiAlive(s),
        requirement: {
          custom: (s) => {
            const cost = s.flags.funded_qingzhou_clinic ? 100 : 180;
            return s.spiritStones >= cost
              ? { ok: true }
              : { ok: false, reason: `需灵石 ${cost}` };
          },
        },
        insightTags: (s) => [
          s.flags.funded_qingzhou_clinic ? '义举折价 100 灵石' : '耗 180 灵石',
          '稳住苏知微性命',
          '苏知微深厚羁绊',
        ],
        effect: (s) => {
          const cost = s.flags.funded_qingzhou_clinic ? 100 : 180;
          return {
            spiritStones: -cost,
            mind: 10,
            worldly: 10,
            completeThreads: ['thread_qingzhou_plague'],
            setFlags: {
              su_zhiwei_stabilized: true,
              arc_plague_active: false,
            },
            companionUpdates: {
              su_zhiwei: {
                markSeen: true,
                affectionDelta: 16,
                setStage: 3,
                chronicle: '你耗费重金与真元将她从鬼门关拉回，她握着你的袖口泣不成声。',
              },
            },
            logSummary: s.flags.funded_qingzhou_clinic
              ? '再出百石请名医并耗真元稳住苏知微沉疴，替她争回往后的安稳岁月。'
              : '散财百八十灵石并耗费真元稳住苏知微沉疴，替她争回往后的安稳岁月。',
          };
        },
        outcome: [
          (s) =>
            s.flags.funded_qingzhou_clinic
              ? '你耗去两张神行符星夜兼程，数日内自青州府丹阁请来老医。老医久闻你先前掷百石救疫之义，只收了百块灵石药材本钱便随你赶赴杏林，又经你整整三日以炼气真元替她逼出肺腑寒毒，终究硬生生将她从鬼门关前拽了回来。'
              : '你耗去两张神行符星夜兼程，数日内散尽一百八十块灵石自青州府丹阁请来老医，又整整三日以自身炼气真元替她一点点逼出肺腑寒毒。虽比不上延寿神药，终究硬生生将她从鬼门关前拽了回来。',
          '苏知微醒来时，见你眼底布满血丝，忍不住攥紧你的袖口泣不成声：“值什么……我这副凡胎俗骨，值得你散尽家财去救吗？”你只替她拭去泪痕，轻声答她：“灵石散了还能再赚，人没了，这世间就真的少了一盏灯。”',
        ],
        outcomeContinueLabel: '安顿好杏林 · 重整仙途',
        bridgeNote: '你散尽重金终究稳住了苏知微的性命，可岁月无情，你深知自己必须尽快踏入更高境界。',
        next: 'act2_hub',
      },
      {
        id: 'plague2_stay_forever_ending',
        label: '【红尘抉择】仙门冷酷、长生孤寂，你解下佩剑，愿散功留守杏林陪她走完凡尘一生',
        subtext: '放弃筑基与修仙之途，直接收束为温情独立结局【青州烟火】。',
        // 已与旁人结为唯一道侣，便不再有与她共守白头这条路
        visible: (s) =>
          isSuZhiweiAlive(s) &&
          s.companions.su_zhiwei.affection >= 20 &&
          !hasOtherDaoPartner(s, 'su_zhiwei'),
        insightTags: ['步入独立结局【青州烟火】'],
        effect: {
          companionUpdates: {
            su_zhiwei: {
              markSeen: true,
              affectionDelta: 30,
              setStance: 'bonded',
              chronicle: '你为她停下了逐仙的脚步，青州杏林从此多了一盏共守白头的灯。',
            },
          },
          logSummary: '放弃长生仙途，留守青州杏林陪伴苏知微共度人间烟火。',
        },
        outcome: [
          '你沉默地走到药案前，解下陪伴多年的长剑与储物囊，轻轻放在了满是药香的木桌上。“两百年的孤身长生，我不要了。”',
          '苏知微浑身一震，不可置信地抬头望你。你蹲下身握住她微凉的手，将最后一缕灵气化作温和春风替她暖身、顺势逼散肺腑寒毒，然后任由一身修为缓缓散归夜雨。从此不再逆天争命，只陪她看花开花落、共守白头。',
        ],
        outcomeContinueLabel: '展卷终局 · 【青州烟火】',
        next: 'ending_qingzhou_hearth',
      },
      {
        id: 'plague2_farewell_dao',
        label: '替她掖好被角，守过这一夜细雨，天明后忍痛转身继续问仙',
        subtext: '唯有修至更高境界，或许才真有打破生死与天命的资格。',
        visible: (s) => isSuZhiweiAlive(s),
        insightTags: ['苍凉心境大进', '出世', '苏知微遗憾离别'],
        effect: (s) => ({
          mind: 16,
          worldly: -10,
          completeThreads: ['thread_qingzhou_plague'],
          setFlags: {
            su_zhiwei_fading: true,
            arc_plague_active: false,
          },
          companionUpdates: {
            su_zhiwei: {
              markSeen: true,
              affectionDelta: s.flags.left_qingzhou_coldly ? 2 : 6,
              setStage: 3,
              chronicle: s.flags.left_qingzhou_coldly
                ? '细雨长夜你替她添了一宿炭火，天明后悄然留书离去，两人之间仍隔着一道冷雾。'
                : '夜雨相伴至天明，她笑着送你出门，却没敢看你远去的背影。',
            },
          },
          logSummary: '伴病重的苏知微坐尽细雨长夜，怀着沉重红尘之念重返仙途。',
        }),
        outcome: [
          (s) =>
            s.flags.left_qingzhou_coldly
              ? '那一夜谁也没有多话。你替她添了一宿炭火，听着檐外细雨打阶。天色擦白时，她已在棉被里沉沉睡去。'
              : s.tags.includes('qingzhou_vow')
              ? '那一夜你们没再提仙凡生死。你替她添了一宿炭火，听着檐外细雨，聊起十四岁那年青州城外的桂花与旧事，仿佛光阴真停在了旧梦里。'
              : '那一夜你们没再提仙凡生死。你替她添了一宿炭火，听着檐雨滴阶，只捡着疫棚里几桩琐事与草药名目慢慢叙话。',
          '天色微明，你替熟睡的她掖好被角，留下一纸道别，转身步入清晨薄雾。心口空落落的，道心反倒在这一刻清寒如冰。若不能站到足够高的地方，便永远留不住想留的人。',
        ],
        outcomeContinueLabel: '踏入清晨薄雾 · 忍痛问仙',
        bridgeNote: '青州细雨那一夜的告别沉重如山，你的心境在痛楚中骤然蜕变，唯余破境之念。',
        next: 'act2_hub',
      },
      {
        id: 'plague2_late_mourning',
        label: '在青冢前接过干桂花与残笺，默坐半日后挥袖辞别杏林',
        subtext: '数十年闭关已隔阴阳，唯余一缕旧香随你入道。',
        visible: (s) => !isSuZhiweiAlive(s),
        insightTags: ['心境澄明', '收束青州疫线'],
        effect: (s) => ({
          mind: 16,
          worldly: 4,
          completeThreads: ['thread_qingzhou_plague'],
          setFlags: {
            su_zhiwei_passed: true,
            arc_plague_active: false,
          },
          companionUpdates: s.companions.su_zhiwei.met
            ? {
                su_zhiwei: {
                  markSeen: true,
                  markDeceased: true,
                  silentNotice: true,
                  chronicle: '数十年闭关后再临杏林，她早已安然辞世，唯留干桂花与一纸残笺托徒转交。',
                },
              }
            : undefined,
          logSummary: '数十年闭关后再返青州杏林，故人已逝，独对青冢收下干桂花与残笺。',
        }),
        outcome: [
          '残笺字迹清秀克制，只写着城外病棚全撤、药田已托给阿芸打理，末行轻轻搁了一句：“望你早日筑基，莫忘当年桂花香。”',
          '你在坟前坐到日落西山，把那小包晒干的桂花贴身收进怀里。凡人岁月如露如电，长生路却还漫长。',
        ],
        outcomeContinueLabel: '收好桂花残笺 · 重返尘途',
        bridgeNote: '杏林草庐已成旧梦，你携苏知微遗留的干桂花与残笺重归青岚。',
        next: 'act2_hub',
      },
    ],
  },

  // ==================== 暗线四：北麓古阵与远航往事（苍溟长线） ====================
  act2_arc_vein_1: {
    id: 'act2_arc_vein_1',
    act: 'act2',
    title: '北麓古阵',
    subtitle: '卷二 · 青州古脉（上）',
    location: '青州北麓 · 上古星阵灵窟',
    paragraphs: [
      '顺着夜半古钟般的沉鸣寻入青州北麓的断崖裂隙，地下百丈处竟豁然开朗。这里曾是一条足够养活三座大宗的上品灵脉，如今因三千年灵潮低谷与近来盗矿者私掘而大半空寂，唯余满地微光闪烁的灵晶碎屑。',
      '更令你屏息惊叹的，是整座溶洞穹顶与岩壁上镌刻的巨型青铜星阵！阵纹宏阔古朴、宛如天星垂野，阵心遥指九霄星河，隐隐流转着三千年前初代先贤留下的接引古意——阵眼浅坑里还落着几枚微温的灰白玉片，隐约残留着几笔难以辨认的焦痕篆字。',
      {
        when: (s) => s.companions.cang_ming.met,
        text: '焦黑断玉剧烈震颤，苍溟的声音头一回没了戏谑，只剩跨越三千年时光的苍凉与怅惘：“……竟然还亮着微光。这是当年我们九人合筑的九州北麓接引支阵，本是用来接引沧溟星海远行同袍回家的！可惜阵眼残损，连彼岸寄回的星讯都在虚空罡风里灼成了灰片。”',
      },
      {
        when: (s) => !s.companions.cang_ming.met,
        text: '细看青铜阵眼的断口，一道三千年前的古老剑痕把崩裂的阵石稳稳托住，缝隙里卡着半枚被天雷灼黑的古青玉。你伸手将它撬出来的刹那，玉身骤暖，一道沧桑而孤傲的男声顺着掌心灵力撞入识海：“……终于有后辈摸进北麓接引支阵了。站稳了，本座苍溟，替你压住这阵眼余波！”',
      },
    ],
    choices: [
      {
        id: 'vein1_study_sigil',
        label: '顶着古阵余波临摹青铜接引星纹，并拾起阵心那枚微温的灰白玉片',
        insightTags: ['得秘闻【北麓古阵接引纹】', '得【九霄落灰玉片】', '苍溟结缘'],
        effect: (s) => ({
          might: 8,
          mind: 10,
          setRealm: nextQiRealm(s),
          addTags: ['vein_witness'],
          addRelics: ['heaven_dust_shard', 'charred_jade_relic'],
          addTruthClues: ['clue_ancient_vein_sigil'],
          setFlags: { vein_arc_step1: true, cangming_awake: true },
          companionUpdates: {
            cang_ming: {
              meet: true,
              markSeen: true,
              affectionDelta: 12,
              setStage: 2,
              chronicle: '北麓古阵前与你共睹三千年前的接引星纹，见你沉心拓阵收片，收起几分傲色。',
            },
          },
          logSummary: '深入青州北麓地底灵窟目睹上古青铜接引古阵，获【北麓古阵接引纹】与【九霄落灰玉片】。',
        }),
        outcome: [
          '古阵残余星压沉重如潮，你沉气凝神，将岩壁上最核心的接引星纹一一拓入脑海，反手以剑尖从青铜阵眼拾起一枚微温奇异的【九霄落灰玉片】——玉片边缘竟似有半行烧焦的古篆家书字影！',
          '阵眼剧震欲塌，苍溟清喝一声催动残识护着你疾掠出洞。站在断崖山风里，苍溟收起几分孤傲：“好眼光。连跨越星海罡风灼裂的落灰玉片都识得留存……等下次你准备好，我带你看看三千年前天门初开、群仙远赴沧溟星海那夜的真正模样。”',
        ],
        outcomeContinueLabel: '收好落灰玉片 · 攀出古脉裂隙',
        bridgeNote: '你亲眼见证了青州北麓的上古青铜接引古阵，怀中【九霄落灰玉片】与断玉正隐隐共鸣。',
        next: 'act2_hub',
      },
      {
        id: 'vein1_salvage_crystals',
        label: '听从苍溟指点，借古阵星潮间隙抢挖一袋残存灵脉余晶',
        insightTags: ['大额灵石', '得秘闻【北麓古阵接引纹】', '苍溟好感'],
        effect: (s) => ({
          spiritStones: 165,
          might: 6,
          setRealm: nextQiRealm(s),
          addTags: ['vein_witness'],
          addRelics: ['charred_jade_relic'],
          addTruthClues: ['clue_ancient_vein_sigil'],
          setFlags: { vein_arc_step1: true, cangming_awake: true },
          companionUpdates: {
            cang_ming: {
              meet: true,
              markSeen: true,
              affectionDelta: 14,
              setStage: 2,
              chronicle: '他指点你趁古阵换气抢挖灵脉余晶，笑称“既要重走星途，总得先攒足盘缠”。',
            },
          },
          logSummary: '于北麓古阵前借苍溟指点抢得百六十五灵石，洞悉【北麓古阵接引纹】之秘。',
        }),
        outcome: [
          '“左三丈，岩缝底下还有几块当年封阵留下的聚灵晶，趁阵纹换气只有二十息，快收！”在苍溟精准的指点下，你手起剑落连撬带卷，在青铜阵纹再度鸣响前惊险抢出足足折合一百六十五块灵石的灵脉余晶！',
          '稳稳掠出地窟后，你扶着山壁喘息，苍溟却在识海里畅快大笑：“哈哈哈哈，留给后人当盘缠总比便宜那些盗矿贪商强！等下次再来这古脉深处，本座给你看场三千年前的旧梦。”',
        ],
        outcomeContinueLabel: '满载灵晶脱险 · 归返整备',
        bridgeNote: '你自青州北麓古阵满载而归，断玉中苍溟似乎还有一段三千年前远航星海的记忆要向你敞开。',
        next: 'act2_hub',
      },
      {
        id: 'vein1_suppress_soul',
        label: '冷眼压下断玉躁动，以神识强截一缕古阵星息反哺己身，绝不听残魂摆布',
        subtext: '对来历不明的三千年残魂步步设防，以己为先。',
        insightTags: ['强压残魂', '修为与心境', '苍溟芥蒂'],
        effect: (s) => ({
          might: 10,
          mind: 6,
          righteous: -8,
          setRealm: nextQiRealm(s),
          addTags: ['vein_witness'],
          addRelics: ['charred_jade_relic'],
          addTruthClues: ['clue_ancient_vein_sigil'],
          setFlags: { vein_arc_step1: true, cangming_awake: true, cangming_suppressed: true },
          companionUpdates: {
            cang_ming: {
              meet: true,
              markSeen: true,
              affectionDelta: -14,
              setStage: 2,
              chronicle: '北麓古阵前你强压断玉残识、独截星息，令他对你戒心顿生。',
            },
          },
          logSummary: '深入青州北麓目睹【北麓古阵接引纹】，冷眼压制断玉残魂并独截星息脱身。',
        }),
        outcome: [
          '你根本不理会识海里苍溟的喝阻，反手以灵力锁死断玉震颤，借古阵停顿的刹那生生截下一缕残余星脉精气纳入气海！',
          '跃出断崖后，焦黑断玉里传来一声森冷短嗤：“好一个防人如防贼的小辈。你既信不过本座，便莫怪本座日后也留着三分余地。”山风寂寂，你收起断玉，只觉得攥在自己手里的修为比任何口头盟约都更踏实。',
        ],
        outcomeContinueLabel: '收玉出窟 · 归返整备',
        bridgeNote: '你在北麓古阵强压断玉残识独截星息，与苍溟之间已横生裂痕。',
        next: 'act2_hub',
      },
    ],
  },

  act2_arc_vein_2: {
    id: 'act2_arc_vein_2',
    act: 'act2',
    title: '长明元年远航',
    subtitle: '卷二 · 青州古脉（终章）',
    location: '识海幻境 · 三千年前长明古星台',
    checkpoint: true,
    checkpointLabel: '卷二 · 苍溟三千年记忆回响',
    paragraphs: [
      '再临北麓古阵深处，你以灵力催动焦黑断玉，刹那间星河倒悬，你被拉入了苍溟尘封三千年的记忆长卷。',
      '那一年正是长明元年。九州灵潮鼎盛至极，初代长明真仙推开高天之上的古天门，映入眼帘的并非传言中冷冰冰的仙宫，而是一片璀璨无垠、星辰如海的浩瀚大界——「沧溟星海」！真仙大喜过望，率首批化神先贤驾舟远赴星海建城开宗，与苍溟等留守九州的剑修立下重约：由他们先在彼岸扎根立灯，苍溟等人则留守下界重铸九座「归航古阵」，待双向星桥落成，两界便可自由往来！',
      '谁料天道潮汐盈极而衰。归航主阵将成未成之际，九州恰逢三千年一次的灵潮大退，狂暴的域外虚空罡风骤然席卷古星台！古天门灵力锐减，从此只够单向远赴、再无力承接逆航归舟。苍溟与留守师兄拼死稳住断阵、护住九州山河不遭罡风倒灌，肉身却在护阵雷火中崩碎，唯余一缕剑识寄于【焦黑断玉】沉眠至今；而三千年来偶自九霄飘落的灰白微尘，正是彼岸前辈隔着罡风苦苦寄回的残书余烬。',
      (s) =>
        s.flags.cangming_suppressed
          ? '幻境散尽。苍溟的虚影第一次清清楚楚凝在你身前，青衫微焦，断剑横膝。“这就是长明历的来历。”他眼底透出跨越三千年的沧桑，“你我虽互相提防，可既摸进这古阵深处，三千年的星海旧约你也看明白了。日后修至高处，是帮我重塑肉身一起重铸归航古阵、接三千年故友回家，还是怕了，趁早把断玉扔进深潭？”'
          : s.flags.cangming_taught_qi || s.tags.includes('cangming_pact')
          ? '幻境散尽。苍溟的虚影第一次清清楚楚凝在你身前，青衫微焦，断剑横膝。“这就是长明历的来历。”他神色沉静而悠远，“我教你的功法、给你的眼界，从不是白给的。日后修至高处，是帮我重塑肉身一起点亮归航古阵、接三千年同袍回家，还是怕了，趁早把断玉扔进深潭？”'
          : '幻境散尽。苍溟的虚影第一次清清楚楚凝在你身前，青衫微焦，断剑横膝。“这就是长明历的来历。”他神色沉静而悠远，“我指点你的脉路、借给你的眼界，从不是白给的。日后修至高处，是帮我重塑肉身一起点亮归航古阵、接三千年同袍回家，还是怕了，趁早把断玉扔进深潭？”',
    ],
    choices: [
      {
        id: 'vein2_swear_with_cangming',
        label: '握紧焦黑断玉，与苍溟立誓来日必助他重塑真身、重通星海归途',
        subtext: '与三千年前的留守剑尊深度绑定，彼此交付后背。',
        insightTags: ['得秘闻【长明元年远航旧忆】', '苍溟至深羁绊', '修为与心境大增'],
        effect: (s) => ({
          might: 12,
          mind: 12,
          addTags: ['cangming_pact'],
          addTruthClues: ['clue_changming_night'],
          completeThreads: ['thread_ancient_vein'],
          setFlags: { cangming_vow_sworn: true },
          companionUpdates: {
            cang_ming: {
              markSeen: true,
              affectionDelta: 16,
              setStance:
                s.companions.cang_ming.stance === 'bonded' ||
                s.companions.cang_ming.affection + 16 >= 75
                  ? 'bonded'
                  : 'confidant',
              setStage: 3,
              chronicle: '共历长明元年远航记忆后，你与他定下重塑肉身、重铸归航星阵迎故友归来之重誓。',
            },
          },
          logSummary: '亲历【长明元年远航旧忆】，与苍溟立下重塑肉身、重通两界星桥之重誓。',
        }),
        outcome: [
          '你伸手穿过微温虚影，攥紧焦黑断玉：“长明元年你们没点亮的那座归航古阵，这一世我陪你一起点亮。重塑肉身的奇物我替你找，三千年的星海归舟，我们一起去迎。”',
          '苍溟怔住了。那双孤寂太久的眸子头一回褪尽疏离与沉郁。他起身以断剑轻点你眉心，一缕清越太古剑意直入丹田：“好！{{name}}，本座这条残魂赌在你身上了。先去把筑基关漂漂亮亮劈开！”',
        ],
        outcomeContinueLabel: '携千年重誓 · 步出古脉',
        bridgeNote: '你与苍溟立下了重塑肉身、重通星海归途之重誓，太古剑意在气海中隐隐呼啸。',
        next: 'act2_hub',
      },
      {
        id: 'vein2_cautious_deal',
        label: '坦言自己并非救世圣人，但星海浩瀚令人向往，愿继续互惠同行',
        subtext: '不轻易交出全部信任，保持平等的筹码与清醒。',
        insightTags: ['得秘闻【长明元年远航旧忆】', '苍溟知己', '心境稳固'],
        effect: {
          mind: 14,
          might: 8,
          addTruthClues: ['clue_changming_night'],
          completeThreads: ['thread_ancient_vein'],
          setFlags: { cangming_pragmatic_deal: true },
          companionUpdates: {
            cang_ming: {
              markSeen: true,
              affectionDelta: 16,
              setStance: 'confidant',
              setStage: 3,
              chronicle: '你不唱高调、只论等价筹码，他反倒朗声大笑：“好！清醒沉稳，才走得到化神！”',
            },
          },
          logSummary: '得知【长明元年远航旧忆】后保持清醒，与苍溟确立平等互利之约。',
        },
        outcome: [
          '“我不想被困在灵潮低谷里老死，也乐意亲眼看看那片沧溟星海。”你直视苍溟的虚影，神色从容，“你出古法眼界与星海旧闻，我出性命修为与寻宝之力，各取所需，公平同行。”',
          '苍溟先是一滞，旋即放声大笑，笑声震得古窟尘埃轻扬：“说得好！当年我们几个就是热血上头才误算罡风烈度！就冲你这份清醒，这一程本座陪你走到底！”',
        ],
        outcomeContinueLabel: '定下平等盟约 · 返回尘世',
        bridgeNote: '揭开【长明元年远航旧忆】后，你与苍溟确立了彼此敬重的平等盟约。',
        next: 'act2_hub',
      },
      {
        id: 'vein2_cold_distrust',
        label: '冷笑直言三千年旧约与己无关，此玉只作探路器物，绝不许诺重塑肉身',
        subtext: '彻底撕破温情面纱，将彼此关系推向互相戒备与猜忌的边缘。',
        insightTags: ['得秘闻【长明元年远航旧忆】', '苍溟大幅降好感', '冷酷孤行'],
        effect: {
          mind: 12,
          might: 10,
          righteous: -10,
          addTruthClues: ['clue_changming_night'],
          completeThreads: ['thread_ancient_vein'],
          setFlags: { cangming_distrusted: true },
          companionUpdates: {
            cang_ming: {
              markSeen: true,
              affectionDelta: -18,
              setStance: 'rival',
              setStage: 3,
              chronicle: '长明元年记忆回响之后，你冷言只视断玉为探路器物，三千年孤魂眸中寒意骤凝。',
            },
          },
          logSummary: '洞悉【长明元年远航旧忆】后拒绝承诺为苍溟塑躯，彼此心生深重猜忌。',
        },
        outcome: [
          '“三千年前连九位剑尊联手都折在星海罡风里，如今凭一缕残魂便想让我替你们续完旧梦？”你手指摩挲过冰凉的断玉，嗓音淡漠，“记忆我看完了，这块玉我会带着，至于塑不塑身，全看我日后心情。”',
          '青衫虚影定定盯了你三息，周身剑气骤然冷得像万载寒冰，随即寸寸缩回断玉：“好，真好。三千年后的小辈果然务实狠心。记住你今天说的话，别叫本座逮到反客为主的那一天。”',
        ],
        outcomeContinueLabel: '收好冰冷断玉 · 独自离窟',
        bridgeNote: '你窥见了长明元年的远航旧梦，却也彻底寒了断玉残魂的心，此后彼此只余冷眼提防。',
        next: 'act2_hub',
      },
    ],
  },

  // ==================== 卷二高潮：筑基大关与心魔问心（二阶互动渡劫） ====================
  act2_foundation_gate: {
    id: 'act2_foundation_gate',
    act: 'act2',
    title: '筑基天堑',
    subtitle: '卷二 · 气化灵液',
    location: '青岚静室 · 闭死关',
    checkpoint: true,
    checkpointLabel: '卷二 · 筑基大关前',
    tribulationStage: {
      gate: 'foundation',
      step: 1,
      totalSteps: 2,
      stageLabel: '一阶 · 聚灵叩关',
    },
    paragraphs: [
      {
        when: () => true,
        text: '{{year}}，你今岁已{{age}}岁。丹田气海胀满如欲决的春湖，经脉隐隐发痛。十之八九的炼气修士，终老一生都折在这道「筑基天堑」前。',
        again: '{{year}}，你今岁已{{age}}岁。你又一次站到「筑基天堑」前，细察丹田气海。',
      },
      {
        when: () => true,
        text: '气海液化成功，寿元立跃至二百四十载，可御剑穿云踏入九州大局。若功败垂成，轻则道基崩裂，重则爆体身陨。',
        again: '',
      },
      '石室厚门缓缓合拢。你审视着这些年攒下的灵石奇物与自身底气，决意如何叩关？',
    ],
    choices: [
      {
        id: 'found_pill_orthodox',
        label: '吞服【上品筑基丹】，循正统法门稳健凝液铸就无瑕道基',
        subtext: (s) =>
          s.tags.includes('blood_pill_tainted')
            ? '需心境 ≥ 55 以压下早年残烬丹留下的燥热暗伤；成功后铸就【无瑕道基】，大增后续底蕴。'
            : '需心境 ≥ 42 方能驾驭上品丹力；成功后铸就【无瑕道基】，大增后续底蕴。',
        blindSubtext: (s) =>
          s.tags.includes('blood_pill_tainted')
            ? '须有格外沉稳的心境压下早年残烬丹留下的燥热暗伤；成功后铸就【无瑕道基】，大增后续底蕴。'
            : '须心境沉稳方能驾驭上品丹力；成功后铸就【无瑕道基】，大增后续底蕴。',
        visible: (s) => s.relics.includes('foundation_pill'),
        requirement: {
          custom: (s) => {
            const need = s.tags.includes('blood_pill_tainted') ? 55 : 42;
            return s.mind >= need
              ? { ok: true }
              : { ok: false, reason: `正统丹道须心境定力 ≥ ${need}（当前 ${s.mind}）` };
          },
        },
        insightTags: ['正统丹道 · 无瑕道基', '消耗【上品筑基丹】', '增越阶底蕴'],
        effect: {
          timeMonths: 14,
          removeRelics: ['foundation_pill'],
          might: 18,
          mind: 10,
          setFlags: {
            foundation_method: 'orthodox_pill',
            foundation_grade: 'flawless',
          },
          tribulationUpdate: {
            start: {
              gate: 'foundation',
              totalSteps: 2,
              initialStability: 64,
              approach: 'orthodox_pill',
              note: '吞服上品筑基丹护脉起势',
            },
          },
          logSummary: '静室吞服【上品筑基丹】闭关一载余，铸就无瑕道基雏形，直面筑基问心劫。',
        },
        outcome: [
          '【上品筑基丹】入口即化，化作一道沉静醇厚的青色丹河护住四肢百骸。一载零两月静坐之间，暴躁的气海在药力调和下缓缓旋转、压缩，第一滴晶莹剔透的无瑕灵液终于凝落丹田！',
          '偏在此时，四周石壁无声消融，一阵彻骨寒风扑面而来。破境最后一道劫数，心魔幻境降临了。',
        ],
        outcomeContinueLabel: '稳守灵台 · 直面问心幻境',
        next: 'act2_heart_demon',
      },
      {
        id: 'found_array_or_stones',
        label: (s) =>
          s.relics.includes('broken_gathering_array')
            ? '以【残缺聚灵阵盘】配六十灵石引动灵潮，铸就地脉道基'
            : '凭商道阵理豪掷二百二十灵石布设聚灵大阵，以财力硬铺道基',
        subtext: '阵道/商道专属途径：须持有【残缺聚灵阵盘】，或具备商名/商经/暗市客卿/心境≥55 阵理方可布阵。',
        blindSubtext: '阵道/商道专属途径：须持有【残缺聚灵阵盘】，或具备商名/商经/暗市客卿身份，或以沉稳心境通晓阵理，方可布阵。',
        visible: (s) =>
          s.relics.includes('broken_gathering_array') ||
          s.tags.includes('merchant_fame') ||
          s.tags.includes('merchant_manual') ||
          s.tags.includes('dark_market_broker') ||
          s.mind >= 55,
        requirement: {
          custom: (s) => {
            const cost = s.relics.includes('broken_gathering_array') ? 60 : 220;
            return s.spiritStones >= cost
              ? { ok: true }
              : { ok: false, reason: `需灵石 ${cost} 驱动大阵` };
          },
        },
        insightTags: (s) => [
          '阵道/商道专属 · 地脉道基',
          s.relics.includes('broken_gathering_array') ? '阵盘+60灵石' : '耗220灵石',
        ],
        effect: (s) => {
          const useArray = s.relics.includes('broken_gathering_array');
          return {
            timeMonths: 18,
            spiritStones: useArray ? -60 : -220,
            might: 15,
            mind: 8,
            setFlags: {
              foundation_method: 'array_wealth',
              foundation_grade: 'merchant_vein',
            },
            tribulationUpdate: {
              start: {
                gate: 'foundation',
                totalSteps: 2,
                initialStability: useArray ? 60 : 56,
                approach: 'array_wealth',
                note: useArray ? '启聚灵阵盘引潮起势' : '布聚灵大阵铺路起势',
              },
            },
            notice: useArray
              ? '借残缺聚灵阵盘与六十灵石引动灵潮，稳住气海凝液！'
              : '耗费二百二十灵石铺成聚灵阵，滚滚灵光护住经脉！',
            logSummary: useArray
              ? '启【残缺聚灵阵盘】引灵潮凝液，踏入筑基问心关口。'
              : '凭商道阵理耗费二百二十灵石布设聚灵大阵催气化液，直面筑基问心劫。',
          };
        },
        outcome: [
          '灵石如流水般碎成齑粉，静室内灵雾浓得几乎化不开。整整十八个月光阴，你硬是以雄厚财力与精妙阵理铺出了一条直通筑基的灵气长河，滚烫灵气轰然压缩成液！',
          '就在道基即将定型的刹那，灯影骤灭，无尽灰雪自识海深处翻涌而出。你迎来了筑基心魔的终极拷问。',
        ],
        outcomeContinueLabel: '踏入灰雪 · 直面问心幻境',
        next: 'act2_heart_demon',
      },
      {
        id: 'found_cangming_guard',
        label: '请识海中的苍溟以三千年前剑意护法，行上古剑基古法',
        subtext: '剑道/古魂专属途径：需与苍溟推心知己（好感≥30）且具【剑意雏形】或【古剑之契】；铸就【太古剑基】，极增越阶战力！',
        blindSubtext: '剑道/古魂专属途径：需与苍溟推心知己且具【剑意雏形】或【古剑之契】；铸就【太古剑基】，极增越阶战力！',
        visible: (s) =>
          s.companions.cang_ming.met &&
          s.companions.cang_ming.stance !== 'estranged' &&
          s.companions.cang_ming.stance !== 'rival',
        requirement: {
          custom: (s) => {
            if (s.companions.cang_ming.affection < 30) {
              return {
                ok: false,
                reason: `须与苍溟推心知己（好感≥30，当前 ${s.companions.cang_ming.affection}）`,
              };
            }
            if (!s.tags.includes('sword_intent_seed') && !s.tags.includes('cangming_pact')) {
              return { ok: false, reason: '须具【剑意雏形】或【古剑之契】方可承受上古剑基' };
            }
            return { ok: true };
          },
        },
        insightTags: ['剑道专属 · 太古剑基', '极强越阶底蕴', '苍溟护法'],
        effect: {
          timeMonths: 12,
          might: 22,
          mind: 8,
          addTags: ['sword_intent_seed'],
          setFlags: {
            foundation_method: 'cangming_ancient',
            foundation_grade: 'sword_ancient',
          },
          tribulationUpdate: {
            start: {
              gate: 'foundation',
              totalSteps: 2,
              initialStability: 62,
              approach: 'cangming_ancient',
              note: '苍溟以太古剑意镇脉起势',
            },
          },
          companionUpdates: {
            cang_ming: {
              affectionDelta: 8,
              chronicle: '你冲刺筑基时他不惜耗损残魂本源替你镇压灵液乱流，助你铸就太古剑基。',
            },
          },
          logSummary: '得苍溟以残魂剑意护法行上古剑基古法，铸成越阶剑道灵液，步入问心劫。',
        },
        outcome: [
          '“凝神守一，别分心！”苍溟低喝一声，焦黑断玉绽出夺目青芒，三千年前的古老剑意化作九道锁链死死箍住你狂暴沸腾的气海！一载苦熬，硬是以最凌厉的上古法门铸成自带锋芒的【太古剑基】。',
          '苍溟的声音明显虚弱了下去：“经脉我替你压住了……有这副太古剑基在身，日后同阶乃至越阶交锋皆不虚旁人。剩下的心魔关，自己劈开它！”话音刚落，灰雪漫天席卷而来。',
        ],
        outcomeContinueLabel: '提剑入幻 · 斩破问心之劫',
        next: 'act2_heart_demon',
      },
      {
        id: 'found_blood_pill',
        label: '吞服【残烬速成丹】，借丹中烈性星灰强行冲破天堑',
        subtext: (s) => {
          const req = s.relics.includes('qingzhou_silver_needle') ? 52 : 62;
          return `【险径速成】须行事不拘常法（正气≤15或已沾残烬伤基）且心境≥${req}（当前 ${s.mind}），否则烈性星灰灼心反噬殒命；强铸【残烬燥基】但惹正道故人忧心。`;
        },
        blindSubtext: (s) => {
          const req = s.relics.includes('qingzhou_silver_needle') ? 52 : 62;
          const verdict =
            s.mind >= req
              ? '以你眼下的心境，尚能压住烈性星灰'
              : '你眼下心境不稳，强行吞服必遭烈性星灰灼心反噬殒命';
          return `【险径速成】须行事不拘常法。${verdict}；强铸【残烬燥基】但惹正道故人忧心。`;
        },
        visible: (s) =>
          s.relics.includes('blood_foundation_pill') &&
          (s.alignment.righteous <= 15 || s.tags.includes('blood_pill_tainted')),
        insightTags: (s) => {
          const req = s.relics.includes('qingzhou_silver_needle') ? 52 : 62;
          return [
            '险径速成 · 残烬燥基',
            s.relics.includes('qingzhou_silver_needle')
              ? `银针安神：心境≥${req}（当前 ${s.mind}）`
              : `心境≥${req}方可压毒（当前 ${s.mind}）`,
            '正道故人忧心',
          ];
        },
        effect: (s) => {
          const hasNeedle = s.relics.includes('qingzhou_silver_needle');
          const fail = s.mind < (hasNeedle ? 52 : 62);
          return {
            timeMonths: fail ? 0 : 8,
            removeRelics: ['blood_foundation_pill'],
            might: fail ? 0 : 22,
            righteous: -18,
            addTags: ['blood_pill_tainted'],
            setFlags: {
              foundation_method: 'blood_pill',
              foundation_grade: fail ? 'failed' : 'blood_demon',
              found_blood_failed: fail,
              found_blood_used_needle: hasNeedle,
            },
            tribulationUpdate: fail
              ? null
              : {
                  start: {
                    gate: 'foundation',
                    totalSteps: 2,
                    initialStability: hasNeedle ? 52 : 46,
                    approach: 'blood_pill',
                    note: '强压残烬丹火逼气化液',
                  },
                },
            companionUpdates: !fail
              ? {
                  ...(s.companions.shen_qingshuang.met
                    ? { shen_qingshuang: { affectionDelta: -10 } }
                    : {}),
                  ...(s.companions.su_zhiwei.met && isSuZhiweiAlive(s)
                    ? { su_zhiwei: { affectionDelta: -8 } }
                    : {}),
                }
              : undefined,
            logSummary: fail
              ? '吞服【残烬速成丹】强冲道基，心境失守遭烈性星灰丹毒反噬。'
              : '吞服【残烬速成丹】强压丹毒逼气化液，铸就霸道残烬道基踏入问心幻境。',
          };
        },
        outcome: [
          (s) =>
            s.flags.found_blood_failed
              ? '焦红丹丸入腹的瞬间，狂暴药力如失控烈火冲垮经脉！藏在丹核里的烈性星灰顺势直冲灵台，你的心境防线终究没能扛住这股霸道灼蚀，气海溃散、神智坠入火海！'
              : s.flags.found_blood_used_needle
              ? '狂暴丹火几乎将你的经脉烧成焦炭，烈性星灰直扑识海！危急关头，你反手自【杏林银针匣】拈出安神银针刺入百会，一缕温润桂花药香稳住摇摇欲坠的灵台，助你硬生生吞下狂暴药力逼气化液！下一刻，灰雪幻境轰然降临。'
              : '狂暴丹火几乎将你的经脉烧成焦炭，烈性星灰更化作燥烈火浪直扑识海！生死关头，你凭着多年磨砺出的坚韧心境强行咬牙锁住灵台清明，硬生生吞下狂暴药力逼气化液！下一刻，灰雪幻境轰然降临。',
        ],
        outcomeContinueLabel: (s) =>
          s.flags.found_blood_failed ? '丹毒反噬 · 展卷终局' : '带伤强撑 · 直面问心幻境',
        next: (s) => (s.flags.found_blood_failed ? 'ending_blood_demon' : 'act2_heart_demon'),
      },
      {
        id: 'found_bare_force',
        label: '不假外物丹药，凭一身磨砺出的修为与心境强行破关',
        subtext: (s) =>
          `无丹无阵硬闯天堑：修为与心境满 145 方能稳渡，95 至 144 间须以重伤换生机，不足 95 则气海崩裂殒命（当前 ${s.might + s.mind}）。`,
        blindSubtext: (s) => {
          const total = s.might + s.mind;
          return `无丹无阵硬闯天堑：${
            total >= 145
              ? '以你眼下的修为与心境，起势可保稳健。'
              : total >= 95
              ? '你眼下底蕴只够勉强一搏，须以重伤换一线生机。'
              : '你眼下底蕴尚浅，贸然强冲必致气海崩裂殒命。'
          }`;
        },
        insightTags: (s) => [
          '零消耗硬冲',
          `稳渡≥145 / 95~144重伤强渡（当前 ${s.might + s.mind}）`,
          '背水强冲',
        ],
        effect: (s) => {
          const total = s.might + s.mind;
          if (total < 95) {
            return {
              timeMonths: 24,
              setFlags: {
                foundation_method: 'bare_force_fail',
                found_bare_failed: true,
                found_bare_injured: false,
              },
              logSummary: '无丹无阵强行冲刺筑基大关，底蕴尚差半寸，气海倾颓折戟静室。',
            };
          }
          const strong = total >= 145;
          return {
            timeMonths: 24,
            mind: strong ? 8 : 2,
            might: strong ? 8 : -2,
            setFlags: {
              foundation_method: strong ? 'bare_force' : 'bare_force_injured',
              found_bare_failed: false,
              found_bare_injured: !strong,
            },
            tribulationUpdate: {
              start: {
                gate: 'foundation',
                totalSteps: 2,
                initialStability: strong ? 54 : 36,
                approach: strong ? 'bare_force' : 'bare_force_injured',
                note: strong ? '凭浑厚底蕴硬凝灵液' : '带伤强凝灵液，气海微颤',
              },
            },
            logSummary: strong
              ? '无丹无阵枯坐两载硬熬气海，绝处逢生凝出纯粹灵液，步入问心劫。'
              : '无丹无阵强冲筑基虽受内伤折损两分修为，仍咬牙凝出灵液踏入问心劫。',
          };
        },
        outcome: [
          (s) =>
            s.flags.found_bare_failed
              ? '两载硬冲，稀薄天地灵气终究难以为继。最后关头丹田灵流倒灌失控，你喷出一口逆血，听见气海深处传来瓷器崩裂般的脆响。无丹无阵之下，终差了半寸火候。'
              : s.flags.found_bare_injured
              ? '两载枯坐，无丹无阵。狂暴灵气撕裂数道侧脉，你满口腥甜，硬凭一口孤勇把散乱气海死死压成灵液！虽落下内伤折了些许修为，道基总算立住。眼前石壁无声消融，问心幻境已至。'
              : '两载孤坐，无丹无阵。你凭一口不肯屈于天命的孤勇硬熬气海！灵力压榨到极致那一瞬，一滴比任何丹药催化都更纯粹的灵液轰然凝成。识海微震，问心幻境已在眼前展开。',
        ],
        outcomeContinueLabel: (s) =>
          !s.flags.found_bare_failed ? '绝处逢生 · 直面问心幻境' : '气海倾颓 · 展卷终局',
        next: (s) =>
          !s.flags.found_bare_failed ? 'act2_heart_demon' : 'ending_fallen_path',
      },
      {
        id: 'found_slow_grind',
        label: '暂不硬冲，闭死关枯坐十五载，拿寿元水磨气海底蕴',
        subtext: '零灵石苦磨十五年换取修为与心境各六点（此境限闭一轮）。若岁月耗尽仍未破境，恐将坐化老死。',
        blindSubtext: '零灵石苦磨十五年，修为与心境皆有所进益（此境限闭一轮）。若岁月耗尽仍未破境，恐将坐化老死。',
        requirement: {
          maxUsesInAct: {
            key: 'found_slow_grind',
            max: 1,
            reason: '大劫灵潮日紧，此境闭死关至多一轮，再久恐误时局。',
          },
        },
        insightTags: ['耗寿十五载', '此境限1回', '零花费换底蕴'],
        effect: {
          timeMonths: 180,
          might: 6,
          mind: 6,
          trackActionKey: 'found_slow_grind',
          logSummary: '于静室枯坐十五载水磨气海，以岁月换来几分筑基底气。',
        },
        outcome: [
          '静室不见天日，石门外枯荣十五轮。你省下每一枚灵石，只凭凡躯一寸寸筛滤稀薄清气。',
          '起身推门时，两鬓已有微霜。气海比从前沉了一线，窗外山风却催得更紧。',
        ],
        outcomeContinueLabel: '推门出室 · 再作打算',
        bridgeNote: '十五载枯坐换来几分底蕴，寿元也悄然折去一大截。',
        next: 'act2_hub',
      },
      {
        id: 'found_back',
        label: '暂缓筑基，退回青岚再作筹备',
        next: 'act2_hub',
      },
    ],
  },

  act2_heart_demon: {
    id: 'act2_heart_demon',
    act: 'act2',
    title: '问心幻境',
    subtitle: '卷二 · 问心之劫',
    location: '识海深处 · 无尽灰雪',
    tribulationStage: {
      gate: 'foundation',
      step: 2,
      totalSteps: 2,
      stageLabel: '二阶 · 问心稳基',
    },
    paragraphs: [
      '灵气轰然化液的刹那，你眼前石室骤然坍塌，化作漫天无声飘落的灰白雪原。一道与你容貌一模一样的黑影立在雪中，轻声发问：',
      (s) => {
        if (s.companions.su_zhiwei.met && s.companions.su_zhiwei.affection >= 20) {
          return '“你看看自己，容颜永驻，却眼睁睁看着杏林故人白发苍苍。所谓长生，不过是把在乎你的人一个个送进黄土。你真敢走下去吗？”';
        }
        if (s.companions.shen_qingshuang.met && s.companions.shen_qingshuang.stance === 'estranged') {
          return '“为了区区一枚筑基丹，你连飞升崖上并肩之人都敢弃之不顾。今日铸成的道基，沾的全是凉薄之血，你夜里睡得安稳吗？”';
        }
        if (s.truthClues.includes('clue_changming_night')) {
          return '“你已经见过三千年前长明元年星海罡风折断归航古阵的旧影。连当年绝顶剑尊都留守三千年未通归途，你如今拼死筑基，当真能点亮那座星桥吗？”';
        }
        if (s.truthClues.includes('clue_stele_gap')) {
          return '“你已经亲眼见过飞升崖碑背的反文。三千年七度登门无一音回，单程易去而逆航难返，你如今拼死筑基，岂非自投遥不可及的星海迷途？”';
        }
        if (s.truthClues.length >= 2) {
          const hasVein =
            s.truthClues.includes('clue_vein_drain') ||
            s.truthClues.includes('clue_ancient_vein_sigil');
          const hasBlood = s.truthClues.includes('clue_blood_pill_dust');
          const hasMortal = s.truthClues.includes('clue_mortal_blindspot');
          if (hasVein && hasBlood) {
            return '“青州灵矿遭人虚报封囤，市井残烬丹伤人道基。世局暗流重重，你如今拼死筑基，究竟是求自在长生，还是跳进更深的泥淖？”';
          }
          if (hasVein && hasMortal) {
            return '“青州北麓古阵尘封千年，城外山瘴专扰有灵根者。天地灵潮正处低谷，你如今拼死筑基，究竟能改变几分？”';
          }
          if (hasBlood && hasMortal) {
            return '“暗市残烬丹藏着烈性星灰，青州山瘴专扰身具灵根之人。仙途暗处波澜暗涌，你如今拼死筑基，究竟能否守住本心？”';
          }
          return '“你已窥见这方仙途暗藏的诸多疑云。灵潮低谷步履维艰，你如今拼死筑基，究竟是在求仙，还是徒添牵挂？”';
        }
        return '“三千年飞升无归音，灵潮又在缓退低谷。你耗尽寒暑踏上这条漫漫长路，究竟是在求仙，还是在自欺欺人？”';
      },
      (s) => {
        const dh = s.flags.dao_heart;
        if (dh === 'seek_longevity') {
          return '雪声呜咽里，十六岁初入尘世那句“唯我身久存”的初念忽在耳畔响起。黑影轻叹：“为了多活两百载，要看遍山河更替、故人白头，这算哪门子长生？”';
        }
        if (dh === 'seek_truth') {
          return s.truthClues.includes('clue_changming_night')
            ? '雪声呜咽里，十六岁那句“我偏要看个明白”的初念忽在耳畔响起。黑影低问：“知道了沧溟星海远隔罡风又如何？你手里这把炼气小剑，够得着九霄归航古阵么？”'
            : '雪声呜咽里，十六岁那句“我偏要看个明白”的初念忽在耳畔响起。黑影低问：“就算三千年无人回音，你手里这把炼气小剑劈得开高天迷雾么？”';
        }
        if (dh === 'seek_fortune') {
          return '雪声呜咽里，十六岁那句“掌财结缘、快意人间”的初念忽在耳畔响起。黑影轻笑：“满袖灵石买得来一城体面，买得来通往星海的舟船么？”';
        }
        if (dh === 'protect_one') {
          return '雪声呜咽里，十六岁那句“人间总该留一盏灯”的初念忽在耳畔响起。黑影轻叹：“自身尚在尘途，连故人白头都拦不住，还敢妄谈护人周全？”';
        }
        return null;
      },
      '丹田灵液骤寒骤沸，只待你开口作答。',
    ],
    choices: [
      {
        id: 'demon_answer_method',
        label: (s) => {
          const def = getCultivationMethodDef(s);
          return def
            ? `催动本命功法《${def.name}》专属解招【${def.tribulationMoveName}】，以本命道韵破妄稳基`
            : '运起平日吐纳真元稳守道基';
        },
        subtext: (s) => {
          const def = getCultivationMethodDef(s);
          return def
            ? `本命功法专属破劫：${def.tribulationMoveDesc}大幅提升稳度，极易铸就【上品无瑕】筑基道基。事后稳固道基五载。`
            : '以稳健真元护住灵台，事后稳固道基五载。';
        },
        visible: (s) => Boolean(getCultivationMethodDef(s)),
        insightTags: ['本命功法专属破劫', '大幅增稳度 · 易成上品无瑕'],
        effect: (s): ChoiceEffect => {
          const def = getCultivationMethodDef(s);
          const stab = (s.tribulation?.stability ?? 56) + 24 + getMethodTribulationBonus(s);
          const grade = evaluateTribulationResult(stab, {
            flawlessAt: 80,
            steadyAt: 56,
            scarredAt: 40,
            fatalFloor: 18,
          });
          const resolvedGrade =
            grade === 'flawless' ? 'flawless' : grade === 'scarred' ? 'scarred' : 'steady';
          return {
            timeMonths: 60,
            might: resolvedGrade === 'flawless' ? 12 : 8,
            mind: resolvedGrade === 'flawless' ? 14 : 10,
            renown: resolvedGrade === 'flawless' ? 4 : 0,
            setRealm: 'foundation_early',
            setAct: 'act3',
            addTags: ['foundation_dao'],
            tribulationUpdate: {
              advanceStep: 2,
              stabilityDelta: 24 + getMethodTribulationBonus(s),
              recordGrade: { gate: 'foundation', grade: resolvedGrade },
              clearAfterRecord: true,
            },
            logSummary: def
              ? `于筑基问心劫催动《${def.name}》【${def.tribulationMoveName}】破妄稳基，踏入【筑基初期】！`
              : '于筑基问心劫稳守道基，踏入【筑基初期】！',
          };
        },
        outcome: [
          (s) => {
            const def = getCultivationMethodDef(s);
            return def
              ? `你合目默运《${def.name}》，本命真元沿周天奔涌而出，一式【${def.tribulationMoveName}】如清光劈开漫天灰雪！心魔黑影尚未再辩，便在纯正道韵里寸寸溃散。`
              : '你运转真元稳守识海，漫天灰雪刹那消融。';
          },
          '丹田灵液澄明厚重、一丝杂气也无。你又在洞府静修五载打磨初成道基，再推门而出时已是寿逾二百四十载的筑基真人，九州大局正待落子。',
        ],
        outcomeContinueLabel: '破关而出 · 启幕第三卷《世局动》',
        next: 'act3_opening',
      },
      {
        id: 'demon_answer_relic',
        label: '引动洞府温养过的随身奇物护住识海，借器韵清鸣震散幻境',
        subtext: '洞府温养灵韵专属：借温养奇物稳住心神，有效平抑气海震荡。事后稳固道基五载。',
        visible: (s) => getMaxNurturedRelicLevel(s).level >= 1,
        insightTags: ['温养奇物护道', '稳度大增'],
        effect: (s): ChoiceEffect => {
          const { level } = getMaxNurturedRelicLevel(s);
          const stab = (s.tribulation?.stability ?? 56) + 18 + level * 5;
          const res = evaluateTribulationResult(stab, {
            flawlessAt: 80,
            steadyAt: 56,
            scarredAt: 40,
            fatalFloor: 18,
          });
          const grade =
            res === 'flawless' ? 'flawless' : res === 'scarred' ? 'scarred' : 'steady';
          return {
            timeMonths: 60,
            might: grade === 'flawless' ? 10 : 7,
            mind: grade === 'flawless' ? 13 : 10,
            setRealm: 'foundation_early',
            setAct: 'act3',
            addTags: ['foundation_dao'],
            tribulationUpdate: {
              advanceStep: 2,
              stabilityDelta: 18 + level * 5,
              recordGrade: { gate: 'foundation', grade },
              clearAfterRecord: true,
            },
            logSummary: '于筑基问心劫引动洞府温养奇物清鸣破幻，平安踏入【筑基初期】！',
          };
        },
        outcome: [
          '怀中经年温养的奇物感应灵台震荡，骤然发出清越长鸣！温润灵韵顺经脉回流识海，将肆虐灰雪逼退十丈，心魔幻影随之消散无踪。',
          '气海灵液缓缓落定，你再闭门五载稳固道基，昂首踏出青岚静室。',
        ],
        outcomeContinueLabel: '破关而出 · 启幕第三卷《世局动》',
        next: 'act3_opening',
      },
      {
        id: 'demon_answer_defy',
        label: (s) =>
          s.truthClues.includes('clue_changming_night')
            ? '“沧溟星海再远，我手中之剑、脚下之路却是真！正因归途难续，才更要破境去点亮它！”'
            : s.truthClues.includes('clue_stele_gap')
            ? '“三千年无归音又如何，我手中之剑、脚下之路却是真！正因前路迷雾未散，才更要破境去亲眼看清！”'
            : '“前路浩渺未明，我手中之剑、脚下之路却是真！管它九霄罡风几重，破境去看便是！”',
        subtext: '以剑意破妄，事后稳固道基五载。',
        insightTags: ['心境圆满', '铸就筑基道基'],
        effect: (s): ChoiceEffect => {
          const stab = (s.tribulation?.stability ?? 56) + 16 + Math.min(10, Math.floor(s.mind / 8));
          const res = evaluateTribulationResult(stab, {
            flawlessAt: 80,
            steadyAt: 56,
            scarredAt: 40,
            fatalFloor: 18,
          });
          const grade =
            res === 'flawless' ? 'flawless' : res === 'scarred' ? 'scarred' : 'steady';
          return {
            timeMonths: 60,
            mind: grade === 'flawless' ? 12 : 10,
            might: grade === 'flawless' ? 8 : 6,
            setRealm: 'foundation_early',
            setAct: 'act3',
            addTags: ['foundation_dao'],
            tribulationUpdate: {
              advanceStep: 2,
              recordGrade: { gate: 'foundation', grade },
              clearAfterRecord: true,
            },
            logSummary:
              s.truthClues.includes('clue_changming_night') ||
              s.truthClues.includes('clue_stele_gap')
                ? '于筑基心魔幻境中立誓问道星海，道心不折，成功气化灵液踏入【筑基初期】！'
                : '于筑基心魔幻境中斩破迷惘，道心不折，成功气化灵液踏入【筑基初期】！',
          };
        },
        outcome: [
          '你的声音如清雷滚过雪原！黑影微微一怔，旋即在万丈清光中寸寸瓦解。漫天灰雪刹那消融，化作丹田内奔涌不息的灵液大江。',
          '破关之后你又在洞府静修五载稳固初成道基，再推开石门时已是寿逾二百四十载的筑基真人，真正的九州风云正徐徐展开。',
        ],
        outcomeContinueLabel: '破关而出 · 启幕第三卷《世局动》',
        next: 'act3_opening',
      },
      {
        id: 'demon_answer_cherish',
        label: '“长生纵冷，但只要我还活着，便总有再见、守护与改写结局的可能。”',
        subtext: '以牵挂定心，事后稳固道基五载。',
        insightTags: ['红尘道心', '铸就筑基道基'],
        effect: (s): ChoiceEffect => {
          const stab = (s.tribulation?.stability ?? 56) + 16 + Math.min(10, Math.floor(s.mind / 8));
          const res = evaluateTribulationResult(stab, {
            flawlessAt: 80,
            steadyAt: 56,
            scarredAt: 40,
            fatalFloor: 18,
          });
          const grade =
            res === 'flawless' ? 'flawless' : res === 'scarred' ? 'scarred' : 'steady';
          return {
            timeMonths: 60,
            mind: grade === 'flawless' ? 12 : 10,
            worldly: 8,
            setRealm: 'foundation_early',
            setAct: 'act3',
            addTags: ['foundation_dao'],
            tribulationUpdate: {
              advanceStep: 2,
              recordGrade: { gate: 'foundation', grade },
              clearAfterRecord: true,
            },
            logSummary: '怀揣人间牵挂斩破筑基心魔，气海凝液成基，正式踏入【筑基初期】！',
          };
        },
        outcome: [
          '黑影轻叹欲辩，却见你眼底澄澈得没有半分动摇，反而生出一抹极暖的春意。灰雪原上悄然绽出漫山杏花，幻象轰然碎散！',
          '丹田灵液澄明如湖，你又闭门五载打磨根骨，携着满腔红尘深情踏出青岚，迎向更为辽阔的九州世局。',
        ],
        outcomeContinueLabel: '破关而出 · 启幕第三卷《世局动》',
        next: 'act3_opening',
      },
      {
        id: 'demon_answer_cold',
        label: (s) =>
          s.truthClues.includes('clue_changming_night')
            ? '“灵潮盈亏本是天地常态，只要筹码足够厚、修为足够高，两界航路便由我掌舵。”'
            : '“仙途争渡本凭本事，只要筹码足够厚、修为足够高，九州规矩便由我定。”',
        subtext: '以权衡镇心，事后稳固道基五载。',
        insightTags: ['冷峻道心', '修为精进', '铸就筑基道基'],
        effect: (s): ChoiceEffect => {
          const stab = (s.tribulation?.stability ?? 56) + 15 + Math.min(10, Math.floor(s.might / 10));
          const res = evaluateTribulationResult(stab, {
            flawlessAt: 80,
            steadyAt: 56,
            scarredAt: 40,
            fatalFloor: 18,
          });
          const grade =
            res === 'flawless' ? 'flawless' : res === 'scarred' ? 'scarred' : 'steady';
          return {
            timeMonths: 60,
            might: grade === 'flawless' ? 12 : 10,
            mind: 6,
            righteous: -6,
            setRealm: 'foundation_early',
            setAct: 'act3',
            addTags: ['foundation_dao'],
            tribulationUpdate: {
              advanceStep: 2,
              recordGrade: { gate: 'foundation', grade },
              clearAfterRecord: true,
            },
            logSummary: '以沉稳野心压服心魔幻象，强铸道基，正式踏入【筑基初期】！',
          };
        },
        outcome: [
          '你连一寸退意也无，反倒伸手将那道黑影一把捏碎化入气海！既然仙途浩渺，那便以更沉稳的铁腕去掌局。',
          '霸道灵液瞬间贯通周天，五载稳境之后，你踏出石门，目光直指风云渐起的九州。',
        ],
        outcomeContinueLabel: '破关而出 · 启幕第三卷《世局动》',
        next: 'act3_opening',
      },
      {
        id: 'demon_answer_retreat',
        label: '察觉灵脉震颤过剧，果断散去未稳灵液、带伤退关留得青山',
        subtext: '【留一线生机】耗两载光阴疗伤并略折修为，安稳退回青岚再筹备丹药与洞府潜修。',
        visible: (s) => Boolean(s.tribulation && s.tribulation.stability < 45),
        insightTags: ['带伤退关 · 留一线生机', '耗时两载疗伤', '返回青岚重整'],
        effect: {
          timeMonths: 24,
          might: -4,
          mind: 3,
          tribulationUpdate: {
            recordGrade: { gate: 'foundation', grade: 'retreated' },
            clearAfterRecord: true,
          },
          logSummary: '筑基问心关前察觉气海微颤，果断散势带伤退关，蛰伏两载后再谋破境。',
        },
        outcome: [
          '你没有赌上性命硬撑，而是顺势逆收真元、将尚未彻底凝定的灵液缓缓导回经脉深处。唇角溢出一线鲜红，灰雪幻境也随之悄然退散。',
          '石室静养两载后，经脉暗伤终究愈合。虽折了几分修为与光阴，却也亲身摸透了筑基天堑的深浅——留得青山，再叩此关便是。',
        ],
        outcomeContinueLabel: '敛伤出关 · 返归青岚重整',
        bridgeNote: '筑基未竟而带伤退关，两载疗养后气脉渐复，待筹足丹药或洞府再修便可重叩天堑。',
        next: 'act2_hub',
      },
    ],
  },
};
