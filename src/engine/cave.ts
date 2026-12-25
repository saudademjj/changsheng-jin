import {
  ContentRegistry,
  CultivationMethodId,
  GameState,
  RealmId,
} from './types';
import {
  computeTimeAdvance,
  formatCalendarDate,
  formatProseSpan,
  formatTimeSpan,
  getAgeYears,
  getSeason,
  toChineseYearNumber,
} from './time';
import {
  describeSuPassing,
  getMajorRealmGroup,
  getNextMinorRealm,
  getSuDeathYear,
  isSuZhiweiDeceased,
  MajorRealmGroup,
  needsSuPassingNews,
  recordSuPassing,
  SU_PASSING_NOTICE,
} from './systems';
import { recalculateMarketPulse } from './economy';
import {
  CULTIVATION_METHODS,
  getCaveStoneCostWithMethod,
  getCultivationMethodDef,
  getMethodStage,
  hasCultivationMethod,
  hasPastLifeEmber,
} from './cultivation';

export interface CaveRetreatOption {
  id: 'short' | 'medium' | 'long';
  label: string;
  timeMonths: number;
  mightGain: number;
  mindGain: number;
  maxPerAct: number;
  usedInAct: number;
  spiritStonesCost: number;
  locked: boolean;
  lockReason?: string;
}

export interface MinorBreakthroughPlan {
  currentRealm: RealmId;
  nextRealm: RealmId;
  nextRealmName: string;
  nextLifespanYears: number;
  timeMonths: number;
  minMight: number;
  minMind: number;
  spiritStonesCost: number;
  mightBonus: number;
  mindBonus: number;
  ready: boolean;
  lockReason?: string;
}

export interface AlchemyIngredientReq {
  goodId: string;
  qty: number;
}

export interface AlchemyRecipeDef {
  id: string;
  name: string;
  minRealmOrder: number;
  timeMonths: number;
  spiritStonesCost: number;
  ingredients: AlchemyIngredientReq[];
  mightGain: number;
  mindGain: number;
  lifespanGain?: number;
  maxLifespanUses?: number;
  grantRelicId?: string;
  setFlag?: string;
  oncePerRun?: boolean;
  effectSummary: string;
  flavorDesc: string;
}

export interface AlchemyRecipeStatus {
  recipe: AlchemyRecipeDef;
  visible: boolean;
  canCraft: boolean;
  lockReason?: string;
}

export interface NurturableRelicDef {
  relicId: string;
  maxLevel: number;
  levelTitles: [string, string, string];
  levelNotes: [string, string, string];
}

export interface RelicNurtureStatus {
  relicId: string;
  relicName: string;
  level: number;
  maxLevel: number;
  currentTitle: string;
  nextTitle?: string;
  timeMonths: number;
  spiritStonesCost: number;
  mightGain: number;
  mindGain: number;
  canNurture: boolean;
  lockReason?: string;
  unlockedNote?: string;
}

export interface CaveActionResult {
  ok: boolean;
  state: GameState;
  title: string;
  paragraphs: string[];
  notice: string;
}

export const NURTURABLE_RELICS: Record<string, NurturableRelicDef> = {
  charred_jade_relic: {
    relicId: 'charred_jade_relic',
    maxLevel: 3,
    levelTitles: ['玉纹初醒', '剑意温润', '星辉共鸣'],
    levelNotes: [
      '焦黑玉面褪去一层雷灰，玉纹间溢出几缕清越古剑意，与丹田灵息隐隐呼应。',
      '青玉内里浮现细密星纹，每逢吐纳便有一缕三千年前的古剑真意护持经脉。',
      '古玉通体生辉，隐约能感应九霄古天门深处遥遥传来的星潮脉动。',
    ],
  },
  broken_gathering_array: {
    relicId: 'broken_gathering_array',
    maxLevel: 3,
    levelTitles: ['裂纹微合', '灵涡成环', '洞府生潮'],
    levelNotes: [
      '阵盘缺角以真元补续灵路，静室灵气较往常清润三分。',
      '盘面古纹自行流转，吐纳时方圆数里灵雾皆向石室汇聚。',
      '小小阵盘竟引动地脉微潮，闭关破境之际护脉稳如磐石。',
    ],
  },
  qingzhou_silver_needle: {
    relicId: 'qingzhou_silver_needle',
    maxLevel: 3,
    levelTitles: ['桂香沁匣', '安神定脉', '杏林长明'],
    levelNotes: [
      '紫檀针匣温润生香，修行躁气一闻便散。',
      '银针沾染你多年温和真元，对调息养脉、压制心魔大有裨益。',
      '匣中桂香经年不散，仿佛始终守着青州城外那盏温暖灯火。',
    ],
  },
  qingyun_sword_tally: {
    relicId: 'qingyun_sword_tally',
    maxLevel: 3,
    levelTitles: ['剑铭清鸣', '青云气韵', '正道剑心'],
    levelNotes: [
      '青铜剑牌拭去尘霜，内藏的青云基础剑理豁然贯通。',
      '剑令与丹田剑意呼应，出剑之际平添几分堂堂正气。',
      '令面铭文如新，举手投足自带名门剑修的沉稳风度。',
    ],
  },
  baibao_token: {
    relicId: 'baibao_token',
    maxLevel: 3,
    levelTitles: ['玄铁生光', '算珠明心', '商海通神'],
    levelNotes: [
      '玄铁令背面的暗纹被真元温热，思虑世局愈发从容。',
      '铁令沉静压手，临事拆局时心镜如水、不乱分寸。',
      '令纹与九州商路隐隐相契，纵身处风浪亦能稳坐钓鱼台。',
    ],
  },
  severing_sword_embryo: {
    relicId: 'severing_sword_embryo',
    maxLevel: 3,
    levelTitles: ['锋骨初鸣', '星霜淬刃', '太古剑魄'],
    levelNotes: [
      '沉埋三千年的古剑胚在石台上发出第一声清亮剑吟。',
      '经你数十年真元温养，刃脊隐现星河纹路，威势远胜寻常灵宝。',
      '古剑胚彻底通灵，一剑递出便有开山裂海、直指沧溟之气象。',
    ],
  },
  mortal_hearth_talisman: {
    relicId: 'mortal_hearth_talisman',
    maxLevel: 3,
    levelTitles: ['玉印含光', '沉石敛息', '返璞归真'],
    levelNotes: [
      '古印玉心愈发温润，周身灵气收放自如。',
      '印中沉石之理融入呼吸，纵立高阶大能面前亦能敛息无痕。',
      '玉印返璞归真，既可护道避险，亦与天地自然灵潮悄然同频。',
    ],
  },
  spirit_vein_deed: {
    relicId: 'spirit_vein_deed',
    maxLevel: 3,
    levelTitles: ['金丝流辉', '脉络合契', '山河同源'],
    levelNotes: [
      '地契上的九州矿脉金丝微微发亮，引来缕缕厚重地气。',
      '以神识温养多年，你对九州地脉起落已了然于胸。',
      '灵脉契与山河共鸣，布阵御敌或重唤灵潮皆事半功倍。',
    ],
  },
  broken_sky_seal: {
    relicId: 'broken_sky_seal',
    maxLevel: 3,
    levelTitles: ['残印苏醒', '星标显影', '双枢共鸣'],
    levelNotes: [
      '沉重残印浮起微弱银辉，隐约映出九霄星图一角。',
      '印底古老星标渐次清晰，与天柱峰方向生出细微牵引。',
      '天门星枢残印灵韵圆满，重启三千年归航星阵的底气又厚数分。',
    ],
  },
};

export const CAVE_ALCHEMY_RECIPES: AlchemyRecipeDef[] = [
  {
    id: 'elixir_yangqi',
    name: '养气清心丹',
    minRealmOrder: 1,
    timeMonths: 3,
    spiritStonesCost: 30,
    ingredients: [{ goodId: 'qingxin_herb', qty: 1 }],
    mightGain: 6,
    mindGain: 6,
    effectSummary: '修为 +6 · 心境 +6（上品丹纹再增三成）',
    flavorDesc: '文火熬炼清心草汁，最适合炼气与筑基修士平心稳气、打磨日常修为。',
  },
  {
    id: 'elixir_guyuan',
    name: '固元培基丹',
    minRealmOrder: 5,
    timeMonths: 12,
    spiritStonesCost: 80,
    ingredients: [
      { goodId: 'spirit_marrow_oil', qty: 1 },
      { goodId: 'qingxin_herb', qty: 1 },
    ],
    mightGain: 14,
    mindGain: 9,
    lifespanGain: 5,
    maxLifespanUses: 3,
    effectSummary: '修为 +14 · 心境 +9 · 寿元增延 5 载（至多延寿三回）',
    flavorDesc: '以地脉灵膏调和清心草入炉，可滋养道基、温和延寿。',
  },
  {
    id: 'elixir_qingnang_star',
    name: '星海青囊丹',
    minRealmOrder: 1,
    timeMonths: 12,
    spiritStonesCost: 180,
    ingredients: [
      { goodId: 'spirit_marrow_oil', qty: 1 },
      { goodId: 'qingxin_herb', qty: 2 },
    ],
    mightGain: 4,
    mindGain: 10,
    grantRelicId: 'star_qingnang_pill',
    setFlag: 'brewed_star_qingnang_pill',
    oncePerRun: true,
    effectSummary: '炼成奇物【星海青囊丹】· 心境 +10（须先赠九转延寿露，方可在卷三助苏知微启医道长生）',
    flavorDesc:
      '按杏林脉理配伍地脉灵膏与清心草，以文火慢炼一载而成的温润秘药；凡人服之不伤经脉，须先以【九转延寿露】护住苏知微生机，再配合《青囊医典》助其悟通医道养气之理。',
  },
  {
    id: 'elixir_ningdan',
    name: '九窍凝丹散',
    minRealmOrder: 5,
    timeMonths: 24,
    spiritStonesCost: 160,
    ingredients: [
      { goodId: 'golden_vein_sand', qty: 1 },
      { goodId: 'spirit_marrow_oil', qty: 1 },
    ],
    mightGain: 22,
    mindGain: 11,
    setFlag: 'cave_ningdan_ready',
    effectSummary: '修为 +22 · 心境 +11 · 稳固结丹灵液底蕴',
    flavorDesc: '熔金脉灵砂入地脉灵膏，丹香厚重，乃筑基圆满冲击金丹前极佳的辅药。',
  },
  {
    id: 'elixir_hushen',
    name: '太虚护神丹',
    minRealmOrder: 9,
    timeMonths: 48,
    spiritStonesCost: 300,
    ingredients: [
      { goodId: 'soul_amber', qty: 1 },
      { goodId: 'golden_vein_sand', qty: 1 },
    ],
    mightGain: 34,
    mindGain: 20,
    lifespanGain: 12,
    maxLifespanUses: 2,
    effectSummary: '修为 +34 · 心境 +20 · 寿元增延 12 载（至多延寿两回）',
    flavorDesc: '借凝神琥珀裹星息成丹，专供金丹、元婴大修温养神魂、积蓄百年道果。',
  },
];

export function isCaveClosed(state: GameState): boolean {
  return (
    state.realm === 'mortal' ||
    state.act === 'act6' ||
    Boolean(state.endingId) ||
    Boolean(state.pendingTransition) ||
    Boolean(state.tribulation)
  );
}

export function getCaveClosedReason(state: GameState): string {
  if (state.endingId) return '此世因果已定，洞府静室已封。';
  if (state.act === 'act6') return '古天门洞开在即，此刻唯余赴巅落子，无暇归洞闭关。';
  if (state.tribulation) return '渡劫破境正在紧要关头，暂难分心另入洞府静室。';
  if (state.pendingTransition) return '眼下尚有剧情余韵待展，请先翻页后再入洞府。';
  return '尚未引气入体，待踏入炼气境、在青岚立稳脚跟后，便可开辟洞府静室闭关、炼丹与温养奇物。';
}

function cloneStateForCave(state: GameState): GameState {
  return {
    ...state,
    alignment: { ...state.alignment },
    tags: [...state.tags],
    flags: { ...state.flags },
    truthClues: [...state.truthClues],
    relics: [...state.relics],
    actionUses: { ...(state.actionUses ?? {}) },
    actionLastTurn: { ...(state.actionLastTurn ?? {}) },
    activeThreads: [...state.activeThreads],
    completedThreads: [...state.completedThreads],
    companions: {
      shen_qingshuang: {
        ...state.companions.shen_qingshuang,
        chronicle: [...state.companions.shen_qingshuang.chronicle],
        letters: [...(state.companions.shen_qingshuang.letters ?? [])],
      },
      xie_wujiu: {
        ...state.companions.xie_wujiu,
        chronicle: [...state.companions.xie_wujiu.chronicle],
        letters: [...(state.companions.xie_wujiu.letters ?? [])],
      },
      su_zhiwei: {
        ...state.companions.su_zhiwei,
        chronicle: [...state.companions.su_zhiwei.chronicle],
        letters: [...(state.companions.su_zhiwei.letters ?? [])],
      },
      cang_ming: {
        ...state.companions.cang_ming,
        chronicle: [...state.companions.cang_ming.chronicle],
        letters: [...(state.companions.cang_ming.letters ?? [])],
      },
    },
    market: {
      ...state.market,
      holdings: { ...state.market.holdings },
    },
    cave: {
      retreatCount: state.cave?.retreatCount ?? 0,
      totalRetreatMonths: state.cave?.totalRetreatMonths ?? 0,
      alchemyCount: state.cave?.alchemyCount ?? 0,
      relicNurtures: { ...(state.cave?.relicNurtures ?? {}) },
    },
    cultivation: state.cultivation
      ? { ...state.cultivation }
      : state.profile.cultivationMethodId
      ? { methodId: state.profile.cultivationMethodId, stage: 1 }
      : { stage: 1, legacyPendingPick: true },
    tribulation: state.tribulation
      ? { ...state.tribulation, notes: [...state.tribulation.notes] }
      : undefined,
    breakthroughGrades: state.breakthroughGrades
      ? { ...state.breakthroughGrades }
      : undefined,
    historyLog: [...state.historyLog],
    recentNotices: [],
  };
}

function wouldExceedLifespan(state: GameState, months: number): boolean {
  return getAgeYears(state.ageMonths + months) >= state.lifespanYears;
}

function applyCaveTime(state: GameState, months: number): void {
  if (months <= 0) return;
  const res = computeTimeAdvance(state, months);
  state.year = res.year;
  state.seasonIndex = res.seasonIndex;
  state.ageMonths = res.ageMonths;
  state.totalActions = (state.totalActions ?? 0) + 1;
  state.cave.totalRetreatMonths += months;

  // 若凡医线苏知微在漫长闭关间寿终，自动同步状态（已启青囊证道者不受凡寿所限）
  if (
    !state.flags.su_zhiwei_immortal_dao &&
    state.companions.su_zhiwei.met &&
    !state.companions.su_zhiwei.deceased &&
    isSuZhiweiDeceased(state)
  ) {
    state.flags.su_zhiwei_passed = true;
    if (!state.flags.su_passing_told) state.flags.su_passing_untold = true;
    state.companions.su_zhiwei.deceased = true;
    state.companions.su_zhiwei.deceasedYear = Math.min(state.year, getSuDeathYear(state));
  }

  state.market = recalculateMarketPulse(state);
}

/** 洞府行动收尾：落下提示；故人若在这段光阴里寿终，出关时一并交代 */
function finishCaveAction(
  state: GameState,
  title: string,
  paragraphs: string[],
  notice: string
): CaveActionResult {
  if (!needsSuPassingNews(state)) {
    return { ok: true, state: { ...state, recentNotices: [notice] }, title, paragraphs, notice };
  }
  return {
    ok: true,
    state: { ...recordSuPassing(state), recentNotices: [notice, SU_PASSING_NOTICE] },
    title,
    paragraphs: [...paragraphs, describeSuPassing(state)],
    notice,
  };
}

const RETREAT_CONFIG: Record<
  Exclude<MajorRealmGroup, 'mortal'>,
  Array<{
    id: 'short' | 'medium' | 'long';
    label: string;
    timeMonths: number;
    mightGain: number;
    mindGain: number;
    maxPerAct: number;
    spiritStonesCost: number;
  }>
> = {
  qi: [
    { id: 'short', label: '静室小周天吐纳', timeMonths: 6, mightGain: 5, mindGain: 4, maxPerAct: 3, spiritStonesCost: 0 },
    { id: 'medium', label: '闭关两载稳固气海', timeMonths: 24, mightGain: 10, mindGain: 7, maxPerAct: 2, spiritStonesCost: 20 },
    { id: 'long', label: '深闭五载涵养灵根', timeMonths: 60, mightGain: 16, mindGain: 10, maxPerAct: 2, spiritStonesCost: 45 },
  ],
  foundation: [
    { id: 'short', label: '灵室吐纳两载', timeMonths: 24, mightGain: 9, mindGain: 6, maxPerAct: 3, spiritStonesCost: 20 },
    { id: 'medium', label: '闭关六载淬炼灵液', timeMonths: 72, mightGain: 16, mindGain: 11, maxPerAct: 2, spiritStonesCost: 60 },
    { id: 'long', label: '长闭十五载悟道筑基', timeMonths: 180, mightGain: 24, mindGain: 16, maxPerAct: 2, spiritStonesCost: 110 },
  ],
  golden_core: [
    { id: 'short', label: '静室蕴丹八载', timeMonths: 96, mightGain: 14, mindGain: 10, maxPerAct: 3, spiritStonesCost: 60 },
    { id: 'medium', label: '闭关十八载温养丹火', timeMonths: 216, mightGain: 24, mindGain: 16, maxPerAct: 2, spiritStonesCost: 140 },
    { id: 'long', label: '长闭三十五载参悟星潮', timeMonths: 420, mightGain: 36, mindGain: 24, maxPerAct: 2, spiritStonesCost: 240 },
  ],
  nascent_soul: [
    { id: 'short', label: '元婴静养十五载', timeMonths: 180, mightGain: 20, mindGain: 15, maxPerAct: 3, spiritStonesCost: 120 },
    { id: 'medium', label: '闭关三十载合观山河', timeMonths: 360, mightGain: 34, mindGain: 24, maxPerAct: 2, spiritStonesCost: 260 },
    { id: 'long', label: '长闭五十五载参证太虚', timeMonths: 660, mightGain: 50, mindGain: 34, maxPerAct: 2, spiritStonesCost: 420 },
  ],
  deity_transform: [
    { id: 'short', label: '问道静坐十载', timeMonths: 120, mightGain: 18, mindGain: 18, maxPerAct: 2, spiritStonesCost: 100 },
  ],
};

export function getCaveRetreatOptions(state: GameState): CaveRetreatOption[] {
  const group = getMajorRealmGroup(state.realm);
  if (group === 'mortal') return [];
  const defs = RETREAT_CONFIG[group];
  const hasArray = state.relics.includes('broken_gathering_array');
  const methodStage = getMethodStage(state);
  const swordBonus = hasCultivationMethod(state, 'qingyun_sword') ? methodStage * 2 : 0;
  const starMindBonus = hasCultivationMethod(state, 'changming_star') ? methodStage * 2 : 0;

  return defs.map((def) => {
    const useKey = `${state.act}:cave_retreat_${def.id}`;
    const usedInAct = state.actionUses[useKey] ?? 0;
    const mightGain = def.mightGain + (hasArray ? 2 : 0) + swordBonus;
    const mindGain = def.mindGain + starMindBonus;
    const spiritStonesCost = getCaveStoneCostWithMethod(state, def.spiritStonesCost);
    let locked = false;
    let lockReason: string | undefined;

    if (isCaveClosed(state)) {
      locked = true;
      lockReason = getCaveClosedReason(state);
    } else if (usedInAct >= def.maxPerAct) {
      locked = true;
      lockReason = `本卷此类闭关火候已足（${usedInAct}/${def.maxPerAct}），宜入世游历印证道心`;
    } else if (state.spiritStones < spiritStonesCost) {
      locked = true;
      lockReason = `需灵石 ${spiritStonesCost} 布置聚灵炭火`;
    } else if (wouldExceedLifespan(state, def.timeMonths)) {
      locked = true;
      lockReason = '余寿不足，强行长闭恐坐化静室，请先破境或短修';
    }

    return {
      ...def,
      mightGain,
      mindGain,
      spiritStonesCost,
      usedInAct,
      locked,
      lockReason,
    };
  });
}

export function performCaveRetreat(
  state: GameState,
  optionId: 'short' | 'medium' | 'long'
): CaveActionResult {
  const opt = getCaveRetreatOptions(state).find((o) => o.id === optionId);
  if (!opt || opt.locked) {
    return {
      ok: false,
      state,
      title: '静室难启',
      paragraphs: [opt?.lockReason ?? '当前无法在洞府闭关。'],
      notice: opt?.lockReason ?? '当前无法闭关',
    };
  }

  const next = cloneStateForCave(state);
  const useKey = `${next.act}:cave_retreat_${opt.id}`;
  next.actionUses[useKey] = (next.actionUses[useKey] ?? 0) + 1;
  next.spiritStones = Math.max(0, next.spiritStones - opt.spiritStonesCost);
  next.might += opt.mightGain;
  next.mind += opt.mindGain;
  next.cave.retreatCount += 1;
  applyCaveTime(next, opt.timeMonths);

  const proseSpan = formatProseSpan(opt.timeMonths);
  const dateText = formatCalendarDate(next.year, next.seasonIndex);
  const hasArray = next.relics.includes('broken_gathering_array');

  const paragraphs = [
    `你在洞府静室掩上石门，燃起一炉安神清香，静心吐纳${proseSpan}。${
      hasArray ? '案前【残缺聚灵阵盘】缓缓流转微光，将山间清气尽数引归丹田。' : '山中日月不觉寒暑，唯有经脉里的灵气流转愈发沉凝圆融。'
    }`,
    `出关推门之际已是${dateText}，你今年${toChineseYearNumber(getAgeYears(next.ageMonths))}岁。胸中浮躁涤净，修为与心境皆扎实进益一截。`,
  ];

  next.historyLog.push({
    year: next.year,
    season: getSeason(next.seasonIndex),
    ageYears: getAgeYears(next.ageMonths),
    title: '洞府静修',
    summary: `于洞府闭关${proseSpan}，修为渐厚，心境澄明。`,
  });

  const notice = `洞府静修${formatTimeSpan(opt.timeMonths)}：修为 +${opt.mightGain} · 心境 +${opt.mindGain}`;
  return finishCaveAction(next, `${opt.label} · 出关`, paragraphs, notice);
}

const MINOR_BREAKTHROUGH_TABLE: Partial<
  Record<
    RealmId,
    {
      timeMonths: number;
      minMight: number;
      minMind: number;
      spiritStonesCost: number;
      mightBonus: number;
      mindBonus: number;
    }
  >
> = {
  qi_early: { timeMonths: 12, minMight: 24, minMind: 18, spiritStonesCost: 25, mightBonus: 6, mindBonus: 4 },
  qi_mid: { timeMonths: 18, minMight: 34, minMind: 24, spiritStonesCost: 45, mightBonus: 8, mindBonus: 5 },
  qi_late: { timeMonths: 24, minMight: 44, minMind: 30, spiritStonesCost: 70, mightBonus: 10, mindBonus: 6 },
  foundation_early: { timeMonths: 48, minMight: 62, minMind: 42, spiritStonesCost: 110, mightBonus: 12, mindBonus: 8 },
  foundation_mid: { timeMonths: 72, minMight: 78, minMind: 54, spiritStonesCost: 150, mightBonus: 14, mindBonus: 10 },
  foundation_late: { timeMonths: 96, minMight: 94, minMind: 66, spiritStonesCost: 200, mightBonus: 16, mindBonus: 12 },
  golden_core_early: { timeMonths: 144, minMight: 120, minMind: 86, spiritStonesCost: 240, mightBonus: 18, mindBonus: 14 },
  golden_core_mid: { timeMonths: 192, minMight: 145, minMind: 105, spiritStonesCost: 300, mightBonus: 22, mindBonus: 16 },
  golden_core_late: { timeMonths: 240, minMight: 170, minMind: 125, spiritStonesCost: 380, mightBonus: 26, mindBonus: 18 },
  nascent_soul_early: { timeMonths: 240, minMight: 205, minMind: 145, spiritStonesCost: 400, mightBonus: 28, mindBonus: 20 },
  nascent_soul_mid: { timeMonths: 300, minMight: 240, minMind: 170, spiritStonesCost: 500, mightBonus: 32, mindBonus: 24 },
  nascent_soul_late: { timeMonths: 360, minMight: 275, minMind: 195, spiritStonesCost: 620, mightBonus: 38, mindBonus: 28 },
};

export function getMinorBreakthroughPlan(
  state: GameState,
  registry: ContentRegistry
): MinorBreakthroughPlan | null {
  const nextRealm = getNextMinorRealm(state.realm);
  const cfg = MINOR_BREAKTHROUGH_TABLE[state.realm];
  if (!nextRealm || !cfg) return null;

  const nextDef = registry.realms[nextRealm];
  if (!nextDef) return null;

  const starMindDiscount = hasCultivationMethod(state, 'changming_star')
    ? getMethodStage(state) * 3
    : 0;
  const minMind = Math.max(10, cfg.minMind - starMindDiscount);
  const spiritStonesCost = getCaveStoneCostWithMethod(state, cfg.spiritStonesCost);

  let ready = true;
  let lockReason: string | undefined;

  if (isCaveClosed(state)) {
    ready = false;
    lockReason = getCaveClosedReason(state);
  } else if (state.might < cfg.minMight) {
    ready = false;
    lockReason = `修为火候尚差少许（需 ${cfg.minMight}，当前 ${state.might}）`;
  } else if (state.mind < minMind) {
    ready = false;
    lockReason = `心境定力未臻圆满（需 ${minMind}，当前 ${state.mind}）`;
  } else if (state.spiritStones < spiritStonesCost) {
    ready = false;
    lockReason = `需备灵石 ${spiritStonesCost} 聚灵破关`;
  } else if (wouldExceedLifespan(state, cfg.timeMonths)) {
    ready = false;
    lockReason = '余寿不足以支撑此次破境闭关';
  }

  return {
    currentRealm: state.realm,
    nextRealm,
    nextRealmName: nextDef.name,
    nextLifespanYears: nextDef.lifespanYears + state.lifespanBonus,
    timeMonths: cfg.timeMonths,
    minMight: cfg.minMight,
    minMind,
    spiritStonesCost,
    mightBonus: cfg.mightBonus,
    mindBonus: cfg.mindBonus,
    ready,
    lockReason,
  };
}

export function performCaveMinorBreakthrough(
  state: GameState,
  registry: ContentRegistry
): CaveActionResult {
  const plan = getMinorBreakthroughPlan(state, registry);
  if (!plan || !plan.ready) {
    return {
      ok: false,
      state,
      title: '火候未足',
      paragraphs: [plan?.lockReason ?? '当前境界已臻本大境圆满，请往主线关口冲击下一大境。'],
      notice: plan?.lockReason ?? '暂无小阶关口可破',
    };
  }

  const next = cloneStateForCave(state);
  next.spiritStones = Math.max(0, next.spiritStones - plan.spiritStonesCost);
  next.realm = plan.nextRealm;
  const realmDef = registry.realms[plan.nextRealm];
  next.lifespanYears = realmDef.lifespanYears + next.lifespanBonus;
  next.might += plan.mightBonus;
  next.mind += plan.mindBonus;
  next.cave.retreatCount += 1;
  applyCaveTime(next, plan.timeMonths);

  const proseSpan = formatProseSpan(plan.timeMonths);
  const dateText = formatCalendarDate(next.year, next.seasonIndex);

  const paragraphs = [
    `你在洞府布下聚灵石阵，闭目凝神打磨${proseSpan}。积蓄已久的真元如春水破冰，在一声清越内鸣中冲开瓶颈，周身气息骤然沉静厚重。`,
    `破关之日已至${dateText}（${toChineseYearNumber(getAgeYears(next.ageMonths))}岁），你稳稳踏入【${realmDef.name}】，寿元增延至${toChineseYearNumber(next.lifespanYears)}载。${realmDef.desc}`,
  ];

  next.historyLog.push({
    year: next.year,
    season: getSeason(next.seasonIndex),
    ageYears: getAgeYears(next.ageMonths),
    title: `叩关 · ${realmDef.name}`,
    summary: `于洞府苦修${proseSpan}，顺遂踏入【${realmDef.name}】，寿元上限达${toChineseYearNumber(next.lifespanYears)}载。`,
  });

  const notice = `小阶破境成功：踏入【${realmDef.name}】（寿元上限 ${next.lifespanYears} 载）`;
  return finishCaveAction(next, `破关成境 · ${realmDef.name}`, paragraphs, notice);
}

export function getCaveAlchemyStatuses(
  state: GameState,
  registry: ContentRegistry
): AlchemyRecipeStatus[] {
  const curOrder = registry.realms[state.realm]?.order ?? 0;

  return CAVE_ALCHEMY_RECIPES.map((recipe) => {
    const isQingnang = recipe.id === 'elixir_qingnang_star';
    const visible = isQingnang
      ? state.companions.su_zhiwei.met &&
        !isSuZhiweiDeceased(state) &&
        !state.flags.su_zhiwei_immortal_dao &&
        (state.act === 'act2' || state.act === 'act3')
      : curOrder >= recipe.minRealmOrder ||
        (recipe.minRealmOrder === 5 && state.act === 'act2');

    let canCraft = visible;
    let lockReason: string | undefined;

    if (!visible) {
      canCraft = false;
    } else if (isCaveClosed(state)) {
      canCraft = false;
      lockReason = getCaveClosedReason(state);
    } else if (curOrder < recipe.minRealmOrder) {
      canCraft = false;
      lockReason = '境界火候不足，尚难驾驭此丹丹火';
    } else if (
      recipe.oncePerRun &&
      ((recipe.setFlag && state.flags[recipe.setFlag]) ||
        (recipe.grantRelicId && state.relics.includes(recipe.grantRelicId)))
    ) {
      canCraft = false;
      lockReason = '此秘药已炼成，无须重复开炉';
    } else if (
      isQingnang &&
      !state.relics.includes('longevity_dew') &&
      !state.flags.su_zhiwei_saved_longlife &&
      !state.relics.includes('qingzhou_silver_needle')
    ) {
      canCraft = false;
      lockReason = '须先备有【九转延寿露】或【杏林银针匣】作药引参照';
    } else if (state.spiritStones < recipe.spiritStonesCost) {
      canCraft = false;
      lockReason = `需灵石 ${recipe.spiritStonesCost} 供炉火耗费`;
    } else if (wouldExceedLifespan(state, recipe.timeMonths)) {
      canCraft = false;
      lockReason = '余寿不足以支撑此次开炉时长';
    } else {
      const missing: string[] = [];
      for (const req of recipe.ingredients) {
        const owned = state.market.holdings[req.goodId]?.qty ?? 0;
        if (owned < req.qty) {
          const gName = registry.marketGoods[req.goodId]?.name ?? req.goodId;
          missing.push(`${gName}（${owned}/${req.qty}）`);
        }
      }
      if (missing.length > 0) {
        canCraft = false;
        lockReason = `尚缺灵材：${missing.join('、')}（可于坊市购置）`;
      }
    }

    return { recipe, visible, canCraft, lockReason };
  });
}

export function performCaveAlchemy(
  state: GameState,
  recipeId: string,
  registry: ContentRegistry
): CaveActionResult {
  const status = getCaveAlchemyStatuses(state, registry).find(
    (s) => s.recipe.id === recipeId
  );
  if (!status || !status.canCraft) {
    return {
      ok: false,
      state,
      title: '难以开炉',
      paragraphs: [status?.lockReason ?? '灵材或灵石未备齐，暂难开炉炼丹。'],
      notice: status?.lockReason ?? '暂难开炉',
    };
  }

  const { recipe } = status;
  const next = cloneStateForCave(state);

  next.spiritStones = Math.max(0, next.spiritStones - recipe.spiritStonesCost);
  for (const req of recipe.ingredients) {
    const prev = next.market.holdings[req.goodId];
    if (prev) {
      const rem = prev.qty - req.qty;
      if (rem <= 0) {
        delete next.market.holdings[req.goodId];
      } else {
        next.market.holdings[req.goodId] = { ...prev, qty: rem };
      }
    }
  }

  // 心境愈高，火候愈稳，更易炼出「上品丹纹」；主修《青囊养气经》更善文火成纹
  const isQingnangMethod = hasCultivationMethod(next, 'qingnang_breath');
  const qingnangStage = isQingnangMethod ? getMethodStage(next) : 0;
  const highGrade =
    next.mind >= 35 + recipe.minRealmOrder * 7 ||
    next.tags.includes('origin_herbalist') ||
    (isQingnangMethod && (qingnangStage >= 2 || next.mind >= 24));
  const mult = highGrade && !recipe.grantRelicId ? 1.3 : 1;
  const actualMight = Math.round(recipe.mightGain * mult);
  const actualMind = Math.round(recipe.mindGain * mult);

  next.might += actualMight;
  next.mind += actualMind;
  next.cave.alchemyCount += 1;

  let lifespanNotice = '';
  if (recipe.lifespanGain && recipe.maxLifespanUses) {
    const lifeKey = `alchemy_life_${recipe.id}`;
    const usedLife = Number(next.flags[lifeKey] ?? 0);
    if (usedLife < recipe.maxLifespanUses) {
      const extraLife = isQingnangMethod ? qingnangStage * 2 : 0;
      const totalLifeGain = recipe.lifespanGain + extraLife;
      next.flags[lifeKey] = usedLife + 1;
      next.lifespanBonus += totalLifeGain;
      next.lifespanYears += totalLifeGain;
      lifespanNotice = ` · 寿元增延 ${totalLifeGain} 载`;
    }
  }

  if (recipe.setFlag) {
    next.flags[recipe.setFlag] = true;
  }
  if (recipe.grantRelicId && !next.relics.includes(recipe.grantRelicId)) {
    next.relics.push(recipe.grantRelicId);
  }

  applyCaveTime(next, recipe.timeMonths);

  const proseSpan = formatProseSpan(recipe.timeMonths);
  const gradeLabel = recipe.grantRelicId
    ? '碧玉秘丹成炉'
    : highGrade
    ? '上品丹纹'
    : '温润成丹';

  const paragraphs = recipe.grantRelicId
    ? [
        `你在洞府青铜丹炉前守候${proseSpan}，以文火细细熬化地脉灵膏与清心草，不求霸道药力，只取草木生息温润之韵。`,
        '启盖刹那，一室药香如初秋桂花拂面，三粒碧莹澄澈的【星海青囊丹】安稳落入玉瓶。待重返青州杏林，或可与苏知微共启一条不借传统灵根的医道长生之路。',
      ]
    : [
        `青铜丹炉幽火不息，你耗费${proseSpan}细控火候，终于在炉盖轻鸣声中炼成一炉【${recipe.name}】（${gradeLabel}）。`,
        highGrade
          ? '丹成九分圆润、表面隐现细密灵纹，药力远胜寻常市售丹药。你当即静坐服丹炼化，经脉气海为之一清。'
          : '丹丸色泽温润、药性平和。你静坐炼化药力，修为与心境皆稳步攀升。',
      ];

  next.historyLog.push({
    year: next.year,
    season: getSeason(next.seasonIndex),
    ageYears: getAgeYears(next.ageMonths),
    title: `丹炉成药 · ${recipe.name}`,
    summary: recipe.grantRelicId
      ? `于洞府苦炼${proseSpan}，终成秘药【${recipe.name}】。`
      : `于洞府开炉炼成【${recipe.name}】（${gradeLabel}），修为心境俱进。`,
  });

  const notice = recipe.grantRelicId
    ? `炼成秘药【${recipe.name}】！可携往青州杏林助苏知微启医道长生`
    : `炼成【${recipe.name}】（${gradeLabel}）：修为 +${actualMight} · 心境 +${actualMind}${lifespanNotice}`;
  return finishCaveAction(next, `${recipe.name} · ${gradeLabel}`, paragraphs, notice);
}

export function getCaveRelicNurtureStatuses(
  state: GameState,
  registry: ContentRegistry
): RelicNurtureStatus[] {
  const result: RelicNurtureStatus[] = [];

  for (const rid of state.relics) {
    const nurtureDef = NURTURABLE_RELICS[rid];
    const relicDef = registry.relics[rid];
    if (!nurtureDef || !relicDef) continue;

    const level = state.cave?.relicNurtures?.[rid] ?? 0;
    const isMax = level >= nurtureDef.maxLevel;
    const timeMonths = level === 0 ? 12 : level === 1 ? 36 : 96;
    const baseStoneCost = level === 0 ? 40 : level === 1 ? 110 : 220;
    let spiritStonesCost = getCaveStoneCostWithMethod(state, baseStoneCost);
    if (rid === 'charred_jade_relic' && hasPastLifeEmber(state, 'ember_ancient_jade')) {
      spiritStonesCost = Math.max(15, Math.round(spiritStonesCost * 0.8));
    }
    const mightGain = level === 0 ? 6 : level === 1 ? 11 : 18;
    const mindGain = level === 0 ? 5 : level === 1 ? 9 : 14;

    let canNurture = !isMax;
    let lockReason: string | undefined;

    if (isMax) {
      canNurture = false;
      lockReason = '灵韵已臻三重圆满';
    } else if (isCaveClosed(state)) {
      canNurture = false;
      lockReason = getCaveClosedReason(state);
    } else if (state.spiritStones < spiritStonesCost) {
      canNurture = false;
      lockReason = `需灵石 ${spiritStonesCost} 布置温养阵材`;
    } else if (wouldExceedLifespan(state, timeMonths)) {
      canNurture = false;
      lockReason = '余寿不足以支撑此次温养时长';
    }

    result.push({
      relicId: rid,
      relicName: relicDef.name,
      level,
      maxLevel: nurtureDef.maxLevel,
      currentTitle: level > 0 ? nurtureDef.levelTitles[level - 1] : '未曾温养',
      nextTitle: !isMax ? nurtureDef.levelTitles[level] : undefined,
      timeMonths,
      spiritStonesCost,
      mightGain,
      mindGain,
      canNurture,
      lockReason,
      unlockedNote: level > 0 ? nurtureDef.levelNotes[level - 1] : undefined,
    });
  }

  return result;
}

export function performCaveNurtureRelic(
  state: GameState,
  relicId: string,
  registry: ContentRegistry
): CaveActionResult {
  const item = getCaveRelicNurtureStatuses(state, registry).find(
    (x) => x.relicId === relicId
  );
  if (!item || !item.canNurture) {
    return {
      ok: false,
      state,
      title: '暂难温养',
      paragraphs: [item?.lockReason ?? '当前无法温养此奇物。'],
      notice: item?.lockReason ?? '无法温养',
    };
  }

  const nurtureDef = NURTURABLE_RELICS[relicId];
  const next = cloneStateForCave(state);
  const nextLevel = item.level + 1;
  next.spiritStones = Math.max(0, next.spiritStones - item.spiritStonesCost);
  next.might += item.mightGain;
  next.mind += item.mindGain;
  next.cave.relicNurtures[relicId] = nextLevel;
  applyCaveTime(next, item.timeMonths);

  const proseSpan = formatProseSpan(item.timeMonths);
  const tierTitle = nurtureDef.levelTitles[nextLevel - 1];
  const tierNote = nurtureDef.levelNotes[nextLevel - 1];

  const paragraphs = [
    `你将【${item.relicName}】置于洞府蕴灵石台，引自身真元日夜温养${proseSpan}。`,
    tierNote,
  ];

  next.historyLog.push({
    year: next.year,
    season: getSeason(next.seasonIndex),
    ageYears: getAgeYears(next.ageMonths),
    title: `石台温宝 · ${item.relicName}`,
    summary: `于蕴灵石台温养【${item.relicName}】${proseSpan}，灵韵臻至「${tierTitle}」。`,
  });

  const notice = `【${item.relicName}】温养至「${tierTitle}」：修为 +${item.mightGain} · 心境 +${item.mindGain} · 越阶底蕴增强`;
  return finishCaveAction(next, `${item.relicName} · ${tierTitle}`, paragraphs, notice);
}

export interface MethodAdvancementPlan {
  methodId: CultivationMethodId;
  methodName: string;
  currentStage: number;
  nextStage: number;
  currentStageTitle: string;
  nextStageTitle: string;
  requiredRealmLabel: string;
  timeMonths: number;
  spiritStonesCost: number;
  mightGain: number;
  mindGain: number;
  lifespanGain: number;
  ready: boolean;
  lockReason?: string;
}

const METHOD_ADVANCE_CONFIG: Record<
  number,
  {
    minRealmOrder: number;
    requiredRealmLabel: string;
    timeMonths: number;
    spiritStonesCost: number;
    mightGain: number;
    mindGain: number;
    ancientHideLifeGain: number;
  }
> = {
  1: {
    minRealmOrder: 5,
    requiredRealmLabel: '筑基期',
    timeMonths: 18,
    spiritStonesCost: 60,
    mightGain: 8,
    mindGain: 8,
    ancientHideLifeGain: 8,
  },
  2: {
    minRealmOrder: 9,
    requiredRealmLabel: '金丹期',
    timeMonths: 60,
    spiritStonesCost: 160,
    mightGain: 14,
    mindGain: 14,
    ancientHideLifeGain: 12,
  },
  3: {
    minRealmOrder: 13,
    requiredRealmLabel: '元婴期',
    timeMonths: 120,
    spiritStonesCost: 300,
    mightGain: 22,
    mindGain: 22,
    ancientHideLifeGain: 16,
  },
};

export function getMethodAdvancementPlan(
  state: GameState,
  registry: ContentRegistry
): MethodAdvancementPlan | null {
  const def = getCultivationMethodDef(state);
  if (!def) return null;
  const currentStage = getMethodStage(state);
  if (currentStage >= 4) return null;
  const cfg = METHOD_ADVANCE_CONFIG[currentStage];
  if (!cfg) return null;

  const curOrder = registry.realms[state.realm]?.order ?? 0;
  const spiritStonesCost = getCaveStoneCostWithMethod(state, cfg.spiritStonesCost);
  const lifespanGain = def.id === 'ancient_hide' ? cfg.ancientHideLifeGain : 0;

  let ready = true;
  let lockReason: string | undefined;

  if (isCaveClosed(state)) {
    ready = false;
    lockReason = getCaveClosedReason(state);
  } else if (curOrder < cfg.minRealmOrder) {
    ready = false;
    lockReason = `须踏入${cfg.requiredRealmLabel}后方可参悟下一重`;
  } else if (state.spiritStones < spiritStonesCost) {
    ready = false;
    lockReason = `需灵石 ${spiritStonesCost} 供参悟聚灵耗费`;
  } else if (wouldExceedLifespan(state, cfg.timeMonths)) {
    ready = false;
    lockReason = '余寿不足以支撑此次功法参悟时长';
  }

  return {
    methodId: def.id,
    methodName: def.name,
    currentStage,
    nextStage: currentStage + 1,
    currentStageTitle: def.stageTitles[currentStage - 1],
    nextStageTitle: def.stageTitles[currentStage],
    requiredRealmLabel: cfg.requiredRealmLabel,
    timeMonths: cfg.timeMonths,
    spiritStonesCost,
    mightGain: cfg.mightGain,
    mindGain: cfg.mindGain,
    lifespanGain,
    ready,
    lockReason,
  };
}

export function performCaveAdvanceMethod(
  state: GameState,
  registry: ContentRegistry
): CaveActionResult {
  const plan = getMethodAdvancementPlan(state, registry);
  if (!plan || !plan.ready) {
    return {
      ok: false,
      state,
      title: '参悟未竟',
      paragraphs: [plan?.lockReason ?? '本命功法已参悟至四重圆满。'],
      notice: plan?.lockReason ?? '功法已臻圆满',
    };
  }

  const def = CULTIVATION_METHODS[plan.methodId];
  const next = cloneStateForCave(state);
  next.spiritStones = Math.max(0, next.spiritStones - plan.spiritStonesCost);
  next.might += plan.mightGain;
  next.mind += plan.mindGain;
  if (plan.lifespanGain > 0) {
    next.lifespanBonus += plan.lifespanGain;
    next.lifespanYears += plan.lifespanGain;
  }
  next.cultivation = {
    methodId: plan.methodId,
    stage: plan.nextStage,
    legacyPendingPick: false,
  };
  applyCaveTime(next, plan.timeMonths);

  const stageCn = ['一', '二', '三', '四'][plan.nextStage - 1] ?? '二';
  const proseSpan = formatProseSpan(plan.timeMonths);
  const lifeSuffix = plan.lifespanGain > 0 ? ` · 寿元增延 ${plan.lifespanGain} 载` : '';

  const paragraphs = [
    `你在洞府静室潜心推演《${def.name}》行气法门，耗费${proseSpan}反复印证气海脉络，终于冲破旧境滞涩，将本命功法参悟至第${stageCn}重「${plan.nextStageTitle}」。`,
    def.stageNotes[plan.nextStage - 1],
  ];

  next.historyLog.push({
    year: next.year,
    season: getSeason(next.seasonIndex),
    ageYears: getAgeYears(next.ageMonths),
    title: `功法升重 · 《${def.name}》`,
    summary: `于洞府参悟${proseSpan}，将《${def.name}》修至第${stageCn}重「${plan.nextStageTitle}」。`,
  });

  const notice = `《${def.name}》晋入第${stageCn}重：修为 +${plan.mightGain} · 心境 +${plan.mindGain}${lifeSuffix}`;
  return finishCaveAction(next, `《${def.name}》第${stageCn}重 · ${plan.nextStageTitle}`, paragraphs, notice);
}

export function performCavePickLegacyMethod(
  state: GameState,
  methodId: CultivationMethodId,
  registry: ContentRegistry
): CaveActionResult {
  if (isCaveClosed(state)) {
    const reason = getCaveClosedReason(state);
    return {
      ok: false,
      state,
      title: '静室难启',
      paragraphs: [reason],
      notice: reason,
    };
  }
  if (state.cultivation?.methodId || state.profile.cultivationMethodId) {
    return {
      ok: false,
      state,
      title: '本命已定',
      paragraphs: ['此世本命功法既已择定，便须终身一以贯之。'],
      notice: '本命功法已锁定',
    };
  }
  const def = CULTIVATION_METHODS[methodId];
  if (!def) {
    return {
      ok: false,
      state,
      title: '未识此法',
      paragraphs: ['未曾找到对应功法典籍。'],
      notice: '无效功法',
    };
  }

  const next = cloneStateForCave(state);
  next.profile = { ...next.profile, cultivationMethodId: methodId };
  next.cultivation = {
    methodId,
    stage: 1,
    legacyPendingPick: false,
  };
  if (methodId === 'ancient_hide') {
    next.lifespanBonus += 6;
    next.lifespanYears =
      (registry.realms[next.realm]?.lifespanYears ?? next.lifespanYears) +
      next.lifespanBonus;
  }

  next.historyLog.push({
    year: next.year,
    season: getSeason(next.seasonIndex),
    ageYears: getAgeYears(next.ageMonths),
    title: `定立本命 · 《${def.name}》`,
    summary: `于洞府静室补定终身本命功法《${def.name}》（${def.shortTitle}）。`,
  });

  const notice = `已择定终身本命功法《${def.name}》`;
  next.recentNotices = [notice];

  return {
    ok: true,
    state: next,
    title: `定立本命 · 《${def.name}》`,
    paragraphs: [
      `你在洞府灯下细细审视自身灵根与半生行迹，最终择定《${def.name}》作为此世终身主修之法。`,
      def.stageNotes[0],
    ],
    notice,
  };
}

export function hasCaveHighlight(
  state: GameState,
  registry: ContentRegistry
): boolean {
  if (isCaveClosed(state)) return false;
  if (
    state.cultivation?.legacyPendingPick &&
    !state.cultivation?.methodId &&
    !state.profile.cultivationMethodId
  ) {
    return true;
  }
  const plan = getMinorBreakthroughPlan(state, registry);
  if (plan?.ready) return true;
  const methodPlan = getMethodAdvancementPlan(state, registry);
  return Boolean(methodPlan?.ready);
}
