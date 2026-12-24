import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../../content';
import {
  advanceChoice,
  applyEffect,
  commitTransition,
  createInitialState,
  getResolvedChoices,
  SCHEMA_VERSION,
} from '../scheduler';
import {
  buildChronicleTimeline,
  CULTIVATION_METHOD_LIST,
  evaluateTribulationResult,
  formatChroniclePlainText,
  getTribulationStabilityPhrase,
  getUnlockedEmbers,
  PAST_LIFE_EMBER_LIST,
} from '../cultivation';
import {
  getCaveRelicNurtureStatuses,
  getCaveRetreatOptions,
  getMethodAdvancementPlan,
  getMinorBreakthroughPlan,
  isCaveClosed,
  performCaveAdvanceMethod,
  performCaveAlchemy,
  performCavePickLegacyMethod,
} from '../cave';
import {
  buyMarketGood,
  getRelicOfferPrice,
  sellMarketGood,
} from '../economy';
import {
  getCompanionStatusBadge,
  getOvermatchProfile,
  isSuZhiweiDeceased,
} from '../systems';
import { isSuAct4FarewellStage, isSuAct5SeniorStage } from '../sanctuary';
import {
  exportSaveJson,
  importSaveJson,
  validateAndNormalizeState,
} from '../storage';
import {
  GameState,
  MetaArchive,
  PlayerProfile,
} from '../types';
import { CavePanel } from '../../ui/CavePanel';
import { DrawerPanels } from '../../ui/DrawerPanels';
import { EndingView } from '../../ui/EndingView';
import { OpeningWizard } from '../../ui/OpeningWizard';
import { ReaderView } from '../../ui/ReaderView';

function makeProfile(overrides?: Partial<PlayerProfile>): PlayerProfile {
  return {
    name: '陆云归',
    gender: 'male',
    honorific: '公子',
    originId: 'herbalist',
    openingEventIds: ['ev_charred_jade', 'ev_qingzhou_vow'],
    daoHeartId: 'seek_truth',
    ...overrides,
  };
}

function makeEmptyMeta(overrides?: Partial<MetaArchive>): MetaArchive {
  return {
    schemaVersion: SCHEMA_VERSION,
    totalRuns: 0,
    unlockedEndings: [],
    unlockedTruthClues: [],
    seenRelics: [],
    seenTags: [],
    companionBestStance: {},
    metCompanions: [],
    ...overrides,
  };
}

function playStep(state: GameState, choiceId: string) {
  const afterChoice = advanceChoice(state, choiceId, CONTENT_REGISTRY).state;
  const afterCommit = afterChoice.pendingTransition
    ? commitTransition(afterChoice, CONTENT_REGISTRY).state
    : afterChoice;
  return { afterChoice, afterCommit };
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

describe('《长生烬》v2.5「问道渡劫版」专项验证', () => {
  it('1. 5 部终身本命功法创建、旧档一次补选与洞府四重参悟联动闭环', () => {
    expect(CULTIVATION_METHOD_LIST).toHaveLength(5);

    // 未传 cultivationMethodId 时兼容旧基线且标记 legacyPendingPick
    const legacyBase = createInitialState(makeProfile(), CONTENT_REGISTRY);
    expect(legacyBase.cultivation?.methodId).toBeUndefined();
    expect(legacyBase.cultivation?.legacyPendingPick).toBe(true);
    expect(legacyBase.lifespanYears).toBe(80);

    // 旧档在洞府一次性补选《太古藏息诀》后锁定且不可改选
    const qiLegacy: GameState = {
      ...legacyBase,
      act: 'act2',
      realm: 'qi_early',
      lifespanYears: 115,
    };
    const pick1 = performCavePickLegacyMethod(qiLegacy, 'ancient_hide', CONTENT_REGISTRY);
    expect(pick1.ok).toBe(true);
    expect(pick1.state.cultivation?.methodId).toBe('ancient_hide');
    expect(pick1.state.cultivation?.legacyPendingPick).toBe(false);
    expect(pick1.state.lifespanYears).toBe(121);
    const pick2 = performCavePickLegacyMethod(pick1.state, 'qingyun_sword', CONTENT_REGISTRY);
    expect(pick2.ok).toBe(false);

    // 《青云御剑诀》：闭关修为加成 + 越阶战力 + 升重至四重
    const swordInit = createInitialState(
      makeProfile({ cultivationMethodId: 'qingyun_sword' }),
      CONTENT_REGISTRY
    );
    expect(swordInit.cultivation?.methodId).toBe('qingyun_sword');
    expect(swordInit.cultivation?.stage).toBe(1);
    expect(
      getOvermatchProfile(swordInit).powerSources.some((s) => s.includes('青云御剑诀'))
    ).toBe(true);

    const swordQi: GameState = {
      ...swordInit,
      act: 'act2',
      realm: 'qi_early',
      lifespanYears: 115,
      spiritStones: 500,
    };
    const noMethodQi: GameState = { ...qiLegacy, spiritStones: 500 };
    expect(getCaveRetreatOptions(swordQi)[0].mightGain).toBe(
      getCaveRetreatOptions(noMethodQi)[0].mightGain + 2
    );

    // 炼气期不可升至二重，踏入筑基后可参悟升至二重
    expect(getMethodAdvancementPlan(swordQi, CONTENT_REGISTRY)?.ready).toBe(false);
    const swordFound: GameState = {
      ...swordQi,
      act: 'act3',
      realm: 'foundation_early',
      lifespanYears: 240,
      spiritStones: 800,
    };
    const adv2 = performCaveAdvanceMethod(swordFound, CONTENT_REGISTRY);
    expect(adv2.ok).toBe(true);
    expect(adv2.state.cultivation?.stage).toBe(2);

    // 《太古藏息诀》升重额外增寿元
    const hideInit = createInitialState(
      makeProfile({ cultivationMethodId: 'ancient_hide' }),
      CONTENT_REGISTRY
    );
    expect(hideInit.lifespanBonus).toBe(6);
    const hideFound: GameState = {
      ...hideInit,
      act: 'act3',
      realm: 'foundation_early',
      lifespanYears: 246,
      spiritStones: 500,
    };
    const hideAdv2 = performCaveAdvanceMethod(hideFound, CONTENT_REGISTRY);
    expect(hideAdv2.ok).toBe(true);
    expect(hideAdv2.state.lifespanBonus).toBe(14);
    expect(hideAdv2.state.lifespanYears).toBe(254);

    // 《长明观星录》：闭关心境加成 + 降低小阶叩关心境门槛
    const starState: GameState = {
      ...createInitialState(
        makeProfile({ cultivationMethodId: 'changming_star' }),
        CONTENT_REGISTRY
      ),
      act: 'act2',
      realm: 'qi_mid',
      lifespanYears: 120,
      spiritStones: 300,
    };
    expect(getCaveRetreatOptions(starState)[0].mindGain).toBeGreaterThan(
      getCaveRetreatOptions(noMethodQi)[0].mindGain
    );
    expect(getMinorBreakthroughPlan(starState, CONTENT_REGISTRY)!.minMind).toBeLessThan(
      getMinorBreakthroughPlan({ ...noMethodQi, realm: 'qi_mid' }, CONTENT_REGISTRY)!.minMind
    );

    // 《青囊养气经》：炼丹高品与延寿丹额外增寿
    const qingnangState: GameState = {
      ...createInitialState(
        makeProfile({ cultivationMethodId: 'qingnang_breath', originId: 'orphan' }),
        CONTENT_REGISTRY
      ),
      act: 'act3',
      realm: 'foundation_early',
      lifespanYears: 240,
      mind: 30,
      spiritStones: 500,
      market: {
        ...legacyBase.market,
        holdings: {
          qingxin_herb: { qty: 2, avgCost: 40 },
          spirit_marrow_oil: { qty: 2, avgCost: 120 },
        },
      },
    };
    const guyuan = performCaveAlchemy(qingnangState, 'elixir_guyuan', CONTENT_REGISTRY);
    expect(guyuan.ok).toBe(true);
    expect(guyuan.state.lifespanBonus).toBe(7); // 基础 5 + 一重额外 2

    // 《百宝衍脉策》：洞府省灵石 + 奇物折扣 + 仅在盈利卖出时加成（严防同价刷灵石漏洞）
    const baibaoState: GameState = {
      ...createInitialState(
        makeProfile({ cultivationMethodId: 'baibao_vein' }),
        CONTENT_REGISTRY
      ),
      act: 'act2',
      realm: 'qi_mid',
      lifespanYears: 120,
      spiritStones: 500,
    };
    expect(getCaveRetreatOptions(baibaoState)[1].spiritStonesCost).toBeLessThan(
      getCaveRetreatOptions(noMethodQi)[1].spiritStonesCost
    );
    expect(
      getRelicOfferPrice(200, 'curio', baibaoState, 'broken_gathering_array')
    ).toBeLessThan(
      getRelicOfferPrice(200, 'curio', noMethodQi, 'broken_gathering_array')
    );

    const herb = CONTENT_REGISTRY.marketGoods.qingxin_herb;
    const bought = buyMarketGood(baibaoState, herb, 2);
    expect(bought.ok).toBe(true);
    const samePriceSold = sellMarketGood(bought.state, herb, 2);
    expect(samePriceSold.ok).toBe(true);
    expect(samePriceSold.state.spiritStones).toBe(baibaoState.spiritStones);

    const higherMarketState: GameState = {
      ...bought.state,
      market: { ...bought.state.market, elixirIndex: 1.8 },
    };
    const profitSold = sellMarketGood(higherMarketState, herb, 2);
    expect(profitSold.ok).toBe(true);
    expect(profitSold.state.spiritStones).toBeGreaterThan(
      sellMarketGood(
        {
          ...higherMarketState,
          profile: { ...higherMarketState.profile, cultivationMethodId: undefined },
          cultivation: { stage: 1, legacyPendingPick: true },
        },
        herb,
        2
      ).state.spiritStones
    );
  });

  it('2. 6 枚多周目「前世余烬」解锁条件、轻传承开局效果与古玉温养减免', () => {
    expect(PAST_LIFE_EMBER_LIST).toHaveLength(6);
    expect(getUnlockedEmbers(makeEmptyMeta())).toHaveLength(0);

    const fullMeta = makeEmptyMeta({
      totalRuns: 5,
      unlockedEndings: [
        'ending_sever_sky_bonded',
        'ending_gilded_realm',
        'ending_mortal_new_era',
        'ending_earth_immortal',
      ],
      unlockedTruthClues: [
        'clue_stele_gap',
        'clue_vein_drain',
        'clue_blood_pill_dust',
        'clue_mortal_blindspot',
        'clue_changming_night',
        'clue_ancient_vein_sigil',
      ],
    });
    expect(getUnlockedEmbers(fullMeta)).toHaveLength(6);

    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const swordEmber = createInitialState(
      makeProfile({ pastLifeEmberId: 'ember_star_sword' }),
      CONTENT_REGISTRY
    );
    expect(swordEmber.might).toBe(base.might + 4);
    expect(getOvermatchProfile(swordEmber).powerSources).toContain('星剑宿痕 (+4)');

    const merchantEmber = createInitialState(
      makeProfile({ pastLifeEmberId: 'ember_merchant_ledger' }),
      CONTENT_REGISTRY
    );
    expect(merchantEmber.spiritStones).toBe(base.spiritStones + 50);

    const apricotEmber = createInitialState(
      makeProfile({ pastLifeEmberId: 'ember_apricot_hearth' }),
      CONTENT_REGISTRY
    );
    expect(apricotEmber.market.holdings.qingxin_herb?.qty).toBe(1);
    expect(apricotEmber.flags.ember_apricot_warmth).toBe(true);

    const yearsEmber = createInitialState(
      makeProfile({ pastLifeEmberId: 'ember_hidden_years' }),
      CONTENT_REGISTRY
    );
    expect(yearsEmber.lifespanBonus).toBe(5);
    expect(yearsEmber.lifespanYears).toBe(85);

    const jadeEmber = createInitialState(
      makeProfile({ pastLifeEmberId: 'ember_ancient_jade' }),
      CONTENT_REGISTRY
    );
    const jadeActive: GameState = {
      ...jadeEmber,
      act: 'act2',
      realm: 'qi_early',
      lifespanYears: 115,
      relics: ['charred_jade_relic'],
      spiritStones: 200,
    };
    const baseActive: GameState = {
      ...base,
      act: 'act2',
      realm: 'qi_early',
      lifespanYears: 115,
      relics: ['charred_jade_relic'],
      spiritStones: 200,
    };
    expect(
      getCaveRelicNurtureStatuses(jadeActive, CONTENT_REGISTRY)[0].spiritStonesCost
    ).toBeLessThan(
      getCaveRelicNurtureStatuses(baseActive, CONTENT_REGISTRY)[0].spiritStonesCost
    );
  });

  it('3. 多阶段互动渡劫状态机、全四大关口流程（含带伤退关）与洞府防分心锁', () => {
    expect(evaluateTribulationResult(88)).toBe('flawless');
    expect(evaluateTribulationResult(64)).toBe('steady');
    expect(evaluateTribulationResult(46)).toBe('scarred');
    expect(evaluateTribulationResult(28)).toBe('retreated');
    expect(evaluateTribulationResult(10)).toBe('fatal');
    expect(getTribulationStabilityPhrase(80).label).not.toMatch(/\d|%/);

    // 筑基 2 阶（本命功法破劫成上品无瑕 + 低稳度可选带伤退关回 act2_hub）
    const baseFound = createInitialState(
      makeProfile({ cultivationMethodId: 'qingyun_sword' }),
      CONTENT_REGISTRY
    );
    const atFoundGate: GameState = {
      ...baseFound,
      act: 'act2',
      realm: 'qi_peak',
      lifespanYears: 135,
      mind: 60,
      might: 60,
      relics: ['foundation_pill'],
      currentSceneId: 'act2_foundation_gate',
    };
    const f1 = playStep(atFoundGate, 'found_pill_orthodox').afterCommit;
    expect(f1.currentSceneId).toBe('act2_heart_demon');
    expect(f1.tribulation?.gate).toBe('foundation');
    expect(isCaveClosed(f1)).toBe(true);

    const f2 = playStep(f1, 'demon_answer_method').afterCommit;
    expect(f2.currentSceneId).toBe('act3_opening');
    expect(f2.realm).toBe('foundation_early');
    expect(f2.tribulation).toBeUndefined();
    expect(f2.breakthroughGrades?.foundation).toBe('flawless');

    const shakyFound: GameState = {
      ...f1,
      tribulation: { gate: 'foundation', step: 2, totalSteps: 2, stability: 35, notes: [] },
    };
    const fRetreat = playStep(shakyFound, 'demon_answer_retreat').afterCommit;
    expect(fRetreat.currentSceneId).toBe('act2_hub');
    expect(fRetreat.tribulation).toBeUndefined();
    expect(fRetreat.breakthroughGrades?.foundation).toBe('retreated');

    // 金丹 3 阶完整渡劫（起势 -> 丹火炼劫 -> 问心定品）
    const atCoreGate: GameState = {
      ...f2,
      act: 'act3',
      realm: 'foundation_peak',
      lifespanYears: 280,
      mind: 100,
      might: 120,
      relics: ['golden_core_elixir'],
      truthClues: ['clue_stele_gap', 'clue_vein_drain', 'clue_blood_pill_dust'],
      currentSceneId: 'act3_golden_core_gate',
    };
    const c1 = playStep(atCoreGate, 'core_orthodox_elixir').afterCommit;
    expect(c1.currentSceneId).toBe('act3_core_trib_2');
    expect(c1.tribulation?.gate).toBe('golden_core');
    const c2 = playStep(c1, 'core_trib2_method').afterCommit;
    expect(c2.currentSceneId).toBe('act3_core_trib_3');
    expect(c2.tribulation?.step).toBe(3);
    const c3 = playStep(c2, 'core_trib3_truth').afterCommit;
    expect(c3.currentSceneId).toBe('act4_opening');
    expect(c3.realm).toBe('golden_core_early');
    expect(c3.breakthroughGrades?.golden_core).toBe('flawless');

    // 元婴 3 阶与化神 3 阶完整渡劫
    const atNascentGate: GameState = {
      ...c3,
      act: 'act4',
      realm: 'golden_core_peak',
      lifespanYears: 560,
      mind: 160,
      might: 200,
      relics: ['nascent_lotus'],
      truthClues: [
        'clue_stele_gap',
        'clue_vein_drain',
        'clue_blood_pill_dust',
        'clue_mortal_blindspot',
        'clue_changming_night',
      ],
      currentSceneId: 'act4_nascent_gate',
    };
    const n1 = playStep(atNascentGate, 'nascent_lotus_path').afterCommit;
    expect(n1.currentSceneId).toBe('act4_nascent_trib_2');
    // 霜莲只护外层，劫象应在根基：须养隙，不宜以剑招强泄
    const n2 = playStep(n1, 'nascent_trib2_mend').afterCommit;
    expect(n2.currentSceneId).toBe('act4_nascent_trib_3');
    const n3 = playStep(n2, 'nascent_trib3_star').afterCommit;
    expect(n3.currentSceneId).toBe('act5_opening');
    expect(n3.realm).toBe('nascent_soul_early');
    expect(n3.breakthroughGrades?.nascent_soul).toBe('flawless');

    const atDeityGate: GameState = {
      ...n3,
      act: 'act5',
      realm: 'nascent_soul_peak',
      lifespanYears: 1100,
      mind: 240,
      might: 280,
      relics: ['nascent_lotus'],
      truthClues: [
        'clue_stele_gap',
        'clue_vein_drain',
        'clue_blood_pill_dust',
        'clue_mortal_blindspot',
        'clue_changming_night',
        'clue_alliance_pact',
        'clue_gate_weakness',
      ],
      currentSceneId: 'act5_deity_breakthrough',
    };
    const d1 = playStep(atDeityGate, 'deity_with_lotus').afterCommit;
    expect(d1.currentSceneId).toBe('act5_deity_trib_2');
    const d2 = playStep(d1, 'deity_trib2_mend').afterCommit;
    expect(d2.currentSceneId).toBe('act5_deity_trib_3');
    const d3 = playStep(d2, 'deity_trib3_star_bridge').afterCommit;
    expect(d3.currentSceneId).toBe('act6_sky_gate');
    expect(d3.realm).toBe('deity_transform');
    expect(d3.breakthroughGrades?.deity_transform).toBe('flawless');
    expect(getOvermatchProfile(d3).powerSources.some((s) => s.includes('无瑕破境道基'))).toBe(
      true
    );
  });

  it('4. 苏知微 135/58/78 岁寿限校准、卷四【青囊证道】专属同行与尺素闭环', () => {
    const base = createInitialState(
      makeProfile({ cultivationMethodId: 'qingnang_breath' }),
      CONTENT_REGISTRY
    );

    // 服露线 135 岁在世、136 岁辞世；卷四告别与雅阁对齐 95..135 岁
    const su135: GameState = {
      ...base,
      act: 'act4',
      realm: 'golden_core_early',
      lifespanYears: 480,
      ageMonths: 135 * 12,
      flags: { su_zhiwei_saved_longlife: true },
      activeThreads: ['thread_act4_mortal'],
      companions: {
        ...base.companions,
        su_zhiwei: { met: true, affection: 80, stance: 'bonded', milestoneStage: 1, stage: 4, chronicle: [] },
      },
    };
    expect(isSuZhiweiDeceased(su135)).toBe(false);
    expect(isSuAct4FarewellStage(su135, 'su_zhiwei')).toBe(true);
    expect(getCompanionStatusBadge(su135, 'su_zhiwei').subLabel).toBeUndefined();
    expect(isSuZhiweiDeceased({ ...su135, ageMonths: 136 * 12 })).toBe(true);
    expect(isSuAct4FarewellStage({ ...su135, ageMonths: 94 * 12 }, 'su_zhiwei')).toBe(false);
    expect(isSuAct5SeniorStage({ ...su135, act: 'act5', ageMonths: 95 * 12 }, 'su_zhiwei')).toBe(true);

    // 沉疴线 58 岁在世、59 岁辞世
    const suFading: GameState = {
      ...base,
      flags: { su_zhiwei_fading: true },
      ageMonths: 58 * 12,
    };
    expect(isSuZhiweiDeceased(suFading)).toBe(false);
    expect(isSuZhiweiDeceased({ ...suFading, ageMonths: 59 * 12 })).toBe(true);

    // 卷四【青囊证道】专属同行节点与高卷尺素
    const immortalAct4Visit: GameState = {
      ...base,
      act: 'act4',
      realm: 'golden_core_early',
      lifespanYears: 480,
      ageMonths: 160 * 12,
      flags: { su_zhiwei_immortal_dao: true },
      tags: [...base.tags, 'su_medical_dao'],
      companions: {
        ...base.companions,
        su_zhiwei: { met: true, affection: 82, stance: 'bonded', stage: 4, chronicle: [], letters: [] },
      },
      currentSceneId: 'act4_companion_visit',
    };
    const visitChoices = getResolvedChoices(
      immortalAct4Visit,
      CONTENT_REGISTRY.scenes.act4_companion_visit,
      CONTENT_REGISTRY
    );
    expect(visitChoices.some((c) => c.id === 'hub4_su_immortal_tea')).toBe(true);
    const enterTea = playStep(immortalAct4Visit, 'hub4_su_immortal_tea').afterCommit;
    expect(enterTea.currentSceneId).toBe('act4_arc_su_immortal_tea');
    const doneTea = playStep(enterTea, 'su_immortal_tea_refine').afterCommit;
    expect(doneTea.flags.act4_su_immortal_tea_done).toBe(true);
    expect(
      doneTea.companions.su_zhiwei.letters?.some((l: { id: string }) => l.id === 'letter_su_star_dew')
    ).toBe(true);
  });

  it('5. v1/v2 -> v3 存档无损迁移、终局「此生编年轴」与 v2.5 UI SSR 验证', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

    // v2 存档无 cultivation 字段 -> 迁至 v3 并保留洞府一次性补选
    const v2Raw = { ...base, schemaVersion: 2, cultivation: undefined };
    const migratedV2 = validateAndNormalizeState(v2Raw, CONTENT_REGISTRY);
    expect(migratedV2).not.toBeNull();
    expect(migratedV2!.schemaVersion).toBe(3);
    expect(migratedV2!.cultivation?.legacyPendingPick).toBe(true);

    // v3 存档导入导出完整保留功法、余烬与渡劫品阶，并过滤污染键
    const v3State = applyEffect(
      createInitialState(
        makeProfile({
          cultivationMethodId: 'changming_star',
          pastLifeEmberId: 'ember_star_chart',
        }),
        CONTENT_REGISTRY
      ),
      {
        tribulationUpdate: {
          recordGrade: { gate: 'foundation', grade: 'flawless' },
        },
      },
      CONTENT_REGISTRY
    ).state;
    const roundTrip = importSaveJson(exportSaveJson(v3State), CONTENT_REGISTRY);
    expect(roundTrip).not.toBeNull();
    expect(roundTrip!.cultivation?.methodId).toBe('changming_star');
    expect(roundTrip!.profile.pastLifeEmberId).toBe('ember_star_chart');
    expect(roundTrip!.breakthroughGrades?.foundation).toBe('flawless');

    // 终局编年轴 & 纯文本导出
    const endedState: GameState = {
      ...v3State,
      act: 'act6',
      realm: 'deity_transform',
      ageMonths: 420 * 12,
      year: 2996 + 420,
      endingId: 'ending_sever_sky_bonded',
      currentSceneId: 'ending_sever_sky_bonded',
    };
    const timeline = buildChronicleTimeline(endedState, CONTENT_REGISTRY);
    expect(timeline.length).toBeGreaterThanOrEqual(2);
    const plain = formatChroniclePlainText(endedState, CONTENT_REGISTRY);
    expect(plain).toContain('《长明观星录》');
    expect(plain).toContain('星图宿忆');
    expect(plain).toContain('筑基破关·上品无瑕');
    expect(plain).toContain('时年');
    expect(plain).not.toContain('享年');
    const fallenPlain = formatChroniclePlainText(
      { ...endedState, endingId: 'ending_fallen_path', currentSceneId: 'ending_fallen_path' },
      CONTENT_REGISTRY
    );
    expect(fallenPlain).toContain('享寿');

    // 非渡劫场景上的残留 tribulation 字段在读档归一化时自动自愈清除
    const healedState = validateAndNormalizeState(
      {
        ...v3State,
        act: 'act3',
        realm: 'foundation_early',
        currentSceneId: 'act3_hub',
        tribulation: { gate: 'golden_core', step: 2, totalSteps: 3, stability: 70, notes: [] },
      },
      CONTENT_REGISTRY
    );
    expect(healedState?.tribulation).toBeUndefined();

    // 零周目万象志「前世余烬」不得剧透终局名
    const zeroMetaHtml = stripTags(
      renderToStaticMarkup(
        React.createElement(DrawerPanels, {
          activeTab: 'meta',
          state: base,
          registry: CONTENT_REGISTRY,
          meta: makeEmptyMeta(),
          checkpoints: [],
          manualSlots: [],
          tianjiInsight: false,
          instantText: true,
          onOpenSanctuary: () => {},
          onOpenCompanions: () => {},
          onUpdateState: () => {},
          onToggleInstantText: () => {},
          onClose: () => {},
          onCreateManualSave: () => {},
          onDeleteManualSave: () => {},
          onLoadSave: () => {},
          onImportState: () => {},
        })
      )
    );
    expect(zeroMetaHtml).toContain('初通任一终局后显余烬线索');
    expect(zeroMetaHtml).not.toContain('双星通长明');
    expect(zeroMetaHtml).not.toContain('玄渊独尊');

    // UI SSR 验证：OpeningWizard / CavePanel(闭关零裸数) / ReaderView(渡劫条) / EndingView(编年轴)
    const noop = () => {};
    const wizardHtml = stripTags(
      renderToStaticMarkup(
        React.createElement(OpeningWizard, {
          registry: CONTENT_REGISTRY,
          meta: makeEmptyMeta({ unlockedEndings: ['ending_sever_sky_bonded'] }),
          onCancel: noop,
          onComplete: noop,
        })
      )
    );
    expect(wizardHtml).toContain('1 / 4');

    const blindCaveHtml = stripTags(
      renderToStaticMarkup(
        React.createElement(CavePanel, {
          state: {
            ...v3State,
            act: 'act3',
            realm: 'foundation_early',
            lifespanYears: 240,
            spiritStones: 300,
          },
          registry: CONTENT_REGISTRY,
          tianjiInsight: false,
          onUpdateState: noop,
        })
      )
    );
    expect(blindCaveHtml).toContain('本命功法');
    expect(blindCaveHtml).toContain('长明观星录');
    expect(blindCaveHtml).not.toMatch(/[+-]\d+/);
    expect(blindCaveHtml).not.toMatch(/\d+\s*%/);

    const tribReaderHtml = stripTags(
      renderToStaticMarkup(
        React.createElement(ReaderView, {
          state: {
            ...v3State,
            act: 'act3',
            realm: 'foundation_peak',
            currentSceneId: 'act3_core_trib_2',
            tribulation: { gate: 'golden_core', step: 2, totalSteps: 3, stability: 72, notes: [] },
          },
          scene: CONTENT_REGISTRY.scenes.act3_core_trib_2,
          registry: CONTENT_REGISTRY,
          tianjiInsight: false,
          instantText: true,
          drawerOpen: false,
          loadNonce: 0,
          onSelectChoice: noop,
          onCommitTransition: noop,
          onUpdateState: noop,
        })
      )
    );
    expect(tribReaderHtml).toContain('金丹渡劫');
    expect(tribReaderHtml).toContain('丹火炼劫');
    expect(tribReaderHtml).toContain('道基安稳');
    expect(tribReaderHtml).not.toContain('72');

    const endingHtml = stripTags(
      renderToStaticMarkup(
        React.createElement(EndingView, {
          state: endedState,
          registry: CONTENT_REGISTRY,
          onRewindSaves: noop,
          onStartNewRun: noop,
          onOpenMeta: noop,
          onGoTitle: noop,
        })
      )
    );
    expect(endingHtml).toContain('此生编年轴');
    expect(endingHtml).toContain('复制长生志');
    expect(endingHtml).toContain('《长明观星录》');
  });
});
