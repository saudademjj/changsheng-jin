import {
  ActId,
  CompanionId,
  ContentRegistry,
  GameState,
  RealmId,
  TruthClueStage,
} from './types';
import { formatChronicleEntry, getAgeYears, START_YEAR, toChineseYearNumber } from './time';

export const REALM_ORDER_LIST: RealmId[] = [
  'mortal',
  'qi_early',
  'qi_mid',
  'qi_late',
  'qi_peak',
  'foundation_early',
  'foundation_mid',
  'foundation_late',
  'foundation_peak',
  'golden_core_early',
  'golden_core_mid',
  'golden_core_late',
  'golden_core_peak',
  'nascent_soul_early',
  'nascent_soul_mid',
  'nascent_soul_late',
  'nascent_soul_peak',
  'deity_transform',
];

export type MajorRealmGroup =
  | 'mortal'
  | 'qi'
  | 'foundation'
  | 'golden_core'
  | 'nascent_soul'
  | 'deity_transform';

export function isQiRealm(realm: RealmId): boolean {
  return realm.startsWith('qi_');
}

export function isFoundationRealm(realm: RealmId): boolean {
  return realm.startsWith('foundation_');
}

export function isGoldenCoreRealm(realm: RealmId): boolean {
  return realm.startsWith('golden_core_');
}

export function isNascentSoulRealm(realm: RealmId): boolean {
  return realm.startsWith('nascent_soul_');
}

export function getMajorRealmGroup(realm: RealmId): MajorRealmGroup {
  if (realm === 'mortal') return 'mortal';
  if (realm.startsWith('qi_')) return 'qi';
  if (realm.startsWith('foundation_')) return 'foundation';
  if (realm.startsWith('golden_core_')) return 'golden_core';
  if (realm.startsWith('nascent_soul_')) return 'nascent_soul';
  return 'deity_transform';
}

export function getNextMinorRealm(realm: RealmId): RealmId | null {
  switch (realm) {
    case 'qi_early':
      return 'qi_mid';
    case 'qi_mid':
      return 'qi_late';
    case 'qi_late':
      return 'qi_peak';
    case 'foundation_early':
      return 'foundation_mid';
    case 'foundation_mid':
      return 'foundation_late';
    case 'foundation_late':
      return 'foundation_peak';
    case 'golden_core_early':
      return 'golden_core_mid';
    case 'golden_core_mid':
      return 'golden_core_late';
    case 'golden_core_late':
      return 'golden_core_peak';
    case 'nascent_soul_early':
      return 'nascent_soul_mid';
    case 'nascent_soul_mid':
      return 'nascent_soul_late';
    case 'nascent_soul_late':
      return 'nascent_soul_peak';
    default:
      return null;
  }
}

export function isAtMajorRealmPeak(realm: RealmId): boolean {
  return (
    realm === 'qi_peak' ||
    realm === 'foundation_peak' ||
    realm === 'golden_core_peak' ||
    realm === 'nascent_soul_peak'
  );
}

export const MAX_MAJOR_ARCS_PER_ACT = 2;

export const ACT_MAJOR_THREADS: Partial<Record<ActId, string[]>> = {
  act2: [
    'thread_sword_trial',
    'thread_blood_pill',
    'thread_qingzhou_plague',
    'thread_ancient_vein',
  ],
  act3: [
    'thread_act3_sect',
    'thread_act3_chamber',
    'thread_act3_hearth',
    'thread_act3_soul',
  ],
  act4: [
    'thread_act4_zhantian',
    'thread_act4_war',
    'thread_act4_mortal',
  ],
};

export const MAJOR_THREAD_LABELS: Record<string, string> = {
  thread_sword_trial: '青云试剑案',
  thread_blood_pill: '青岚残烬丹案',
  thread_qingzhou_plague: '青州山瘴药荒',
  thread_ancient_vein: '青州北麓古脉',
  thread_act3_sect: '云岭仙盟大议',
  thread_act3_chamber: '青州百宝商变',
  thread_act3_hearth: '青州杏林长歌',
  thread_act3_soul: '长明古星台寻木',
  thread_act4_zhantian: '断魂绝渊问星遗窟',
  thread_act4_war: '中州赤阳灵脉商战',
  thread_act4_mortal: '青州槐阴古碑',
};

export function getCommittedMajorArcs(state: GameState, act: ActId): string[] {
  const recorded = state.actMajorArcs?.[act] ?? [];
  const actThreads = ACT_MAJOR_THREADS[act] ?? [];
  const merged = new Set<string>(recorded);
  for (const tid of state.completedThreads) {
    if (actThreads.includes(tid)) merged.add(tid);
  }
  return Array.from(merged);
}

export function getRemainingMajorArcSlots(state: GameState, act: ActId): number {
  const actThreads = ACT_MAJOR_THREADS[act];
  if (!actThreads) return 0;
  return Math.max(0, MAX_MAJOR_ARCS_PER_ACT - getCommittedMajorArcs(state, act).length);
}

export function canCommitMajorArc(
  state: GameState,
  act: ActId,
  threadId: string
): boolean {
  const actThreads = ACT_MAJOR_THREADS[act];
  if (!actThreads || !actThreads.includes(threadId)) return true;
  const committed = getCommittedMajorArcs(state, act);
  return committed.includes(threadId) || committed.length < MAX_MAJOR_ARCS_PER_ACT;
}

export function isMajorArcMissed(
  state: GameState,
  act: ActId,
  threadId: string
): boolean {
  if (state.flags[`missed_${threadId}`]) return true;
  const actThreads = ACT_MAJOR_THREADS[act];
  if (!actThreads || !actThreads.includes(threadId)) return false;
  if (state.completedThreads.includes(threadId)) return false;
  const committed = getCommittedMajorArcs(state, act);
  return committed.length >= MAX_MAJOR_ARCS_PER_ACT && !committed.includes(threadId);
}

export function isSuZhiweiDeceased(state: GameState): boolean {
  if (state.companions.su_zhiwei.deceased || state.flags.su_zhiwei_passed) {
    return true;
  }
  if (state.flags.su_zhiwei_immortal_dao) {
    return false;
  }
  const age = getAgeYears(state.ageMonths);
  if (state.flags.su_zhiwei_saved_longlife) {
    return age > 135;
  }
  if (state.flags.su_zhiwei_fading) {
    return age > 58;
  }
  return age > 78;
}

/** 苏知微的卒年：服过延寿露一百三十五岁，沉疴未愈五十八岁，寻常七十八岁 */
export function getSuDeathYear(state: GameState): number {
  const offset = state.flags.su_zhiwei_saved_longlife
    ? 119
    : state.flags.su_zhiwei_fading
    ? 42
    : 62;
  return START_YEAR + offset;
}

/** 各卷专写苏知微的那条线：还没了结时，她的结局由那段故事来说，别处不抢先 */
const SU_STORY_THREADS: Partial<Record<ActId, string>> = {
  act2: 'thread_qingzhou_plague',
  act3: 'thread_act3_hearth',
  act4: 'thread_act4_mortal',
};

/** 苏知微是否已在光阴里寿终，却还没有任何一处告诉过玩家 */
export function needsSuPassingNews(state: GameState): boolean {
  const su = state.companions.su_zhiwei;
  if (!su.met || state.flags.su_passing_told || !isSuZhiweiDeceased(state)) return false;
  const recorded = Boolean(state.flags.su_zhiwei_passed || su.deceased);
  if (recorded && !state.flags.su_passing_untold) return false;
  const thread = SU_STORY_THREADS[state.act];
  return !(
    thread &&
    state.activeThreads.includes(thread) &&
    !state.completedThreads.includes(thread) &&
    !isMajorArcMissed(state, state.act, thread)
  );
}

export const SU_PASSING_NOTICE = '岁月有尽，故人【苏知微】已安然辞世，杏林余灯长留心间';

export function describeSuPassing(state: GameState): string {
  return state.daoPartnerId === 'su_zhiwei' ||
    state.companions.su_zhiwei.bondType === 'dao_partner'
    ? '青州递来一封素笺，是阿芸的字迹：师父夜里在药炉旁安然合眼，走时案上还温着你那只茶杯。'
    : '青州辗转传来消息：苏知微已走完凡人一生，在药炉旁安然合眼，医案与药田都交给了阿芸。';
}

/** 记下苏知微寿终已告知玩家，并在她的纪事里补一笔 */
export function recordSuPassing(state: GameState): GameState {
  const su = state.companions.su_zhiwei;
  return {
    ...state,
    flags: { ...state.flags, su_passing_told: true, su_passing_untold: false },
    companions: {
      ...state.companions,
      su_zhiwei: {
        ...su,
        chronicle: [
          ...su.chronicle,
          formatChronicleEntry(
            Math.min(state.year, getSuDeathYear(state)),
            '岁月有尽，她在药炉旁安然合眼，医案与药田都交给了阿芸。'
          ),
        ],
      },
    },
  };
}

/** 奇物的用途说明：素未谋面就不提她的名字；故人已不在，也不再劝玩家把东西送给她 */
export function getRelicUseHint(
  state: GameState,
  relic: { id: string; storyUseHint: string }
): string {
  const gone = isSuZhiweiDeceased(state);
  if (!state.companions.su_zhiwei.met) {
    if (relic.id === 'longevity_dew') {
      return gone
        ? '可自留护命，大限临头时续命二十载。'
        : '可自留护命，大限临头时续命二十载；凡人服之延寿更久，不妨留给值得相赠之人。';
    }
    if (relic.id === 'star_qingnang_pill') {
      return gone
        ? '本为凡人养气延年而炼，如今只余一缕草木清香，留作念想。'
        : '专为没有灵根的凡人养气延年而炼，青州城外的杏林医馆或许用得上。';
    }
    return relic.storyUseHint;
  }
  if (!gone) return relic.storyUseHint;
  if (relic.id === 'longevity_dew') return '可自留护命，大限临头时续命二十载。';
  if (relic.id === 'star_qingnang_pill') return '本为苏知微所炼，如今只余一缕草木清香，留作念想。';
  return relic.storyUseHint;
}

export function isCompanionDeceased(state: GameState, cid: CompanionId): boolean {
  if (state.companions[cid]?.deceased) return true;
  if (cid === 'su_zhiwei') return isSuZhiweiDeceased(state);
  return false;
}

export function isCompanionSealed(state: GameState, cid: CompanionId): boolean {
  return (
    cid === 'cang_ming' &&
    Boolean(state.flags.cangming_sealed || state.flags.act4_cangming_sealed)
  );
}

export function isCompanionHostile(state: GameState, cid: CompanionId): boolean {
  const comp = state.companions[cid];
  return comp.met && (comp.stance === 'estranged' || comp.stance === 'rival');
}

export function hasDeepBond(state: GameState, cid: CompanionId): boolean {
  if (isCompanionDeceased(state, cid) || isCompanionSealed(state, cid)) return false;
  const comp = state.companions[cid];
  if (!comp.met || comp.stance === 'estranged' || comp.stance === 'rival') return false;
  return (
    comp.bondType === 'dao_partner' ||
    comp.bondType === 'sworn' ||
    comp.stance === 'bonded' ||
    comp.affection >= 75
  );
}

export function isDaoPartner(state: GameState, cid: CompanionId): boolean {
  return (
    state.daoPartnerId === cid || state.companions[cid]?.bondType === 'dao_partner'
  );
}

/** 玩家是否已听说谢无咎有一位失踪的兄长（未听说前，任何界面与结局都不得提起） */
export function knowsXieBrother(state: GameState): boolean {
  return (
    state.truthClues.includes('clue_blood_pill_dust') ||
    state.truthClues.includes('clue_tianji_portal') ||
    Boolean(state.flags.blood_arc_step1) ||
    Boolean(state.flags.act3_chamber_step1) ||
    Boolean(state.flags.xie_new_order_founded) ||
    (state.companions.xie_wujiu.milestoneStage ?? 0) >= 1
  );
}

export function isActiveDaoPartner(state: GameState, cid: CompanionId): boolean {
  return (
    isDaoPartner(state, cid) &&
    !isCompanionDeceased(state, cid) &&
    !isCompanionHostile(state, cid) &&
    !isCompanionSealed(state, cid)
  );
}

/** 已与旁人定下此生唯一道侣（故去的也算；反目者契约已断，不算） */
export function hasOtherDaoPartner(state: GameState, cid: CompanionId): boolean {
  const pid = state.daoPartnerId;
  return Boolean(
    pid && pid !== cid && (isCompanionDeceased(state, pid) || isActiveDaoPartner(state, pid))
  );
}

/** 此世是否仍有人牵挂：道侣（故去的也算），或未曾反目的知交 */
export function hasCherishedTies(state: GameState): boolean {
  const pid = state.daoPartnerId;
  if (pid && (isCompanionDeceased(state, pid) || isActiveDaoPartner(state, pid))) return true;
  return (Object.keys(state.companions) as CompanionId[]).some((cid) => {
    const comp = state.companions[cid];
    if (!comp.met || isCompanionHostile(state, cid) || isCompanionSealed(state, cid)) return false;
    return comp.stance === 'confidant' || comp.stance === 'bonded' || comp.affection >= 20;
  });
}

/** 眼下能陪在玩家身侧的道侣：凡人之身、留守青州的苏知微不算 */
export function getCompanionPartner(state: GameState): CompanionId | null {
  const pid = state.daoPartnerId;
  if (!pid || !isActiveDaoPartner(state, pid)) return null;
  if (pid === 'su_zhiwei' && !state.flags.su_zhiwei_immortal_dao) return null;
  return pid;
}

export interface CompanionStatusBadge {
  label: string;
  tone: 'muted' | 'neutral' | 'warm' | 'accent' | 'danger' | 'deceased' | 'partner';
  subLabel?: string;
}

export function getCompanionStatusBadge(
  state: GameState,
  cid: CompanionId
): CompanionStatusBadge {
  const comp = state.companions[cid];
  if (!comp.met) {
    return { label: '素未谋面', tone: 'muted' };
  }
  if (isCompanionDeceased(state, cid)) {
    const pastLabel =
      comp.bondType === 'dao_partner'
        ? '故去道侣'
        : comp.bondType === 'sworn'
        ? '故去挚交'
        : comp.stance === 'bonded'
        ? '故去挚爱'
        : comp.stance === 'confidant'
        ? '故去知交'
        : '红尘故人';
    const yearTag = comp.deceasedYear ? `长明${toChineseYearNumber(comp.deceasedYear)}年辞世` : pastLabel;
    return { label: '已辞世', tone: 'deceased', subLabel: yearTag };
  }
  if (isCompanionSealed(state, cid)) {
    return { label: '已永封', tone: 'muted', subLabel: '断玉归寂' };
  }
  if (comp.stance === 'estranged') {
    return { label: '陌路决裂', tone: 'danger' };
  }
  if (comp.stance === 'rival') {
    return { label: '道途相左', tone: 'danger' };
  }
  if (comp.bondType === 'dao_partner' || state.daoPartnerId === cid) {
    return { label: '结契道侣', tone: 'partner', subLabel: '此生唯一' };
  }
  if (comp.bondType === 'sworn') {
    return { label: '生死挚交', tone: 'accent' };
  }
  if (comp.stance === 'bonded' || comp.affection >= 75) {
    const canBondNow =
      state.act !== 'act1' &&
      state.act !== 'act6' &&
      !state.endingId &&
      (comp.milestoneStage ?? 0) >= 1 &&
      !(
        cid === 'su_zhiwei' &&
        !state.flags.su_zhiwei_immortal_dao &&
        (state.act === 'act4' || state.act === 'act5') &&
        getAgeYears(state.ageMonths) >= 95
      );
    return {
      label: '心意相许',
      tone: 'accent',
      ...(canBondNow ? { subLabel: '可定结契' } : {}),
    };
  }
  if (comp.stance === 'confidant' || comp.affection >= 30) {
    return { label: '推心知己', tone: 'warm' };
  }
  return { label: comp.affection >= 12 ? '渐生默契' : '一面之缘', tone: 'neutral' };
}

export interface OvermatchProfile {
  crossRealmPower: number;
  rankLabel: string;
  powerSources: string[];
  deadmanSwitches: string[];
  lifesavers: string[];
}

export function getOvermatchProfile(state: GameState): OvermatchProfile {
  let score = 0;
  const powerSources: string[] = [];
  const deadmanSwitches: string[] = [];
  const lifesavers: string[] = [];

  if (state.tags.includes('sword_intent_seed')) {
    score += 14;
    powerSources.push('剑意雏形');
  }
  if (state.tags.includes('origin_scout')) {
    score += 8;
    powerSources.push('边关杀伐底蕴');
  }
  if (state.flags.foundation_grade === 'sword_ancient') {
    score += 22;
    powerSources.push('太古剑基（越阶杀伐）');
  } else if (state.flags.foundation_grade === 'flawless') {
    score += 14;
    powerSources.push('无瑕正统道基');
  } else if (state.flags.foundation_grade === 'merchant_vein') {
    score += 14;
    powerSources.push('地脉阵道道基');
  } else if (state.flags.foundation_grade === 'blood_demon') {
    score += 18;
    powerSources.push('残烬霸道道基');
  }
  if (state.flags.core_grade === 'sword_core') {
    score += 26;
    powerSources.push('太古剑意金丹');
  } else if (state.flags.core_grade === 'flawless') {
    score += 16;
    powerSources.push('九纹无瑕金丹');
  } else if (state.flags.core_grade === 'vein_core') {
    score += 18;
    powerSources.push('九州地脉金丹');
  } else if (state.flags.core_grade === 'blood_demon') {
    score += 22;
    powerSources.push('玄渊霸丹');
  }
  if (state.tags.includes('demonic_sovereign')) {
    score += 15;
    powerSources.push('玄渊霸威');
  }
  if (state.relics.includes('severing_sword_embryo')) {
    score += 18;
    powerSources.push('长明古剑胚');
  }
  if (state.relics.includes('broken_sky_seal')) {
    score += 16;
    powerSources.push('天门星枢残印');
  }
  if (state.relics.includes('spirit_vein_deed')) {
    score += 10;
    powerSources.push('九州灵脉契阵势');
  }
  const totalNurtureLevels = Object.entries(state.cave?.relicNurtures ?? {}).reduce(
    (sum, [rid, lv]) => sum + (state.relics.includes(rid) ? Math.max(0, lv) : 0),
    0
  );
  if (totalNurtureLevels > 0) {
    const nurtureBonus = Math.min(24, totalNurtureLevels * 4);
    score += nurtureBonus;
    powerSources.push(`洞府温养灵韵 (+${nurtureBonus})`);
  }
  const activeMethodId =
    state.cultivation?.methodId ?? state.profile.cultivationMethodId;
  if (activeMethodId === 'qingyun_sword') {
    const stage = Math.max(1, Math.min(4, state.cultivation?.stage ?? 1));
    const swordBonus = stage * 4;
    const stageCn = ['一', '二', '三', '四'][stage - 1] ?? '一';
    score += swordBonus;
    powerSources.push(`《青云御剑诀》第${stageCn}重 (+${swordBonus})`);
  }
  const flawlessCount = Object.values(state.breakthroughGrades ?? {}).filter(
    (g) => g === 'flawless'
  ).length;
  if (flawlessCount > 0) {
    const flawlessBonus = flawlessCount * 6;
    score += flawlessBonus;
    powerSources.push(`无瑕破境道基 (+${flawlessBonus})`);
  }
  if (state.profile.pastLifeEmberId === 'ember_star_sword') {
    score += 4;
    powerSources.push('星剑宿痕 (+4)');
  }
  if (
    state.companions.cang_ming.met &&
    !isCompanionSealed(state, 'cang_ming') &&
    !isCompanionHostile(state, 'cang_ming') &&
    state.companions.cang_ming.affection >= 25
  ) {
    score += state.tags.includes('cangming_reborn') ? 22 : 14;
    powerSources.push(
      state.tags.includes('cangming_reborn') ? '太古剑尊苍溟压阵' : '苍溟残魂古剑借力'
    );
  }
  if (
    (state.daoPartnerId === 'shen_qingshuang' || state.daoPartnerId === 'cang_ming') &&
    !isCompanionHostile(state, state.daoPartnerId)
  ) {
    score += 15;
    powerSources.push('道侣双剑共鸣');
  }
  if (state.flags.overmatch_drill_act2) {
    score += 10;
    powerSources.push('青岚越阶剑势演练');
  }
  if (state.flags.overmatch_drill_act3) {
    score += 14;
    powerSources.push('古剑越阶杀招');
  }

  // 根据所处境界计算超出常人的修为溢价
  const baseline =
    state.realm === 'mortal'
      ? 18
      : state.realm.startsWith('qi_')
      ? 36
      : state.realm.startsWith('foundation_')
      ? 78
      : state.realm.startsWith('golden_core_')
      ? 155
      : 245;
  if (state.might > baseline) {
    const bonus = Math.min(30, Math.floor((state.might - baseline) * 0.7));
    if (bonus >= 5) {
      score += bonus;
      powerSources.push(`超阶修为压制 (+${bonus})`);
    }
  }

  // 暗网死手与公开威慑（让高境界对手投鼠忌器、不敢直接杀人灭口的真正依仗，须经显式行动布设生效）
  if (state.flags.xie_deadman_switch && !isCompanionHostile(state, 'xie_wujiu')) {
    deadmanSwitches.push('百宝暗桩死手密信（人亡则账本传遍七十二坊）');
  }
  if (state.flags.act2_deadman_switch) {
    deadmanSwitches.push('青岚暗市散抄副本');
  }
  if (state.flags.act3_chamber_deadman_switch) {
    deadmanSwitches.push('青州茶楼七处连环死手信');
  }
  if (
    state.flags.act3_sect_plan === 'diplomacy' &&
    (state.relics.includes('ancient_stele_rubbing') || state.renown >= 55)
  ) {
    deadmanSwitches.push('太乙主战派暗约与碑拓铁证');
  }
  if (state.daoPartnerId === 'xie_wujiu' && !isCompanionHostile(state, 'xie_wujiu')) {
    deadmanSwitches.push('百宝总号全域威慑网');
  }

  // 保命退路（即便遭高阶反杀灭口，也可断臂求生）
  if (state.tags.includes('old_daoist_talisman')) {
    lifesavers.push('荒庙护心旧符');
  }
  if (state.relics.includes('broken_gathering_array')) {
    lifesavers.push('聚灵阵盘护脉');
  }
  if (state.relics.includes('mortal_hearth_talisman')) {
    lifesavers.push('藏息古印蔽息遁走');
  }
  if (
    state.companions.cang_ming.met &&
    !isCompanionSealed(state, 'cang_ming') &&
    !isCompanionHostile(state, 'cang_ming')
  ) {
    lifesavers.push(
      state.tags.includes('cangming_reborn') ? '太古剑尊苍溟护道' : '断玉残魂护主'
    );
  }

  const rankLabel =
    score >= 60
      ? '逆伐跨阶 · 凶威难测'
      : score >= 35
      ? '越阶底蕴 · 可抗高境'
      : score >= 16
      ? '微具锋芒 · 同境占优'
      : '寻常根基 · 忌犯高阶';

  return {
    crossRealmPower: score,
    rankLabel,
    powerSources,
    deadmanSwitches,
    lifesavers,
  };
}

export type CoercionTarget =
  | 'act2_tianji_steward'
  | 'act3_sect_elder'
  | 'act3_tianji_goldcore';

export interface CoercionEvaluation {
  canSucceed: boolean;
  canSurviveFail: boolean;
  powerOk: boolean;
  switchOk: boolean;
  leverageSummary: string;
  warningText: string;
}

export function evaluateCoercion(
  state: GameState,
  target: CoercionTarget
): CoercionEvaluation {
  const profile = getOvermatchProfile(state);

  if (target === 'act2_tianji_steward') {
    const powerOk = profile.crossRealmPower >= 26 && state.might >= 44;
    const switchOk =
      Boolean(state.flags.xie_allied) ||
      Boolean(state.flags.act2_deadman_switch) ||
      profile.deadmanSwitches.length >= 1;
    const canSucceed = powerOk || switchOk;
    const canSurviveFail = state.might >= 38 || profile.lifesavers.length >= 1;
    const parts: string[] = [];
    if (powerOk) parts.push('越阶战力压阵');
    if (switchOk) parts.push('百宝暗桩死手牵制');
    return {
      canSucceed,
      canSurviveFail,
      powerOk,
      switchOk,
      leverageSummary: parts.join(' + ') || '无制衡底牌',
      warningText: canSucceed
        ? `底牌已成（${parts.join('、')}），天机筑基管事投鼠忌器、不敢当场杀人灭口。`
        : '【凶险：境界悬殊】仅凭孤本账页面对筑基后期管事，既无暗网死手又无越阶实力，对方极可能直接杀人灭口！',
    };
  }

  if (target === 'act3_sect_elder') {
    const powerOk = profile.crossRealmPower >= 48 && state.might >= 92;
    const switchOk =
      (state.flags.act3_sect_plan === 'diplomacy' &&
        (state.relics.includes('ancient_stele_rubbing') || state.renown >= 50)) ||
      profile.deadmanSwitches.length >= 2;
    const canSucceed = powerOk || switchOk;
    const canSurviveFail = state.might >= 74 || profile.lifesavers.length >= 1;
    const parts: string[] = [];
    if (powerOk) parts.push('越阶锋芒硬撼金丹');
    if (switchOk) parts.push('仙盟内线与死手副本牵制');
    return {
      canSucceed,
      canSurviveFail,
      powerOk,
      switchOk,
      leverageSummary: parts.join(' + ') || '无制衡底牌',
      warningText: canSucceed
        ? `底牌已成（${parts.join('、')}），金丹长老投鼠忌器，只得坐下密谈。`
        : '【凶险：金丹压顶】未提前联络太乙主战派或布下死手、亦无越阶战力，在仙盟秘阁亮把柄极易被金丹长老当场格杀灭口！',
    };
  }

  // act3_tianji_goldcore
  const powerOk = profile.crossRealmPower >= 52 && state.might >= 98;
  const switchOk =
    Boolean(state.flags.act3_chamber_deadman_switch) ||
    (Boolean(state.flags.xie_deadman_switch) && !isCompanionHostile(state, 'xie_wujiu')) ||
    profile.deadmanSwitches.length >= 2;
  const canSucceed = powerOk || switchOk;
  const canSurviveFail = state.might >= 80 || profile.lifesavers.length >= 1;
  const parts: string[] = [];
  if (powerOk) parts.push('越阶战力硬抗金丹');
  if (switchOk) parts.push('七十二坊死手密信威慑');
  return {
    canSucceed,
    canSurviveFail,
    powerOk,
    switchOk,
    leverageSummary: parts.join(' + ') || '无制衡底牌',
    warningText: canSucceed
      ? `底牌已成（${parts.join('、')}），天机金丹管事忌惮你鱼死网破，不敢贸然灭口。`
      : '【极险：金丹杀局】筑基之身无死手暗桩、无越阶杀招却敢当面威胁金丹大管事，对方翻手即可将你杀人灭口！',
  };
}

export interface InvestigationStageSummary {
  stage: TruthClueStage;
  title: string;
  desc: string;
  clueIds: string[];
  unlockedIds: string[];
}

export interface InvestigationProgress {
  stages: InvestigationStageSummary[];
  totalClues: number;
  chainTier: 0 | 1 | 2 | 3;
  tierLabel: string;
  verdictText: string;
}

const STAGE_META: Array<{
  stage: TruthClueStage;
  title: string;
  desc: string;
  clueIds: string[];
}> = [
  {
    stage: 'anomaly',
    title: '一 · 灵潮疑云',
    desc: '飞升三千年无归音、青州山瘴独扰修士却不伤寻常凡人、暗市速成丹内藏星灰余韵，处处透着未解之谜。',
    clueIds: ['clue_stele_gap', 'clue_mortal_blindspot', 'clue_blood_pill_dust'],
  },
  {
    stage: 'verification',
    title: '二 · 实物勘验',
    desc: '核对三百年灵矿总账、青州地底接引古阵与暗港失窃秘录，查清灵潮低谷背后的囤矿私利与星灰来历。',
    clueIds: ['clue_vein_drain', 'clue_ancient_vein_sigil', 'clue_tianji_portal'],
  },
  {
    stage: 'testimony',
    title: '三 · 故人证言',
    desc: '对照仙盟守旧与拓荒之争、苍溟三千年前送友入星海的旧忆与问星会四代星图，拼出天门真相。',
    clueIds: ['clue_alliance_pact', 'clue_changming_night', 'clue_zhantian_remnant'],
  },
  {
    stage: 'synthesis',
    title: '四 · 星海合证',
    desc: '贯通太古灵潮盛衰律、沧溟星海来信实证与天门归航古阵坐标，迎回三千年未归的前辈与九州新纪。',
    clueIds: ['clue_mortal_bloodline', 'clue_furnace_cycle', 'clue_gate_weakness'],
  },
];

const STAGE_FOG_META: Record<TruthClueStage, { title: string; desc: string }> = {
  anomaly: {
    title: '一 · 灵潮疑云',
    desc: '长明三千年飞升无归音，各地偶传灵潮微弱与坊市奇闻，真假虚实仍待亲眼查验。',
  },
  verification: {
    title: '二 · 实物勘验',
    desc: '表象之下是否另有账目、古阵或物证可验？须待踏入世局深处方能勘查。',
  },
  testimony: {
    title: '三 · 故人证言',
    desc: '正道宗门与往昔亲历者各有说辞，眼下尚未触及核心证言。',
  },
  synthesis: {
    title: '四 · 终局合证',
    desc: '诸般线索尚未合流，九霄天门彼岸之谜仍掩于云雾之后。',
  },
};

const STAGE_PARTIAL_META: Record<TruthClueStage, { title: string; desc: string }> = {
  anomaly: {
    title: '一 · 灵潮疑云',
    desc: '已从亲历异象中察得端倪，灵潮起落与飞升旧闻间处处透着玄机，余下表象仍待逐一印证。',
  },
  verification: {
    title: '二 · 实物勘验',
    desc: '已握有部分账目或实地物证，看清了商行私利与古阵残留的端倪，仍须继续查验其余实证。',
  },
  testimony: {
    title: '三 · 故人证言',
    desc: '已触及仙盟争执或亲历者旧忆一角，各方所见尚须更多证言彼此印证。',
  },
  synthesis: {
    title: '四 · 终局合证',
    desc: '已窥见九霄天门彼岸的一角关键实证，诸般秘闻正待进一步合流拼合。',
  },
};

export function getInvestigationProgress(
  state: GameState,
  registry?: ContentRegistry
): InvestigationProgress {
  const clues = new Set(state.truthClues);
  const count = state.truthClues.length;

  const stages: InvestigationStageSummary[] = STAGE_META.map((m) => {
    const clueIds = registry
      ? m.clueIds.filter((id) => Boolean(registry.truthClues[id]))
      : m.clueIds;
    const unlockedIds = m.clueIds.filter((id) => clues.has(id));
    const fullyUnveiled = clueIds.length > 0 && unlockedIds.length >= clueIds.length;
    const partiallyUnveiled = unlockedIds.length > 0 && !fullyUnveiled;

    return {
      stage: m.stage,
      title: fullyUnveiled
        ? m.title
        : partiallyUnveiled
        ? STAGE_PARTIAL_META[m.stage].title
        : STAGE_FOG_META[m.stage].title,
      desc: fullyUnveiled
        ? m.desc
        : partiallyUnveiled
        ? STAGE_PARTIAL_META[m.stage].desc
        : STAGE_FOG_META[m.stage].desc,
      clueIds,
      unlockedIds,
    };
  });

  const coveredStages = stages.filter((s) => s.unlockedIds.length > 0).length;

  if (count >= 7 && coveredStages >= 3) {
    return {
      stages,
      totalClues: count,
      chainTier: 3,
      tierLabel: '星图合流 · 洞明沧溟彼岸',
      verdictText:
        '星灰残笺、矿账、古阵与故人旧忆环环相印：古天门本是通往浩瀚沧溟星海的单向远行之门，历代飞升前辈皆在彼岸安然问道，唯因九州步入三千年灵潮低谷而无力逆航归来；飘落人间的灰白余烬，正是前辈跨海寄回却在天风中燃尽的星灰残笺。',
    };
  }
  if (count >= 4 && coveredStages >= 2) {
    return {
      stages,
      totalClues: count,
      chainTier: 2,
      tierLabel: '云雾渐开 · 彼岸讯息初现',
      verdictText:
        '多处物证均指向天门彼岸并非绝地，高空落下的灰白星灰亦藏着前人留书的残韵，唯少数暗商借机截留牟利；尚缺几卷核心古图与阵印，方能向九州群修证清归航之路。',
    };
  }
  if (count >= 1) {
    return {
      stages,
      totalClues: count,
      chainTier: 1,
      tierLabel: '疑窦初生 · 尚在摸索',
      verdictText:
        '你已察觉坊市残烬速成丹、青州山瘴或飞升古碑间暗藏奇异关联，然而眼下零星线索不足以定论——三千年飞升无归音背后究竟藏着怎样的远方，仍须亲手查证。',
    };
  }
  return {
    stages,
    totalClues: 0,
    chainTier: 0,
    tierLabel: '雾里看花 · 未窥端倪',
    verdictText:
      '坊间虽常传三千年飞升无归音，你尚无半分实证，眼下只须先潜心打磨修为，留心九州山河间的蛛丝马迹。',
  };
}
