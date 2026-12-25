import {
  CompanionId,
  ContentRegistry,
  CultivationMethodId,
  EmberId,
  GameState,
  MetaArchive,
  TribulationGateId,
  TribulationGrade,
} from './types';
import { formatCalendarDate, getAgeYears, toChineseYearNumber } from './time';
import { isCompanionDeceased } from './systems';

export interface CultivationMethodDef {
  id: CultivationMethodId;
  name: string;
  shortTitle: string;
  schoolLabel: string;
  summary: string;
  effectSummary: string;
  stageTitles: [string, string, string, string];
  stageNotes: [string, string, string, string];
  tribulationMoveName: string;
  tribulationMoveDesc: string;
}

export const CULTIVATION_METHODS: Record<CultivationMethodId, CultivationMethodDef> = {
  qingyun_sword: {
    id: 'qingyun_sword',
    name: '青云御剑诀',
    shortTitle: '剑修锋芒',
    schoolLabel: '剑道',
    summary: '以气御锋、以剑磨心，闭关偏重修为锋芒，临敌与渡劫皆能以剑气开路。',
    effectSummary: '闭关额外增修为 · 随重数叠加越阶剑威 · 渡劫可用剑意斩雷',
    stageTitles: ['初锋引气', '霜芒贯脉', '剑丹合鸣', '太虚剑婴'],
    stageNotes: [
      '一重剑息初成，举手投足已含三分清越锋意。',
      '二重剑气贯通经脉，吐纳之间自带破障锐势。',
      '三重剑意融于金丹，越阶对敌亦不落半分下风。',
      '四重元婴抱剑，九霄劫雷之前仍能一剑开天。',
    ],
    tribulationMoveName: '霜剑斩劫',
    tribulationMoveDesc: '催动本命剑气逆迎天威，以锋芒斩散浮躁雷势与心障。',
  },
  qingnang_breath: {
    id: 'qingnang_breath',
    name: '青囊养气经',
    shortTitle: '医道丹修',
    schoolLabel: '丹医',
    summary: '法草木生息之理，控丹火温和绵长，最善炼丹养元与调和经脉燥火。',
    effectSummary: '洞府炼丹易出上品丹纹 · 延寿丹效加厚 · 渡劫善护灵台心神',
    stageTitles: ['草木通幽', '文火炼真', '青囊凝华', '枯荣长春'],
    stageNotes: [
      '一重药息入脉，辨草控火皆比常人细腻沉稳。',
      '二重文火圆润，丹炉成药往往自生上品灵纹。',
      '三重生机充盈气海，服丹延寿增益愈发浑厚。',
      '四重生息周流不息，渡劫之际可自护灵台不乱。',
    ],
    tribulationMoveName: '青囊护元',
    tribulationMoveDesc: '引草木生息之韵温养经脉，化狂暴劫火为绵长生机。',
  },
  baibao_vein: {
    id: 'baibao_vein',
    name: '百宝衍脉策',
    shortTitle: '商道阵修',
    schoolLabel: '商阵',
    summary: '通地脉流转与资粮算理，布阵省材聚灵，行市奇物采买与变现亦占先机。',
    effectSummary: '洞府灵石耗费递减 · 奇物购置享折扣且售货盈利增益 · 渡劫可布阵泄雷',
    stageTitles: ['识脉辨材', '小阵聚灵', '九宫通脉', '万宝归流'],
    stageNotes: [
      '一重识脉有度，洞府布阵与行市采买皆省资粮。',
      '二重聚灵阵理初成，闭关与叩关灵石耗费渐减。',
      '三重九宫衍脉融汇贯通，以灵石调动地气如臂使指。',
      '四重万宝归流，举手布下周天泄雷大阵从容抗劫。',
    ],
    tribulationMoveName: '九宫泄雷阵',
    tribulationMoveDesc: '以随身灵石与阵理勾连山川地脉，分流漫天劫威入地。',
  },
  changming_star: {
    id: 'changming_star',
    name: '长明观星录',
    shortTitle: '星海问道',
    schoolLabel: '观星',
    summary: '仰观长明星潮、澄明道心神识，悟性清绝，所集九州秘闻皆能反哺破境。',
    effectSummary: '闭关额外增心境 · 降低叩关与破境心神门槛 · 秘闻越多渡劫越稳',
    stageTitles: ['仰观星屑', '澄心映潮', '星图照丹', '太虚引航'],
    stageNotes: [
      '一重神识清明，静坐之际常感九霄微弱星潮律动。',
      '二重道心如镜，叩关破障所需心境门槛悄然松动。',
      '三重星图映照气海，九州秘闻皆成破劫借力之基。',
      '四重神识遥接沧溟，化神天劫之中自见星路真意。',
    ],
    tribulationMoveName: '观星借潮',
    tribulationMoveDesc: '合目感应九霄星潮脉动，借三千年星辉澄净心神稳住道基。',
  },
  ancient_hide: {
    id: 'ancient_hide',
    name: '太古藏息诀',
    shortTitle: '稳健隐修',
    schoolLabel: '藏息',
    summary: '效太古灵潮蛰伏藏锋之理，不争一时短长，专修浑厚寿元与不动如山之道心。',
    effectSummary: '参悟升重额外增寿元底蕴 · 极强心魔抗性 · 渡劫稳度天然浑厚',
    stageTitles: ['龟息养神', '厚土藏锋', '古脉延年', '松鹤长青'],
    stageNotes: [
      '一重龟息沉稳，凡胎之躯便多了几分悠长底气。',
      '二重藏锋于内，心魔妄念难撼分毫，寿元益厚。',
      '三重古脉绵延，闭关百载不显老态，渡劫波澜不惊。',
      '四重松鹤长青，任九霄风雷骤起，我自岿然不动。',
    ],
    tribulationMoveName: '藏息龟元',
    tribulationMoveDesc: '敛尽外泄灵光、沉气归根，以厚重根基硬扛天威而不伤本源。',
  },
};

export const CULTIVATION_METHOD_LIST: CultivationMethodDef[] = [
  CULTIVATION_METHODS.qingyun_sword,
  CULTIVATION_METHODS.qingnang_breath,
  CULTIVATION_METHODS.baibao_vein,
  CULTIVATION_METHODS.changming_star,
  CULTIVATION_METHODS.ancient_hide,
];

export const VALID_METHOD_IDS = new Set<CultivationMethodId>(
  CULTIVATION_METHOD_LIST.map((m) => m.id)
);

export interface PastLifeEmberDef {
  id: EmberId;
  name: string;
  shortTag: string;
  unlockHint: string;
  effectSummary: string;
  blindDesc: string;
  openingEcho: string;
  isUnlocked: (meta: MetaArchive) => boolean;
}

export const PAST_LIFE_EMBERS: Record<EmberId, PastLifeEmberDef> = {
  ember_star_sword: {
    id: 'ember_star_sword',
    name: '星剑宿痕',
    shortTag: '剑意承传',
    unlockHint: '曾有一世点亮归航古阵，亲手接通两界星路',
    effectSummary: '开局修为 +4 · 永久自带越阶锋芒底蕴',
    blindDesc: '掌心隐存一缕前世剑鸣余韵，初入仙途便觉出剑格外顺手。',
    openingEcho: '抬手拂过袖角时，指腹隐隐残留着一缕穿越星河般的清越剑鸣，似是前世未尽的余温。',
    isUnlocked: (meta) =>
      meta.unlockedEndings.includes('ending_sever_sky_bonded') ||
      meta.unlockedEndings.includes('ending_sever_sky_solo'),
  },
  ember_merchant_ledger: {
    id: 'ember_merchant_ledger',
    name: '百宝旧账',
    shortTag: '商道眼力',
    unlockHint: '曾有一世以商道立身，走到终局',
    effectSummary: '开局灵石 +50 · 奇物购置与售货盈利略有加成',
    blindDesc: '梦中常现九州商路旧账，初抵青岚便携有一笔余资与辨货眼力。',
    openingEcho: '怀中那袋细碎灵石摸起来分外熟稔，仿佛无数个潮起潮落的市井晨昏早已刻进骨血。',
    isUnlocked: (meta) =>
      meta.unlockedEndings.includes('ending_merchant_lord') ||
      meta.unlockedEndings.includes('ending_gilded_realm'),
  },
  ember_apricot_hearth: {
    id: 'ember_apricot_hearth',
    name: '杏林余温',
    shortTag: '红尘暖灯',
    unlockHint: '曾有一世把心力都留给人间，走到终局',
    effectSummary: '开局自带一株清心草 · 初遇苏知微更有旧识之亲',
    blindDesc: '行囊角落沾着几缕陈年桂花药香，见青州杏林灯火总觉似曾相识。',
    openingEcho: '背囊里那株清心草不知何时沾了淡淡桂花气，令你望向青州方向时心口莫名一暖。',
    isUnlocked: (meta) =>
      meta.unlockedEndings.includes('ending_qingzhou_hearth') ||
      meta.unlockedEndings.includes('ending_mortal_new_era'),
  },
  ember_star_chart: {
    id: 'ember_star_chart',
    name: '星图宿忆',
    shortTag: '秘闻灵觉',
    unlockHint: '万象志累计收集至少六卷秘闻残卷',
    effectSummary: '开局心境 +6 · 渡劫问心稳度自带星图宿忆加护',
    blindDesc: '偶望夜空常生似曾相识之感，神识格外清明通透。',
    openingEcho: '昨夜残梦里满天灰白星屑缓缓落定，醒来虽记不清细处，灵台却比往日澄澈许多。',
    isUnlocked: (meta) => meta.unlockedTruthClues.length >= 6,
  },
  ember_ancient_jade: {
    id: 'ember_ancient_jade',
    name: '古玉先鸣',
    shortTag: '器韵共鸣',
    unlockHint: '曾有一世不走归航之路，另择去处走到终局',
    effectSummary: '开局心境 +3 · 温养古玉灵石耗费减免且更易得苍溟赏识',
    blindDesc: '对前朝古玉与旧剑残意格外敏锐，洞府温养灵器事半功倍。',
    openingEcho: '行过山风凛冽处，你下意识按了按腰畔空处，总觉某段三千年前的古剑笑声正候在前方。',
    isUnlocked: (meta) =>
      meta.unlockedEndings.includes('ending_earth_immortal') ||
      meta.unlockedEndings.includes('ending_false_ascension') ||
      meta.unlockedEndings.includes('ending_demonic_devour'),
  },
  ember_hidden_years: {
    id: 'ember_hidden_years',
    name: '藏息余年',
    shortTag: '寿元底气',
    unlockHint: '曾完整走完任意一世终局',
    effectSummary: '开局寿元上限 +5 载 · 心境 +4',
    blindDesc: '历经一世沧桑后的呼吸格外悠长，天生便比同龄人多几分延年沉静。',
    openingEcho: '十六岁的晨风拂面而过，你吐出一口悠长气息，竟恍然生出阅尽数百年春秋的从容。',
    isUnlocked: (meta) => meta.unlockedEndings.length >= 1,
  },
};

export const PAST_LIFE_EMBER_LIST: PastLifeEmberDef[] = [
  PAST_LIFE_EMBERS.ember_star_sword,
  PAST_LIFE_EMBERS.ember_merchant_ledger,
  PAST_LIFE_EMBERS.ember_apricot_hearth,
  PAST_LIFE_EMBERS.ember_star_chart,
  PAST_LIFE_EMBERS.ember_ancient_jade,
  PAST_LIFE_EMBERS.ember_hidden_years,
];

export const VALID_EMBER_IDS = new Set<EmberId>(
  PAST_LIFE_EMBER_LIST.map((e) => e.id)
);

export function getUnlockedEmbers(meta: MetaArchive): PastLifeEmberDef[] {
  return PAST_LIFE_EMBER_LIST.filter((e) => e.isUnlocked(meta));
}

export function getCultivationMethodDef(
  state: GameState
): CultivationMethodDef | undefined {
  const id = state.cultivation?.methodId ?? state.profile.cultivationMethodId;
  return id ? CULTIVATION_METHODS[id] : undefined;
}

export function getMethodStage(state: GameState): number {
  const id = state.cultivation?.methodId ?? state.profile.cultivationMethodId;
  if (!id) return 0;
  return Math.max(1, Math.min(4, state.cultivation?.stage ?? 1));
}

export function hasCultivationMethod(
  state: GameState,
  methodId: CultivationMethodId
): boolean {
  return (state.cultivation?.methodId ?? state.profile.cultivationMethodId) === methodId;
}

export function hasPastLifeEmber(state: GameState, emberId: EmberId): boolean {
  return state.profile.pastLifeEmberId === emberId;
}

export function getCaveStoneCostWithMethod(
  state: GameState,
  baseCost: number
): number {
  if (baseCost <= 0) return 0;
  if (!hasCultivationMethod(state, 'baibao_vein')) return baseCost;
  const stage = getMethodStage(state);
  const discount = Math.min(0.32, stage * 0.08);
  return Math.max(5, Math.round(baseCost * (1 - discount)));
}

export const TRIBULATION_GATE_NAMES: Record<TribulationGateId, string> = {
  foundation: '筑基破关',
  golden_core: '金丹渡劫',
  nascent_soul: '元婴天劫',
  deity_transform: '化神大劫',
};

export const TRIBULATION_GRADE_LABELS: Record<TribulationGrade, string> = {
  flawless: '上品无瑕',
  steady: '平稳成境',
  scarred: '带伤险渡',
  retreated: '带伤退关',
};

export function getTribulationStabilityPhrase(
  stability: number
): { label: string; tone: 'calm' | 'warm' | 'danger' } {
  if (stability >= 75) return { label: '气海澄明 · 势如破竹', tone: 'calm' };
  if (stability >= 55) return { label: '道基安稳 · 进退有度', tone: 'calm' };
  if (stability >= 38) return { label: '灵脉微颤 · 尚可支撑', tone: 'warm' };
  // 有丹宝、护法或大阵打底的，第二劫压下来至少还在这一档；再往下才是真正的险境
  if (stability >= 28) return { label: '劫势压身 · 犹可周旋', tone: 'warm' };
  return { label: '险象环生 · 摇摇欲坠', tone: 'danger' };
}

export function evaluateTribulationResult(
  stability: number,
  options?: { fatalFloor?: number; flawlessAt?: number; steadyAt?: number; scarredAt?: number }
): 'flawless' | 'steady' | 'scarred' | 'retreated' | 'fatal' {
  const flawlessAt = options?.flawlessAt ?? 80;
  const steadyAt = options?.steadyAt ?? 58;
  const scarredAt = options?.scarredAt ?? 42;
  const fatalFloor = options?.fatalFloor ?? 20;

  if (stability >= flawlessAt) return 'flawless';
  if (stability >= steadyAt) return 'steady';
  if (stability >= scarredAt) return 'scarred';
  if (stability >= fatalFloor) return 'retreated';
  return 'fatal';
}

export function getMethodTribulationBonus(state: GameState): number {
  const stage = getMethodStage(state);
  if (stage <= 0) return 0;
  let bonus = stage * 4;
  if (hasCultivationMethod(state, 'changming_star')) {
    bonus += Math.min(12, state.truthClues.length * 2);
  }
  if (hasCultivationMethod(state, 'ancient_hide')) {
    bonus += 6;
  }
  if (hasPastLifeEmber(state, 'ember_star_chart')) {
    bonus += 6;
  }
  return bonus;
}

export function getMaxNurturedRelicLevel(state: GameState): {
  relicId?: string;
  level: number;
} {
  let bestId: string | undefined;
  let bestLevel = 0;
  const nurtures = state.cave?.relicNurtures ?? {};
  for (const rid of state.relics) {
    const lv = nurtures[rid] ?? 0;
    if (lv > bestLevel) {
      bestLevel = lv;
      bestId = rid;
    }
  }
  return { relicId: bestId, level: bestLevel };
}

export interface ChronicleTimelineItem {
  id: string;
  year: number;
  season: string;
  ageYears: number;
  tag: string;
  title: string;
  summary: string;
  highlight?: boolean;
}

/** 编年轴必录大事：故人生死、结契与重塑真身 */
const CHRONICLE_BOND_PATTERN =
  /辞世|已逝|最后一程|道侣之契|生死挚交。|重塑真身|硬凝真身|救活|救回|悟通【青囊证道】/;

/** 编年轴必录大事：踏入新的大境界（小阶叩关与渡劫中途不计） */
const CHRONICLE_REALM_PATTERN = /【(?:筑基初期|金丹初期|元婴初期|化神问道)】|合道成功/;

/** 编年轴必录大事：各卷大局的落定场景 */
export const CHRONICLE_MAJOR_ARC_TITLES: readonly string[] = [
  '飞升碑背',
  '坊市翻盘夜',
  '杏林疫火',
  '白发与长生',
  '长明元年远航',
  '秘阁破枷',
  '仁商与旧债',
  '青囊传灯',
  '千年养魂木',
  '第五代之约',
  '古潭塑骨',
  '以商立序',
  '青州古碑',
  '九州群雄会',
  '风雪长谈',
];

/** 编年轴的期望条数：大事不足此数时，才以寻常行迹补足 */
const CHRONICLE_TARGET_LENGTH = 14;

export function buildChronicleTimeline(
  state: GameState,
  registry: ContentRegistry
): ChronicleTimelineItem[] {
  const entries: Array<{ item: ChronicleTimelineItem; isMajor: boolean }> = [];
  const seenKey = new Set<string>();

  // 从历史记录筛选核心里程碑（破境、大势、故人、丹成、启程），保证终局编年清晰不冗长
  const milestonePattern =
    /初临|踏入|炼气|筑基|金丹|元婴|化神|破境|叩关|渡劫|结契|辞世|重塑|青囊证道|天门|秘闻|星海|终局|公契|杏林|退关/;

  for (let idx = 0; idx < state.historyLog.length; idx++) {
    const entry = state.historyLog[idx];
    const text = `${entry.title} ${entry.summary}`;
    const isFirst = idx === 0;
    const isLast = idx === state.historyLog.length - 1;
    const isBond = CHRONICLE_BOND_PATTERN.test(entry.summary);
    const isMajorRealm = CHRONICLE_REALM_PATTERN.test(entry.summary);
    const isMajorArc = CHRONICLE_MAJOR_ARC_TITLES.includes(entry.title);
    const isMajor = isFirst || isLast || isBond || isMajorRealm || isMajorArc;
    if (!isMajor && !milestonePattern.test(text)) continue;

    const key = `${entry.year}|${entry.title}|${entry.summary.slice(0, 18)}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);

    let tag = '行迹';
    let highlight = false;
    if (isFirst) {
      tag = '启程';
      highlight = true;
    } else if (isBond) {
      tag = '故人';
      highlight = true;
    } else if (isMajorArc) {
      tag = '大局';
      highlight = true;
    } else if (/筑基|金丹|元婴|化神|渡劫|叩关/.test(text)) {
      tag = '破境';
      highlight = true;
    } else if (/青囊证道|重塑/.test(text)) {
      tag = '故人';
      highlight = true;
    } else if (/星海|天门|秘闻|公契/.test(text)) {
      tag = '大局';
    }

    entries.push({
      item: {
        id: `hist_${idx}`,
        year: entry.year,
        season: entry.season,
        ageYears: entry.ageYears,
        tag,
        title: entry.title,
        summary: entry.summary,
        highlight,
      },
      isMajor,
    });
  }

  // 大事全数收录，寻常行迹只用来补足余下条数，免得后期大事被早年琐事挤掉
  let minorRoom = CHRONICLE_TARGET_LENGTH - entries.filter((e) => e.isMajor).length;
  const trimmed = entries
    .filter((e) => e.isMajor || minorRoom-- > 0)
    .map((e) => e.item);

  // 追加终局落笔节点
  const endingDef = state.endingId ? registry.endings[state.endingId] : undefined;
  if (endingDef) {
    const endingTitle = `终局 · ${endingDef.title}`;
    const alreadyHasEnding = trimmed.some(
      (t) =>
        t.id === 'ending_final' ||
        (t.year === state.year && t.title === endingTitle)
    );
    if (!alreadyHasEnding) {
      trimmed.push({
        id: 'ending_final',
        year: state.year,
        season: ['春', '夏', '秋', '冬'][state.seasonIndex] ?? '春',
        ageYears: getAgeYears(state.ageMonths),
        tag: '终卷',
        title: endingTitle,
        summary: endingDef.subtitle,
        highlight: true,
      });
    }
  }

  return trimmed;
}

export function formatChroniclePlainText(
  state: GameState,
  registry: ContentRegistry
): string {
  const endingDef = state.endingId ? registry.endings[state.endingId] : undefined;
  const realmName = registry.realms[state.realm]?.name ?? state.realm;
  const methodDef = getCultivationMethodDef(state);
  const methodStage = getMethodStage(state);
  const emberDef = state.profile.pastLifeEmberId
    ? PAST_LIFE_EMBERS[state.profile.pastLifeEmberId]
    : undefined;
  const timeline = buildChronicleTimeline(state, registry);
  const ageLabel = endingDef?.tier === '陨落' ? '享寿' : '时年';

  const lines: string[] = [
    `《长生烬》此生长生志 · ${state.profile.name}`,
    `终局：${endingDef ? `【${endingDef.title}】${endingDef.subtitle}` : '未竟之途'}`,
    `定格：${formatCalendarDate(state.year, state.seasonIndex)} · ${ageLabel} ${toChineseYearNumber(getAgeYears(state.ageMonths))} 岁 · ${realmName}`,
  ];

  if (methodDef) {
    const stageCn = ['一', '二', '三', '四'][methodStage - 1] ?? '一';
    lines.push(`本命功法：《${methodDef.name}》（第${stageCn}重 · ${methodDef.stageTitles[methodStage - 1]}）`);
  }
  if (emberDef) {
    lines.push(`前世余烬：【${emberDef.name}】`);
  }

  const gradeEntries = Object.entries(state.breakthroughGrades ?? {}) as Array<
    [TribulationGateId, TribulationGrade]
  >;
  if (gradeEntries.length > 0) {
    const gradeText = gradeEntries
      .map(([g, gr]) => `${TRIBULATION_GATE_NAMES[g]}·${TRIBULATION_GRADE_LABELS[gr]}`)
      .join(' / ');
    lines.push(`破境品阶：${gradeText}`);
  }

  const companionIds: CompanionId[] = [
    'shen_qingshuang',
    'xie_wujiu',
    'su_zhiwei',
    'cang_ming',
  ];
  const metNames = companionIds
    .filter((cid) => state.companions[cid]?.met)
    .map((cid) => {
      const def = registry.companions[cid];
      const comp = state.companions[cid];
      const rel =
        comp.bondType === 'dao_partner' || state.daoPartnerId === cid
          ? '结契道侣'
          : comp.bondType === 'sworn'
          ? '生死挚交'
          : isCompanionDeceased(state, cid)
          ? '已故故人'
          : cid === 'su_zhiwei' && state.flags.su_zhiwei_immortal_dao
          ? '青囊证道同行'
          : comp.stance === 'bonded'
          ? '心意相许'
          : comp.stance === 'confidant'
          ? '推心知己'
          : comp.stance === 'rival' || comp.stance === 'estranged'
          ? '道途分歧'
          : comp.affection >= 12
          ? '渐生默契'
          : '一面之缘';
      return `${def.name}（${rel}）`;
    });
  if (metNames.length > 0) {
    lines.push(`红尘故人：${metNames.join('、')}`);
  }

  lines.push('');
  lines.push('—— 百载编年 ——');
  for (const item of timeline) {
    lines.push(
      `长明${toChineseYearNumber(item.year)}年·${item.season}（${toChineseYearNumber(item.ageYears)}岁）[${item.tag}] ${item.title}：${item.summary}`
    );
  }

  return lines.join('\n');
}
