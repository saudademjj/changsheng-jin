import { ActId, ContentRegistry, GameState } from './types';
import { getAgeYears } from './time';
import {
  ACT_MAJOR_THREADS,
  getCommittedMajorArcs,
  getInvestigationProgress,
  getRemainingMajorArcSlots,
  isActiveDaoPartner,
  isCompanionDeceased,
  isCompanionHostile,
  isCompanionSealed,
  isMajorArcMissed,
  MAJOR_THREAD_LABELS,
  MAX_MAJOR_ARCS_PER_ACT,
} from './systems';

export interface ActMetaInfo {
  id: ActId;
  order: number;
  shortLabel: string;
  title: string;
  realmGoal: string;
  region: string;
  summary: string;
}

export const ACT_ORDER: ActId[] = ['act1', 'act2', 'act3', 'act4', 'act5', 'act6'];

export const ACT_META: Record<ActId, ActMetaInfo> = {
  act1: {
    id: 'act1',
    order: 1,
    shortLabel: '卷一',
    title: '尘烟初启',
    realmGoal: '引气入体（炼气）',
    region: '青岚界域',
    summary: '十六岁初入青岚烟火，立道心、识故人、攒灵石，踏出问道长生第一步。',
  },
  act2: {
    id: 'act2',
    order: 2,
    shortLabel: '卷二',
    title: '青岚暗潮',
    realmGoal: '叩关筑基（寿240~280载）',
    region: '青岚城 · 青州北麓',
    summary: '炼气四小阶步步沉淀，择两处大局深耕、洞府炼丹筑基，初察星灰异闻。',
  },
  act3: {
    id: 'act3',
    order: 3,
    shortLabel: '卷三',
    title: '九州棋局',
    realmGoal: '凝液结丹（寿480~560载）',
    region: '云岭仙盟 · 青州府',
    summary: '筑基数十载游历九州，周旋仙盟理念之争、百宝商变、杏林问医与古星台秘境。',
  },
  act4: {
    id: 'act4',
    order: 4,
    shortLabel: '卷四',
    title: '沧海问星',
    realmGoal: '碎丹成婴（寿950~1100载）',
    region: '中州赤阳 · 断魂绝渊',
    summary: '金丹百载历经四阶打磨，破商行囤矿之局、访问星遗窟，寻三千年星图真迹。',
  },
  act5: {
    id: 'act5',
    order: 5,
    shortLabel: '卷五',
    title: '星潮将起',
    realmGoal: '化神问道（寿2000载）',
    region: '天柱残峰 · 问道绝巅',
    summary: '元婴百载终见三千年星灰残笺真相，群雄会聚势立誓，迎三百五十载后化神天劫。',
  },
  act6: {
    id: 'act6',
    order: 6,
    shortLabel: '卷六',
    title: '叩天门',
    realmGoal: '定九州与星海新纪',
    region: '九霄天门之下',
    summary: '万丈白玉古天门星辉洞开，以数百年慢修因果替九州与沧溟星海落笔终局。',
  },
};

export interface MajorArcStatusItem {
  threadId: string;
  label: string;
  status: 'completed' | 'in_progress' | 'missed' | 'available';
}

export interface ActProgressSnapshot {
  actMeta: ActMetaInfo;
  actOrder: number;
  totalActs: number;
  breakthroughUnlocked: boolean;
  breakthroughGoalLabel: string;
  breakthroughProgressText: string;
  hasMajorSlotLimit: boolean;
  majorSlotsUsed: number;
  majorSlotsTotal: number;
  majorSlotsRemaining: number;
  majorArcs: MajorArcStatusItem[];
}

export function getActProgressSnapshot(
  state: GameState,
  tianjiInsight = true
): ActProgressSnapshot {
  const actMeta = ACT_META[state.act];
  const actThreads = ACT_MAJOR_THREADS[state.act];
  const hasMajorSlotLimit = Boolean(actThreads);
  const committed = getCommittedMajorArcs(state, state.act);
  const majorSlotsRemaining = getRemainingMajorArcSlots(state, state.act);

  let breakthroughUnlocked = false;
  let breakthroughGoalLabel = actMeta.realmGoal;
  let breakthroughProgressText = '';

  if (state.act === 'act1') {
    breakthroughUnlocked =
      state.might >= 18 || state.actBeat >= 2 || Boolean(state.flags.act1_crossroads_done);
    breakthroughGoalLabel = '引气入体（炼气）';
    breakthroughProgressText = breakthroughUnlocked
      ? '破境关口已启，随时可在下方拍板闭关引气入体。'
      : tianjiInsight
      ? `再推进 ${Math.max(1, 2 - state.actBeat)} 步历练、赴听雨茶肆走一遭，或修为达 18（当前 ${state.might}）即可开启破境。`
      : '多在青岚城历练一番、赴听雨茶肆走一遭，或修为火候渐足后即可开启破境。';
  } else if (state.act === 'act2') {
    const act2Done = state.completedThreads.filter((t) =>
      (ACT_MAJOR_THREADS.act2 ?? []).includes(t)
    ).length;
    breakthroughUnlocked =
      state.actBeat >= 3 || state.completedThreads.length >= 2 || state.might >= 38;
    breakthroughGoalLabel = '闭关筑基';
    breakthroughProgressText = breakthroughUnlocked
      ? '筑基关口已启，可先在洞府打磨至炼气圆满、备齐丹药阵盘后再拍板破关。'
      : tianjiInsight
      ? `推进历练至 3 步（${Math.min(state.actBeat, 3)}/3）、了结 2 处大局（${act2Done}/2）或修为达 38（当前 ${state.might}）后开启筑基关口。`
      : '在青岚历练渐深、了结两处大局或于洞府打磨炼气火候圆满后，即可开启筑基关口。';
  } else if (state.act === 'act3') {
    const act3Done = state.completedThreads.filter((id) =>
      id.startsWith('thread_act3_')
    ).length;
    breakthroughUnlocked = state.actBeat >= 3 || act3Done >= 2 || state.might >= 65;
    breakthroughGoalLabel = '凝液结丹';
    breakthroughProgressText = breakthroughUnlocked
      ? '结丹关口已启，可于洞府潜修至筑基圆满并炼丹备药，再择机闭关结丹。'
      : tianjiInsight
      ? `推进历练至 3 步（${Math.min(state.actBeat, 3)}/3）、了结 2 处卷三大局（${act3Done}/2）或修为达 65（当前 ${state.might}）后开启结丹关口。`
      : '历经九州风云、了结两处卷三大局或筑基真元圆满后，即可开启结丹关口。';
  } else if (state.act === 'act4') {
    const act4Done = state.completedThreads.filter((id) =>
      id.startsWith('thread_act4_')
    ).length;
    breakthroughUnlocked = state.actBeat >= 3 || act4Done >= 2 || state.might >= 100;
    breakthroughGoalLabel = '碎丹成婴';
    breakthroughProgressText = breakthroughUnlocked
      ? '雷台关口已启，可先在洞府温养奇物、磨至金丹圆满，再备齐育婴莲登台渡劫。'
      : tianjiInsight
      ? `推进历练至 3 步（${Math.min(state.actBeat, 3)}/3）、了结 2 处卷四大局（${act4Done}/2）或修为达 100（当前 ${state.might}）后开启成婴关口。`
      : '深入中州风云、了结两处卷四大局或金丹火候圆满后，即可开启成婴关口。';
  } else if (state.act === 'act5') {
    const act5Done = state.completedThreads.some((id) =>
      id.startsWith('thread_act5_')
    );
    breakthroughUnlocked = state.actBeat >= 2 || act5Done;
    breakthroughGoalLabel = '化神问道';
    breakthroughProgressText = breakthroughUnlocked
      ? '化神关口已启；建议先历九州群雄会与星夜长谈立誓，于洞府修至元婴圆满再登绝巅。'
      : '参与九州群雄会或星夜立誓，或完成数番筹备后即可开启化神关口。';
  } else {
    breakthroughUnlocked = true;
    breakthroughGoalLabel = '叩问天门';
    breakthroughProgressText = '九霄古天门星辉洞开，眼下即是定鼎九州与沧溟星海新纪之刻。';
  }

  let majorArcs: MajorArcStatusItem[] = [];
  if (actThreads) {
    majorArcs = actThreads.map((tid) => {
      const label = MAJOR_THREAD_LABELS[tid] ?? tid;
      if (state.completedThreads.includes(tid)) {
        return { threadId: tid, label, status: 'completed' };
      }
      if (committed.includes(tid)) {
        return { threadId: tid, label, status: 'in_progress' };
      }
      if (isMajorArcMissed(state, state.act, tid)) {
        return { threadId: tid, label, status: 'missed' };
      }
      return { threadId: tid, label, status: 'available' };
    });
  } else if (state.act === 'act5') {
    majorArcs = [
      {
        threadId: 'thread_act5_summit',
        label: '九州群雄会',
        status: state.flags.act5_summit_done ? 'completed' : 'available',
      },
      {
        threadId: 'thread_act5_eve',
        label: '星夜立誓',
        status: state.flags.act5_eve_done ? 'completed' : 'available',
      },
    ];
  } else if (state.act === 'act1') {
    majorArcs = [
      {
        threadId: 'act1_crossroads',
        label: '听雨茶肆风波',
        status: state.flags.act1_crossroads_done ? 'completed' : 'available',
      },
    ];
  }

  return {
    actMeta,
    actOrder: actMeta.order,
    totalActs: ACT_ORDER.length,
    breakthroughUnlocked,
    breakthroughGoalLabel,
    breakthroughProgressText,
    hasMajorSlotLimit,
    majorSlotsUsed: committed.length,
    majorSlotsTotal: MAX_MAJOR_ARCS_PER_ACT,
    majorSlotsRemaining,
    majorArcs,
  };
}

export interface WorldClimateSnapshot {
  veinPercent: number;
  veinLabel: string;
  skyStatus: string;
  societyStatus: string;
  crisisTone: 'calm' | 'uneasy' | 'tense' | 'critical';
}

export function getWorldClimateSnapshot(state: GameState): WorldClimateSnapshot {
  if (state.act === 'act1') {
    return {
      veinPercent: 56,
      veinLabel: '灵潮缓退（约余五成半）',
      skyStatus: '云海澄明，唯古籍载「长明三千年飞升无归音」。',
      societyStatus: state.flags.act1_heard_blood_pill
        ? '青岚暗市流出廉价残烬丹风声，青州北麓亦有山瘴药荒传闻。'
        : '青岚坊市烟火鼎盛，宗门试剑与百宝商路一如往昔。',
      crisisTone: 'calm',
    };
  }
  if (state.act === 'act2') {
    const plaguePenalty = state.flags.missed_thread_qingzhou_plague ? 4 : 0;
    const vein = 48 - plaguePenalty;
    return {
      veinPercent: vein,
      veinLabel: plaguePenalty > 0 ? '灵潮低缓（约余四成半）' : '灵潮低缓（近五成）',
      skyStatus: '青州北麓偶现星沙飘落，古脉石谷隐有清鸣。',
      societyStatus: state.flags.blood_pill_exposed
        ? '暗市劣质残烬丹案轰动青岚，正统灵丹紧俏，仙盟严查暗坊。'
        : '青云试剑、暗市残烬丹与青州山瘴药荒交织，江湖暗流渐生。',
      crisisTone: 'uneasy',
    };
  }
  if (state.act === 'act3') {
    const vein = state.flags.tianji_portal_destroyed ? 42 : 38;
    return {
      veinPercent: vein,
      veinLabel: vein >= 42 ? '低谷中段（约余四成）' : '低谷中段（近四成）',
      skyStatus: '夜穹偶见细碎银白余烬拂过云海，云岭仙盟正议封脉与拓荒之争。',
      societyStatus: state.flags.xie_reformed_merchant
        ? '青州药材趋紧，百宝斋开仓平价稳住散修与百姓生计。'
        : '灵潮低谷期矿产缩减，天机商行趁势囤积灵矿，各方议论纷纷。',
      crisisTone: 'uneasy',
    };
  }
  if (state.act === 'act4') {
    const vein = 32;
    const knowsVeinCurve =
      state.truthClues.includes('clue_zhantian_remnant') ||
      state.truthClues.includes('clue_mortal_bloodline');
    const societyStatus = state.flags.xie_new_order_founded
      ? '九州通兑公契取代囤矿垄断，七十二重镇商路重归公允兴旺。'
      : state.flags.act4_war_warlord
      ? '赤阳灵矿尽落铁腕霸主之手，九州诸宗既敬且畏。'
      : state.flags.act4_war_truce
      ? '赤阳矿争暂以分矿盟约平息，各家正暗中筹措百年资粮。'
      : '灵潮步入三千年最深低谷，天机商行大举囤矿抬价，中州商战一触即发。';
    return {
      veinPercent: vein,
      veinLabel: '三千年低谷（约余三成）',
      skyStatus: knowsVeinCurve
        ? '夜空星辉渐亮，按问星会历代星图推算，三千年灵潮低谷已近转折回升之期。'
        : '高穹星象流转异常，偶有闪着微光的灰白残笺自云海深处飘落九州。',
      societyStatus,
      crisisTone: 'tense',
    };
  }
  if (state.act === 'act5') {
    const knowsStarTruth =
      state.truthClues.length >= 3 || state.relics.includes('ascension_ledger');
    const summitExposed = knowsStarTruth || state.flags.act5_summit_outcome === 'exposed';
    return {
      veinPercent: 35,
      veinLabel: '潮汐回涌前夜（约三成半）',
      skyStatus: knowsStarTruth
        ? '九霄云海渐显浩瀚星芒，三千年灵潮低谷将尽，飘落的星灰残笺正指引沧溟彼岸。'
        : '九霄云海涌起璀璨星芒，三千年天门星潮大期迫近，九州钟鼓齐鸣。',
      societyStatus: state.flags.act5_summit_done
        ? summitExposed
          ? '天柱峰群雄会落幕，沧溟星海与归书余烬之谜昭告天下，诸修齐议重铸归航古阵或唤醒九州新灵潮。'
          : '天柱峰群雄会落幕，各方老祖聚议天门开启大计，静待绝巅问道者领路。'
        : '九州各大宗门、商盟与问星奇士云集天柱残峰，共迎三千年难遇之天门盛会。',
      crisisTone: 'tense',
    };
  }
  return {
    veinPercent: 40,
    veinLabel: '星潮初涌（四成回升）',
    skyStatus: '万丈白玉古天门于九霄洞开，门外沧溟星海浩瀚灿烂，正候问道者落下最后一笔。',
    societyStatus: '山河静肃，灯火万里，九州修士与凡尘百姓皆仰望云巅，静候新纪开启。',
    crisisTone: 'calm',
  };
}

export interface FactionStandingItem {
  id: string;
  name: string;
  category: string;
  region: string;
  standingLabel: string;
  standingTone: 'muted' | 'neutral' | 'warm' | 'accent' | 'danger' | 'partner';
  powerStatus: string;
  summary: string;
}

export function getFactionStandings(state: GameState): FactionStandingItem[] {
  const actOrder = ACT_META[state.act].order;
  const xieHostile = isCompanionHostile(state, 'xie_wujiu');
  const shenHostile = isCompanionHostile(state, 'shen_qingshuang');
  const suDeceased = isCompanionDeceased(state, 'su_zhiwei');
  const suImmortal = Boolean(state.flags.su_zhiwei_immortal_dao);

  // 1. 青云剑宗（清正温润名门）
  let qyStanding = '素无瓜葛';
  let qyTone: FactionStandingItem['standingTone'] = 'neutral';
  if (state.tags.includes('sect_rebel') || state.flags.qingyun_elders_hostile) {
    qyStanding = '道议分歧';
    qyTone = 'danger';
  } else if (state.flags.betrayed_shen_at_stele) {
    qyStanding = '长老私赏';
    qyTone = 'warm';
  } else if (state.tags.includes('qingyun_outer')) {
    qyStanding = '青云弟子';
    qyTone = 'accent';
  } else if (state.companions.shen_qingshuang.met && !shenHostile) {
    qyStanding = '首座之交';
    qyTone = 'warm';
  }

  const qyPower =
    actOrder <= 2
      ? '青岚清正剑门 · 守望飞升古碑'
      : actOrder === 3
      ? '云岭仙盟柱石 · 拓荒之声渐起'
      : actOrder === 4
      ? '节衣缩食护山门 · 薪火不绝'
      : '群剑聚首天柱峰 · 共迎星潮';

  const qySummary =
    state.tags.includes('sect_rebel') || Boolean(state.flags.qingyun_elders_hostile)
      ? '你与宗门守旧执事理念相左而暂离山门，然剑宗诸多年轻弟子仍敬重你探寻星途的胆魄。'
      : state.tags.includes('qingyun_outer')
      ? '风气清正温润的名门剑宗，护佑青岚百姓数千年；你身着青云道袍，得剑诀传承与同门照拂。'
      : '长明历来最负盛名的清正剑宗，曾出七位化神飞升先贤，禁地古碑记着三千年飞升无归的悬念。';

  // 2. 九州仙盟（守旧控脉派 vs 拓荒寻归派）
  let alStanding = actOrder <= 2 ? '远观大势' : '平辈相交';
  let alTone: FactionStandingItem['standingTone'] = 'neutral';
  if (state.tags.includes('sect_rebel')) {
    alStanding = '拓荒异议';
    alTone = 'danger';
  } else if (state.tags.includes('alliance_envoy')) {
    alStanding = '仙盟客卿';
    alTone = 'accent';
  } else if (state.flags.act3_sect_compromise) {
    alStanding = '折中斡旋';
    alTone = 'warm';
  } else if (state.tags.includes('demonic_sovereign')) {
    alStanding = '霸道独行';
    alTone = 'danger';
  }

  const knowsAllianceDebate =
    state.truthClues.includes('clue_alliance_pact') ||
    Boolean(state.flags.act3_sect_step1) ||
    Boolean(state.flags.act3_sect_conflict) ||
    Boolean(state.flags.act3_sect_compromise) ||
    state.completedThreads.includes('thread_act3_sect');

  const alPower =
    actOrder <= 2
      ? '统御九州宗门 · 维系正道安宁'
      : actOrder === 3
      ? knowsAllianceDebate
        ? '守旧封脉与拓荒寻归两派激辩'
        : '云岭议事频仍 · 统筹九州灵矿'
      : actOrder === 4
      ? '调停赤阳商争 · 守护各州灵脉'
      : state.flags.act5_summit_done
      ? '群雄会共识初成 · 齐望星海'
      : '天柱峰广邀九州群修共议天门';

  const alSummary = state.truthClues.includes('clue_alliance_pact')
    ? '三大宗门结成的九州正道盟府；玄霄长老一派忧心灵潮低谷主张谨慎封脉，沈清霜一派则力主查清古天门真相、重通星海归途。'
    : '统领九州各大宗门的盟主机构，维护正道秩序、统筹灵矿分配与护持四方安宁。';

  // 3. 天机商行（低谷囤矿 + 少数执事截留星灰炼劣丹）
  let tjStanding = '暗中观望';
  let tjTone: FactionStandingItem['standingTone'] = 'neutral';
  if (state.flags.act4_chamber_collapsed) {
    tjStanding = '垄断瓦解';
    tjTone = 'muted';
  } else if (
    state.tags.includes('tianji_nemesis') ||
    state.flags.tianji_chamber_hostile
  ) {
    tjStanding = '商路死敌';
    tjTone = 'danger';
  } else if (state.flags.act4_war_truce) {
    tjStanding = '分矿协定';
    tjTone = 'warm';
  } else if (state.flags.blood_pill_exposed) {
    tjStanding = '暗坊受挫';
    tjTone = 'danger';
  }

  const knowsTianjiPortal =
    state.truthClues.includes('clue_tianji_portal') ||
    Boolean(state.flags.act3_chamber_step1) ||
    Boolean(state.flags.tianji_chamber_hostile) ||
    state.completedThreads.includes('thread_act3_chamber');

  const knowsTianjiDark =
    knowsTianjiPortal ||
    state.truthClues.includes('clue_blood_pill_dust') ||
    Boolean(state.flags.blood_pill_exposed) ||
    Boolean(state.flags.blood_arc_step1) ||
    Boolean(state.flags.act4_chamber_collapsed) ||
    Boolean(state.flags.act4_war_step1);

  const tjPower = state.flags.act4_chamber_collapsed
    ? '囤矿垄断瓦解 · 贪渎执事遭逐'
    : actOrder <= 2
    ? knowsTianjiDark
      ? '趁低谷囤矿 · 少数执事暗售残烬丹'
      : '掌九州灵矿奇珍 · 财势雄厚'
    : actOrder === 3
    ? knowsTianjiPortal
      ? '青州暗港高塔截留星灰残笺牟利'
      : knowsTianjiDark
      ? '收紧青州药路 · 矿账颇有蹊跷'
      : '纵横九州矿丹大行 · 动向莫测'
    : actOrder === 4
    ? Boolean(state.flags.act4_war_step1) || state.completedThreads.includes('thread_act4_war')
      ? '囤积灵矿哄抬丹价 · 与公盟商战'
      : '灵潮低谷之际大肆收拢灵矿财脉'
    : '整顿旧弊 · 随众修观望天门星潮';

  const tjSummary = state.flags.act4_chamber_collapsed
    ? '昔日趁三千年灵潮低谷垄断矿脉的跨州巨商，已在九州公契浪潮下瓦解霸权，贪渎执事私截星灰残笺炼丹的内幕亦公之于众。'
    : state.relics.includes('ascension_ledger')
    ? '财雄势大的跨州巨商，其少数激进执事趁灵潮低谷囤积灵矿，并暗设高塔截留天门飘落的星灰残笺掺入速成丹牟利。'
    : knowsTianjiPortal
    ? '财雄势大的跨州巨商，表面经营矿脉丹药，暗中竟有执事在青州暗港截留异灰私炼劣丹。'
    : knowsTianjiDark
    ? '财雄势大的跨州商行，表面经营矿脉与丹药，暗中似有执事与残烬速成丹及囤矿虚账脱不开干系。'
    : '财雄势大的跨州商行，掌管九州诸多灵矿与珍丹行路，商网广布四海。';

  // 4. 百宝斋（立公契筹建双向星港）
  let bbStanding = '寻常过客';
  let bbTone: FactionStandingItem['standingTone'] = 'neutral';
  if (xieHostile) {
    bbStanding = '商路反目';
    bbTone = 'danger';
  } else if (isActiveDaoPartner(state, 'xie_wujiu')) {
    bbStanding = '总号同契';
    bbTone = 'partner';
  } else if (state.flags.xie_new_order_founded) {
    bbStanding = '公盟共主';
    bbTone = 'accent';
  } else if (state.flags.xie_reformed_merchant) {
    bbStanding = '仁商东家';
    bbTone = 'accent';
  } else if (state.relics.includes('baibao_token')) {
    bbStanding = '玄铁贵宾';
    bbTone = 'warm';
  } else if (state.companions.xie_wujiu.met) {
    bbStanding = '暗楼熟客';
    bbTone = 'warm';
  }

  const bbPower = state.flags.xie_new_order_founded
    ? '颁行九州通兑公契 · 筹建两界星港'
    : state.flags.xie_reformed_merchant
    ? '立仁商公账 · 稳住九州平价药路'
    : actOrder <= 2
    ? '青岚坊市消息与货殖枢纽'
    : '广结各地商帮 · 抗衡囤矿垄断';

  const knowsXieBrother =
    state.truthClues.includes('clue_blood_pill_dust') ||
    state.truthClues.includes('clue_tianji_portal') ||
    Boolean(state.flags.blood_arc_step1) ||
    Boolean(state.flags.act3_chamber_step1) ||
    (state.companions.xie_wujiu.milestoneStage ?? 0) >= 1;

  const bbSummary = state.flags.xie_new_order_founded
    ? '在谢无咎与你联手下颁行九州通兑公契，串联七十二城商帮筹资筑港，志在让九州与星海商路互通。'
    : knowsXieBrother
    ? '谢无咎执掌的精明商号，耳目遍布七十二城茶楼，既懂盈亏分寸，亦暗查兄长追索星灰秘档失踪之谜。'
    : '谢无咎执掌的精明商号，耳目遍布九州茶楼坊市，重利守信，背后却似另有所图。';

  // 5. 问星会（追寻星图与归航古阵）
  const knowsWenxing =
    state.tags.includes('sky_slayer_ally') ||
    state.truthClues.includes('clue_zhantian_remnant') ||
    Boolean(state.flags.act4_zhantian_step1) ||
    state.completedThreads.includes('thread_act4_zhantian');

  const knowsWenxingSeal =
    state.relics.includes('broken_sky_seal') ||
    state.tags.includes('sky_slayer_ally') ||
    state.truthClues.includes('clue_zhantian_remnant');

  let ztStanding = knowsWenxing ? '有所耳闻' : '秘辛未显';
  let ztTone: FactionStandingItem['standingTone'] = knowsWenxing ? 'neutral' : 'muted';
  if (state.tags.includes('sky_slayer_ally')) {
    ztStanding = '问星同盟';
    ztTone = 'accent';
  } else if (state.flags.act4_zhantian_step1 && state.tags.includes('demonic_sovereign')) {
    ztStanding = '各怀筹算';
    ztTone = 'danger';
  } else if (state.truthClues.includes('clue_zhantian_remnant')) {
    ztStanding = '承其星图';
    ztTone = 'warm';
  }

  const ztPower = !knowsWenxing
    ? '隐居绝渊观星 · 坊间偶闻其名'
    : state.tags.includes('sky_slayer_ally')
    ? '四代星图合璧 · 共启归航古阵'
    : '四代薪火观星 · 测绘沧溟航路';

  const ztSummary = !knowsWenxing
    ? '传闻九州隐居着一群痴迷星象与古天门遗迹的奇士，代代观星拾灰，行踪莫测。'
    : knowsWenxingSeal
    ? '长明三千年间四代观星奇士结成的同道，凭师徒薪火还原出沧溟星海航路与灵潮周期，并存有【天门星枢残印】线索。'
    : '长明三千年间四代观星奇士结成的隐世同道，藏身断魂绝渊观星台，潜心测绘星海古图与灵潮规律。';

  // 6. 青州凡尘（杏林·槐阴）
  let mtStanding = '红尘行客';
  let mtTone: FactionStandingItem['standingTone'] = 'neutral';
  if (suImmortal) {
    mtStanding = '青囊同道';
    mtTone = 'partner';
  } else if (state.tags.includes('mortal_keeper')) {
    mtStanding = '红尘守灯人';
    mtTone = 'accent';
  } else if (state.tags.includes('qingzhou_guardian')) {
    mtStanding = '青州恩人';
    mtTone = 'warm';
  } else if (state.tags.includes('demonic_sovereign')) {
    mtStanding = '凡俗敬畏';
    mtTone = 'danger';
  } else if (state.flags.left_qingzhou_coldly) {
    mtStanding = '仙凡疏离';
    mtTone = 'muted';
  }

  const knowsMortalDeep =
    actOrder >= 4 ||
    suDeceased ||
    suImmortal ||
    Boolean(state.flags.su_zhiwei_passed) ||
    Boolean(state.flags.act4_mortal_truth_found);

  const mtPower = suImmortal
    ? '苏知微青囊证道 · 医道长生护佑杏林百载'
    : suDeceased
    ? getAgeYears(state.ageMonths) >= 130
      ? '阿芸一脉承继青州杏林 · 医馆灯火三百载未熄'
      : '阿芸承继青州杏林 · 药庐灯火未熄'
    : state.flags.su_zhiwei_saved_longlife
    ? knowsMortalDeep
      ? '苏知微安康传灯 · 杏林与槐阴相望'
      : '苏知微安康坐诊 · 杏林药炉灯火不熄'
    : actOrder === 1
    ? '青州烟火安宁 · 唯北麓偶传山瘴风声'
    : actOrder === 2
    ? state.completedThreads.includes('thread_qingzhou_plague')
      ? '青州山瘴已清 · 杏林药庐重归安宁'
      : '青州山瘴侵扰 · 凡人药庐奔忙救治'
    : '杏林药庐守灯 · 以《青囊医典》济世惠民';

  const mtSummary = suImmortal
    ? '苏知微凭《青囊医典》与【星海青囊丹】悟透草木生息养气之理，不靠传统灵根而踏上医道长生，百年间让青州杏林荫庇四方。'
    : state.truthClues.includes('clue_mortal_bloodline')
    ? '青州杏林《青囊医典》与槐阴太古灵潮碑遥相呼应，揭示凡尘百草生息正是温润地脉、重唤九州循环新灵潮的根基。'
    : actOrder === 1
    ? '青州城外杏林医馆与散落村镇的凡俗百姓，远离宗门纷争，在岁末烟火里守着柴米与药香。'
    : '青州城外杏林医馆与凡俗百姓虽天生没有灵根，却以一卷医案与满院药香稳住了山脚下的万家灯火。';

  return [
    {
      id: 'qingyun',
      name: '青云剑宗',
      category: '清正名门',
      region: '青岚山麓',
      standingLabel: qyStanding,
      standingTone: qyTone,
      powerStatus: qyPower,
      summary: qySummary,
    },
    {
      id: 'alliance',
      name: '九州仙盟',
      category: '正道盟府',
      region: '云岭 · 天柱峰',
      standingLabel: alStanding,
      standingTone: alTone,
      powerStatus: alPower,
      summary: alSummary,
    },
    {
      id: 'tianji',
      name: '天机商行',
      category: '跨州巨商',
      region: '九州商网 · 赤阳',
      standingLabel: tjStanding,
      standingTone: tjTone,
      powerStatus: tjPower,
      summary: tjSummary,
    },
    {
      id: 'baibao',
      name: '百宝斋',
      category: '仁商盟号',
      region: '青岚 · 青州 · 中州',
      standingLabel: bbStanding,
      standingTone: bbTone,
      powerStatus: bbPower,
      summary: bbSummary,
    },
    {
      id: 'zhantian',
      name: '问星会',
      category: '观星隐士',
      region: '断魂绝渊',
      standingLabel: ztStanding,
      standingTone: ztTone,
      powerStatus: ztPower,
      summary: ztSummary,
    },
    {
      id: 'mortal_realm',
      name: '青州凡尘',
      category: knowsMortalDeep ? '杏林 · 槐阴' : '青州杏林',
      region: knowsMortalDeep ? '青州城外 · 槐阴村' : '青州城外药庐',
      standingLabel: mtStanding,
      standingTone: mtTone,
      powerStatus: mtPower,
      summary: mtSummary,
    },
  ];
}

export interface WorldRegionItem {
  id: string;
  name: string;
  actRange: string;
  status: 'current' | 'visited' | 'upcoming';
  desc: string;
}

export function getWorldRegions(state: GameState): WorldRegionItem[] {
  const order = ACT_META[state.act].order;
  const qzStatus =
    order === 2 || order === 3 ? 'current' : order > 3 ? 'visited' : 'upcoming';
  const ylStatus = order === 3 ? 'current' : order > 3 ? 'visited' : 'upcoming';
  const bfStatus =
    order === 3 || order === 4 ? 'current' : order > 4 ? 'visited' : 'upcoming';
  const zzStatus = order === 4 ? 'current' : order > 4 ? 'visited' : 'upcoming';
  const tzStatus = order >= 5 ? 'current' : 'upcoming';

  const knowsVeinArray =
    state.truthClues.includes('clue_ancient_vein_sigil') ||
    Boolean(state.flags.ancient_vein_disturbed) ||
    state.completedThreads.includes('thread_ancient_vein');
  const knowsHuaiyinStele =
    Boolean(state.flags.act4_mortal_truth_found) ||
    state.truthClues.includes('clue_mortal_bloodline');
  const knowsChangmingHistory = state.truthClues.includes('clue_changming_night');
  const knowsWenxingAbyss =
    state.tags.includes('sky_slayer_ally') ||
    state.truthClues.includes('clue_zhantian_remnant') ||
    Boolean(state.flags.act4_zhantian_step1) ||
    state.completedThreads.includes('thread_act4_zhantian');

  const knowsGateWeakness = state.truthClues.includes('clue_gate_weakness');

  return [
    {
      id: 'qinglan',
      name: '青岚城与断剑松林',
      actRange: '卷一 ~ 卷二',
      status: order <= 2 ? 'current' : 'visited',
      desc: '青州北境边城，散修云集，青云剑宗山门、南市灵肆与百宝暗楼皆聚于此。',
    },
    {
      id: 'qingzhou',
      name: order >= 2 ? '青州府 · 杏林与北麓古脉' : '青州府 · 杏林药市',
      actRange: '卷二 ~ 卷四',
      status: qzStatus,
      desc:
        qzStatus === 'upcoming'
          ? '青岚以南重镇，药市繁盛、凡俗安居，近来坊间偶传城外起了怪异山瘴。'
          : knowsVeinArray && knowsHuaiyinStele
          ? '温润烟火之地；城外杏林药庐、北麓上古接引古阵与槐阴灵潮古碑皆藏于此域。'
          : knowsHuaiyinStele
          ? '温润烟火之地；城外杏林药庐与槐阴灵潮古碑皆藏于此域，守着人间百草生机。'
          : knowsVeinArray
          ? '药香四溢的青州重镇；城外杏林药庐与北麓上古接引古阵皆藏于此域。'
          : '药香四溢的青州重镇；城外杏林药庐与北麓灵脉山谷皆属此域，山中似另藏古迹。',
    },
    {
      id: 'yunling',
      name: '云州 · 云岭仙盟总坛',
      actRange: '卷三',
      status: ylStatus,
      desc:
        ylStatus === 'upcoming'
          ? '高悬云州云海之上的正道总坛，三大宗门定期共议九州灵矿与仙途盛典。'
          : '云州云海之上三大宗门共议灵潮低谷对策与星海拓荒之议的圣地，秘阁高悬绝顶。',
    },
    {
      id: 'battlefield',
      name: knowsWenxingAbyss ? '玄州界 · 长明古星台与断魂绝渊' : '玄州界 · 长明古星台旧址',
      actRange: '卷三 ~ 卷四',
      status: bfStatus,
      desc:
        bfStatus === 'upcoming'
          ? '三千年前初代先贤启程远航留下的古地，星气氤氲，寻常低阶修士难窥其全貌。'
          : knowsChangmingHistory && knowsWenxingAbyss
          ? '三千年前初代真仙推开古天门远赴沧溟星海之所；荒泽孕育养魂古木，绝渊深处藏有问星会四代星图遗窟。'
          : knowsChangmingHistory
          ? '三千年前初代真仙推开古天门远赴沧溟星海之所；古台残碑遍野，深处传说孕育养魂古木。'
          : knowsWenxingAbyss
          ? '三千年前古星台旧址与断魂绝渊所在，绝渊深处隐居着四代观星测绘的问星会遗脉。'
          : '三千年前古星台荒原，云雾缭绕、残碑林立，深处传说藏有养魂奇材与观星秘窟。',
    },
    {
      id: 'zhongzhou',
      name: '中州三十六大城与赤阳灵矿',
      actRange: '卷四',
      status: zzStatus,
      desc:
        zzStatus === 'upcoming'
          ? '九州腹地商旅与大宗灵矿荟萃之所，中州三十六大城辐射九州七十二重镇，财脉交错。'
          : '九州腹地灵矿与中州三十六大城财脉所在，辐射九州七十二重镇，乃公契破垄断的主舞台。',
    },
    {
      id: 'jiuzhou_outer',
      name: '幽沧炎澜灵诸州 · 九州外域',
      actRange: '卷一 ~ 卷六',
      status: order >= 5 ? 'current' : order >= 3 ? 'visited' : 'upcoming',
      desc: '除中州、青州及云州外，北境幽州雪原多山海灵兽，东临沧州瀚海，南接炎州火脉及澜州水镇，西连玄州古台与灵州药谷，合构九州七十二重镇山河版图。',
    },
    {
      id: 'tianzhu',
      name: '天柱残峰与问道绝巅',
      actRange: '卷五 ~ 卷六',
      status: tzStatus,
      desc:
        tzStatus === 'upcoming'
          ? '传说中离九霄古天门最近的上古圣峰，历代化神大能皆往此地问道启程。'
          : knowsGateWeakness
          ? '直面九霄古天门的绝顶圣地；九州九座接引古阵与【天门星枢残印】合鸣，即可重启沉睡三千年的归航星阵、迎远行前辈归家。'
          : '直面九霄星辉古天门的绝顶圣地，九州群雄会与叩问三千年星途的终极舞台。',
    },
  ];
}

export interface RealmTierItem {
  id: string;
  name: string;
  lifespanText: string;
  status: 'passed' | 'current' | 'next' | 'future';
  desc: string;
}

export function getRealmLadder(
  state: GameState,
  registry: ContentRegistry
): RealmTierItem[] {
  const curOrder = registry.realms[state.realm]?.order ?? 0;
  const tiers: Array<{
    id: string;
    name: string;
    lifespanText: string;
    minOrder: number;
    maxOrder: number;
    desc: string;
  }> = [
    {
      id: 'mortal',
      name: '凡胎肉身',
      lifespanText: '寿 80 载',
      minOrder: 0,
      maxOrder: 0,
      desc: '未开灵窍，寒暑易老。',
    },
    {
      id: 'qi',
      name: '炼气期（初→圆满）',
      lifespanText: '寿 115~135 载',
      minOrder: 1,
      maxOrder: 4,
      desc: '初引清气入脉，历经四阶打磨，立足坊市与宗门外门。',
    },
    {
      id: 'foundation',
      name: '筑基期（初→圆满）',
      lifespanText: '寿 240~280 载',
      minOrder: 5,
      maxOrder: 8,
      desc: '气化灵液，神识外放十里，御剑游历九州数十载春秋。',
    },
    {
      id: 'golden_core',
      name: '金丹期（初→圆满）',
      lifespanText: '寿 480~560 载',
      minOrder: 9,
      maxOrder: 12,
      desc: '灵液凝丹，神识覆及百里，历经百年四阶沉淀，足镇一州风云。',
    },
    {
      id: 'nascent_soul',
      name: '元婴期（初→圆满）',
      lifespanText: '寿 950~1100 载',
      minOrder: 13,
      maxOrder: 16,
      desc: '碎丹成婴，神识笼罩五百里，纵览数百年山河潮汐，堪当一脉老祖。',
    },
    {
      id: 'deity_transform',
      name: '化神问道',
      lifespanText: '寿 2000 载',
      minOrder: 17,
      maxOrder: 17,
      desc: '神魂合道，神识横绝千里，历经三百五十载以上修行终临九霄古天门。',
    },
  ];

  let seenCurrent = false;
  return tiers.map((t) => {
    let status: RealmTierItem['status'];
    if (curOrder > t.maxOrder) {
      status = 'passed';
    } else if (curOrder >= t.minOrder && curOrder <= t.maxOrder) {
      status = 'current';
      seenCurrent = true;
    } else if (seenCurrent) {
      status = 'next';
      seenCurrent = false;
    } else {
      status = 'future';
    }
    return {
      id: t.id,
      name: t.name,
      lifespanText: t.lifespanText,
      status,
      desc: t.desc,
    };
  });
}

export interface ActTransitionEcho {
  actBanner: string;
  title: string;
  bullets: string[];
}

const OPENING_SCENES = new Set([
  'act2_opening_qingyun',
  'act2_opening_darkmarket',
  'act2_opening_wanderer',
  'act3_opening',
  'act4_opening',
  'act5_opening',
  'act6_sky_gate',
]);

export function getActTransitionEcho(
  state: GameState,
  sceneId: string,
  registry: ContentRegistry
): ActTransitionEcho | null {
  if (!OPENING_SCENES.has(sceneId)) return null;

  const bullets: string[] = [];

  if (sceneId.startsWith('act2_opening_')) {
    const pathText = state.tags.includes('qingyun_outer')
      ? '你拜入【青云剑宗】外门，得宗门剑令与名门照拂，也初闻飞升古碑三千年无归的旧事。'
      : state.tags.includes('dark_market_broker')
      ? '你以【暗市客卿】身份扎根青岚暗巷，借百宝斋耳目追查暗市残烬速成丹的来路。'
      : '你择【红尘散修】之路自在南行，不受宗门拘束，亲探青州山瘴与北麓古脉。';
    bullets.push(pathText);
    bullets.push('本卷目标：可随时在「洞府」潜修打磨炼气四阶、开炉炼丹，并于两席大局间筹备筑基。');
    return {
      actBanner: '卷二启幕 · 前尘落定',
      title: '炼气初成，青岚新途已开',
      bullets,
    };
  }

  if (sceneId === 'act3_opening') {
    const gradeLabel =
      state.flags.foundation_grade === 'sword_ancient'
        ? '铸就【太古剑基】，身负越阶剑道锋芒。'
        : state.flags.foundation_grade === 'flawless'
        ? '铸就【无瑕正统道基】，根基浑厚稳健。'
        : state.flags.foundation_grade === 'merchant_vein'
        ? '以阵道财脉铸就【地脉道基】，气海绵长。'
        : state.flags.foundation_grade === 'blood_demon'
        ? '借残烬险丹强铸【霸道道基】，战力悍厉却须留意温养心境。'
        : '历经磨砺铸成筑基道种，正式游历九州数十载春秋。';
    bullets.push(`破境底蕴：${gradeLabel}`);

    if (state.companions.su_zhiwei.met && isCompanionDeceased(state, 'su_zhiwei')) {
      bullets.push('青州余波：凡尘岁月无情，青州杏林故人已安然辞世，唯有旧药庐与《青囊医典》尚存。');
    } else if (state.flags.su_zhiwei_saved_longlife && !isCompanionDeceased(state, 'su_zhiwei')) {
      bullets.push(
        state.relics.includes('star_qingnang_pill')
          ? '青州余波：你曾以【九转延寿露】护住苏知微生机，如今杏林灯火安康；囊中已备【星海青囊丹】，重返青州杏林即可助她另辟医道长生。'
          : '青州余波：你曾以【九转延寿露】护住苏知微生机，如今杏林灯火安康；若于洞府炼得【星海青囊丹】，更可助她另辟医道长生之机。'
      );
    } else if (state.companions.su_zhiwei.met) {
      bullets.push(
        getAgeYears(state.ageMonths) >= 50
          ? '青州余波：凡尘岁月悠悠，未曾延寿的杏林故人已渐生华发。'
          : '青州余波：筑基两百余载寿数已悄然拉开仙凡步调，青州药庐的桂花茶仍替你温着。'
      );
    }
    if (state.flags.blood_pill_exposed) {
      bullets.push('坊市余波：青岚劣质残烬丹黑幕被你当众掀开，天机商行激进执事已将你视作眼中钉。');
    }
    const missedAct2 = (ACT_MAJOR_THREADS.act2 ?? []).filter((t) =>
      Boolean(state.flags[`missed_${t}`])
    );
    if (missedAct2.length > 0) {
      bullets.push(
        `未及插手：卷二未亲历的【${missedAct2
          .map((t) => MAJOR_THREAD_LABELS[t] ?? t)
          .join('、')}】已随世局自行演进，改写了今朝九州风声。`
      );
    }
    return {
      actBanner: '卷三启幕 · 筑基前尘余波',
      title: '筑基游九州，六方风云渐起',
      bullets,
    };
  }

  if (sceneId === 'act4_opening') {
    const coreLabel =
      state.flags.core_grade === 'sword_core'
        ? '凝成【太古剑意金丹】，锋芒足可逆伐高阶。'
        : state.flags.core_grade === 'flawless'
        ? '凝成【九纹无瑕金丹】，五百载大道根基无缺。'
        : state.flags.core_grade === 'vein_core'
        ? '借九州灵脉凝成【地脉金丹】，底气充盈。'
        : state.flags.core_grade === 'blood_demon'
        ? '强炼【玄渊霸丹】，威名震动九州。'
        : '熬破金丹天堑，从此坐拥近五百载春秋。';
    bullets.push(`金丹道果：${coreLabel}`);

    if (state.tags.includes('sect_rebel')) {
      bullets.push('仙盟局势：云岭大议公开力主拓荒星海后，你与守旧长老分道扬镳，却深得年轻剑修钦佩。');
    } else if (state.tags.includes('alliance_envoy')) {
      bullets.push('仙盟局势：你身佩【仙盟客卿】印通行各宗，居中调停守旧与拓荒两派之争。');
    }
    if (state.flags.xie_reformed_merchant) {
      bullets.push('商海局势：百宝总账堂公审后，谢无咎焚毁旧苛契改立仁商，与天机囤矿势力正面交锋。');
    }
    if (state.flags.su_zhiwei_immortal_dao) {
      bullets.push('青囊同行：苏知微已借【星海青囊丹】悟透草木生息之理，踏上独一无二的医道长生，百年间与你共赏山河。');
    } else if (isCompanionDeceased(state, 'su_zhiwei') && state.companions.su_zhiwei.met) {
      bullets.push('故人追思：苏知微已安然辞世，徒弟阿芸接过青州药庐与《青囊医典》，杏林暖灯薪火相传。');
    }
    const missedAct3 = (ACT_MAJOR_THREADS.act3 ?? []).filter((t) =>
      Boolean(state.flags[`missed_${t}`])
    );
    if (missedAct3.length > 0) {
      bullets.push(
        `未及插手：卷三错过的【${missedAct3
          .map((t) => MAJOR_THREAD_LABELS[t] ?? t)
          .join('、')}】余波正汇入中州百年风云。`
      );
    }
    return {
      actBanner: '卷四启幕 · 百载金丹回响',
      title: '金丹问中州，寻星图破囤矿',
      bullets,
    };
  }

  if (sceneId === 'act5_opening') {
    const inv = getInvestigationProgress(state, registry);
    bullets.push(`九州秘闻：已集得 ${inv.totalClues} / 12 卷实证（${inv.tierLabel}）。`);
    if (state.tags.includes('sky_slayer_ally')) {
      bullets.push('绝渊同盟：你已承继问星会四代星图遗志，成为重铸归航古阵、迎远行前辈归家的领路人。');
    }
    if (state.flags.xie_new_order_founded) {
      bullets.push('商道新序：九州通兑公契击溃了囤矿垄断，七十二重镇民心所向，正筹建两界通商星港。');
    } else if (state.flags.act4_war_warlord) {
      bullets.push('铁腕定局：赤阳灵矿尽归你掌中，九州诸宗对你既敬且畏。');
    }
    if (state.tags.includes('cangming_reborn')) {
      bullets.push(
        isCompanionHostile(state, 'cang_ming')
          ? '太古故敌：苍溟虽已于寒渊雷夜重塑真身，昔年心结却已决裂，天门之下恐难同舟。'
          : '太古故友：苍溟已于寒渊雷夜重塑真身，摩拳擦掌等着打通星路去寻三千年前的老友叙旧。'
      );
    } else if (isCompanionSealed(state, 'cang_ming')) {
      bullets.push('断玉归寂：焦黑断玉已永沉荒泽，再无古剑低语。');
    }
    const suAutoPassedInAct5 =
      !state.flags.su_zhiwei_immortal_dao &&
      getAgeYears(state.ageMonths) >= 135 &&
      Boolean(state.flags.su_zhiwei_saved_longlife) &&
      !state.flags.act4_mortal_truth_found;
    if (
      state.companions.su_zhiwei.met &&
      !state.flags.su_zhiwei_immortal_dao &&
      state.daoPartnerId !== 'su_zhiwei' &&
      (Boolean(state.flags.su_auto_passed_act5_opening) ||
        (suAutoPassedInAct5 &&
          !state.flags.su_zhiwei_passed &&
          !state.companions.su_zhiwei.deceased))
    ) {
      bullets.push('故人追思：闭关岁月漫长，苏知微已于槐阴药庐安然辞世，《青囊医典》由阿芸一脉传灯三百年。');
    }
    if (
      state.daoPartnerId &&
      (isCompanionDeceased(state, state.daoPartnerId) ||
        (state.daoPartnerId === 'su_zhiwei' && suAutoPassedInAct5) ||
        isActiveDaoPartner(state, state.daoPartnerId))
    ) {
      const pName = registry.companions[state.daoPartnerId].name;
      const isPartnerDead =
        isCompanionDeceased(state, state.daoPartnerId) ||
        (state.daoPartnerId === 'su_zhiwei' && suAutoPassedInAct5);
      bullets.push(
        isPartnerDead
          ? `此生道侣：故去道侣【${pName}】的遗灯长明心底。`
          : state.daoPartnerId === 'su_zhiwei' && state.flags.su_zhiwei_immortal_dao
          ? `此生道侣：医道长生道侣【${pName}】历数百年仍容颜温润，陪你共赴天柱绝巅。`
          : state.daoPartnerId === 'su_zhiwei'
          ? `此生道侣：凡尘道侣【${pName}】仍守青州药庐一灯，与你遥隔山河、心念相系。`
          : `此生道侣：你与【${pName}】已定唯一道侣之契，共迎三千年天门星潮。`
      );
    }
    return {
      actBanner: '卷五启幕 · 元婴见星海',
      title: '数百年修行将圆，星潮大期将至',
      bullets,
    };
  }

  // act6_sky_gate
  const inv = getInvestigationProgress(state, registry);
  bullets.push(`此世秘闻：共集 ${inv.totalClues} / 12 卷实证（${inv.tierLabel}）。`);
  const vowMap: Record<string, string> = {
    bonded: '星夜立下【与挚友同心重启归航星阵】之誓。',
    solo: '星夜立下【孤舟独渡沧溟星海】之誓。',
    mortal: '星夜立下【重唤九州循环灵潮 · 守万家灯火】之愿。',
    severed: '孤峰之上断尽牵挂，唯余孤剑问道星海。',
  };
  if (typeof state.flags.act5_final_vow === 'string' && vowMap[state.flags.act5_final_vow]) {
    bullets.push(vowMap[state.flags.act5_final_vow]);
  }
  if (
    state.daoPartnerId &&
    (isCompanionDeceased(state, state.daoPartnerId) ||
      isActiveDaoPartner(state, state.daoPartnerId))
  ) {
    const pName = registry.companions[state.daoPartnerId].name;
    bullets.push(
      isCompanionDeceased(state, state.daoPartnerId)
        ? `道侣印记：怀揣故去道侣【${pName}】留下的杏林灯火，直面九霄星辉。`
        : state.daoPartnerId === 'su_zhiwei' && state.flags.su_zhiwei_immortal_dao
        ? `道侣同行：医道长生道侣【${pName}】挽着你的手并肩立于云巅，共赏三千年古天门星辉。`
        : state.daoPartnerId === 'su_zhiwei'
        ? `道侣寄望：怀揣青州道侣【${pName}】留下的药庐暖灯与温茶嘱托，孤峰迎向九霄星辉。`
        : state.daoPartnerId === 'cang_ming' && !state.tags.includes('cangming_reborn')
        ? `道侣同行：此生唯一道侣【${pName}】以断玉剑识随侍剑侧，共迎九霄天门。`
        : `道侣同行：此生唯一道侣【${pName}】已与你并肩迎向古天门星海。`
    );
  }
  return {
    actBanner: '卷六终幕 · 数百年因果汇流',
    title: '化神问道已成，古天门就在眼前',
    bullets,
  };
}
