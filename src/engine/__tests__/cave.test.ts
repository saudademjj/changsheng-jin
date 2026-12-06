import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../../content';
import { REALMS } from '../../content/world';
import {
  CAVE_ALCHEMY_RECIPES,
  getCaveAlchemyStatuses,
  getCaveClosedReason,
  getCaveRelicNurtureStatuses,
  getCaveRetreatOptions,
  getMinorBreakthroughPlan,
  hasCaveHighlight,
  isCaveClosed,
  NURTURABLE_RELICS,
  performCaveAlchemy,
  performCaveMinorBreakthrough,
  performCaveNurtureRelic,
  performCaveRetreat,
} from '../cave';
import {
  advanceChoice,
  applyEffect,
  commitTransition,
  createInitialState,
  getResolvedChoices,
  SCHEMA_VERSION,
} from '../scheduler';
import {
  exportSaveJson,
  importSaveJson,
  loadActiveRun,
  STORAGE_KEYS,
  StorageAdapter,
  validateAndNormalizeState,
} from '../storage';
import {
  getMajorRealmGroup,
  getNextMinorRealm,
  getOvermatchProfile,
  isAtMajorRealmPeak,
  isCompanionDeceased,
  isSuZhiweiDeceased,
  REALM_ORDER_LIST,
} from '../systems';
import { getAgeYears, START_YEAR } from '../time';
import { GameState, PlayerProfile, RealmId } from '../types';
import { getRealmLadder } from '../worldview';

function makeProfile(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
  return {
    name: '林长青',
    gender: 'male',
    honorific: '道友',
    originId: 'herbalist',
    openingEventIds: ['ev_charred_jade', 'ev_qingzhou_vow'],
    daoHeartId: 'seek_truth',
    ...overrides,
  };
}

function makeMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function playStep(state: GameState, choiceId: string) {
  const res = advanceChoice(state, choiceId, CONTENT_REGISTRY, () => 0.99);
  const committed = res.state.pendingTransition
    ? commitTransition(res.state, CONTENT_REGISTRY).state
    : res.state;
  return { afterChoice: res.state, afterCommit: committed };
}

describe('v2.0 星海慢修版：18 阶境界阶梯与洞府 / 迁档 / 青囊证道完整测试', () => {
  describe('18 阶慢修境界体系一致性', () => {
    it('REALM_ORDER_LIST 与 REALMS 严格包含全部 18 阶且序位与寿元严格递增', () => {
      expect(REALM_ORDER_LIST).toHaveLength(18);
      const realmKeys = Object.keys(REALMS) as RealmId[];
      expect(realmKeys).toHaveLength(18);
      expect(new Set(realmKeys)).toEqual(new Set(REALM_ORDER_LIST));

      const expectedLifespans = [
        80, 115, 120, 125, 135, 240, 255, 270, 280, 480, 505, 535, 560, 950, 1000, 1050, 1100,
        2000,
      ];

      let prevOrder = -1;
      let prevLifespan = 0;
      REALM_ORDER_LIST.forEach((realmId, idx) => {
        const def = REALMS[realmId];
        expect(def).toBeDefined();
        expect(def.id).toBe(realmId);
        expect(def.order).toBe(idx);
        expect(def.order).toBeGreaterThan(prevOrder);
        expect(def.lifespanYears).toBe(expectedLifespans[idx]);
        expect(def.lifespanYears).toBeGreaterThan(prevLifespan);
        expect(def.name.length).toBeGreaterThan(0);
        expect(def.shortName.length).toBeGreaterThan(0);
        prevOrder = def.order;
        prevLifespan = def.lifespanYears;
      });
    });

    it('小阶推进、大境圆满判定与大境分组映射完全自洽', () => {
      const chains: Array<{ group: ReturnType<typeof getMajorRealmGroup>; tiers: RealmId[] }> = [
        { group: 'qi', tiers: ['qi_early', 'qi_mid', 'qi_late', 'qi_peak'] },
        {
          group: 'foundation',
          tiers: ['foundation_early', 'foundation_mid', 'foundation_late', 'foundation_peak'],
        },
        {
          group: 'golden_core',
          tiers: ['golden_core_early', 'golden_core_mid', 'golden_core_late', 'golden_core_peak'],
        },
        {
          group: 'nascent_soul',
          tiers: [
            'nascent_soul_early',
            'nascent_soul_mid',
            'nascent_soul_late',
            'nascent_soul_peak',
          ],
        },
      ];

      expect(getMajorRealmGroup('mortal')).toBe('mortal');
      expect(getNextMinorRealm('mortal')).toBeNull();
      expect(isAtMajorRealmPeak('mortal')).toBe(false);

      expect(getMajorRealmGroup('deity_transform')).toBe('deity_transform');
      expect(getNextMinorRealm('deity_transform')).toBeNull();
      expect(isAtMajorRealmPeak('deity_transform')).toBe(false);

      for (const { group, tiers } of chains) {
        for (let i = 0; i < tiers.length; i++) {
          const r = tiers[i];
          expect(getMajorRealmGroup(r)).toBe(group);
          if (i < tiers.length - 1) {
            expect(getNextMinorRealm(r)).toBe(tiers[i + 1]);
            expect(isAtMajorRealmPeak(r)).toBe(false);
          } else {
            expect(getNextMinorRealm(r)).toBeNull();
            expect(isAtMajorRealmPeak(r)).toBe(true);
          }
        }
      }

      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
      const gcLadder = getRealmLadder({ ...base, realm: 'golden_core_late' }, CONTENT_REGISTRY);
      expect(gcLadder.find((t) => t.id === 'foundation')?.status).toBe('passed');
      expect(gcLadder.find((t) => t.id === 'golden_core')?.status).toBe('current');
      expect(gcLadder.find((t) => t.id === 'nascent_soul')?.status).toBe('next');

      const nsLadder = getRealmLadder({ ...base, realm: 'nascent_soul_peak' }, CONTENT_REGISTRY);
      expect(nsLadder.find((t) => t.id === 'golden_core')?.status).toBe('passed');
      expect(nsLadder.find((t) => t.id === 'nascent_soul')?.status).toBe('current');
      expect(nsLadder.find((t) => t.id === 'deity_transform')?.status).toBe('next');
    });
  });

  describe('洞府慢修系统（闭关打坐、小阶突破、开炉炼丹、温养法宝）', () => {
    it('洞府开闭门禁与高亮提醒：凡胎/卷六/结局/待翻页时关闭，小阶火候齐备时亮起', () => {
      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

      expect(isCaveClosed(base)).toBe(true);
      expect(getCaveClosedReason(base)).toContain('尚未引气入体');
      expect(getCaveRetreatOptions(base)).toEqual([]);
      expect(hasCaveHighlight(base, CONTENT_REGISTRY)).toBe(false);

      const act6State: GameState = { ...base, act: 'act6', realm: 'deity_transform' };
      expect(isCaveClosed(act6State)).toBe(true);
      expect(getCaveClosedReason(act6State)).toContain('古天门洞开在即');

      const endedState: GameState = {
        ...base,
        act: 'act3',
        realm: 'foundation_early',
        endingId: 'ending_lifespan',
      };
      expect(isCaveClosed(endedState)).toBe(true);
      expect(getCaveClosedReason(endedState)).toContain('此世因果已定');

      const pendingState: GameState = {
        ...base,
        act: 'act2',
        realm: 'qi_early',
        pendingTransition: {
          chosenLabel: '测试',
          originParagraphs: [],
          paragraphs: ['余韵'],
          continueLabel: '继续',
          nextSceneId: 'act2_hub',
          notices: [],
        },
      };
      expect(isCaveClosed(pendingState)).toBe(true);
      expect(getCaveClosedReason(pendingState)).toContain('剧情余韵待展');

      const readyQi: GameState = {
        ...base,
        act: 'act2',
        realm: 'qi_early',
        lifespanYears: 115,
        might: 30,
        mind: 25,
        spiritStones: 50,
        cultivation: { methodId: 'qingyun_sword', stage: 1 },
      };
      expect(isCaveClosed(readyQi)).toBe(false);
      expect(hasCaveHighlight(readyQi, CONTENT_REGISTRY)).toBe(true);
      expect(hasCaveHighlight({ ...readyQi, might: 10 }, CONTENT_REGISTRY)).toBe(false);
    });

    it('闭关打坐：正确推进流年、增进修为心境、扣除灵石、阵盘加成、本卷上限与余寿防坐化安全锁', () => {
      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
      const startState: GameState = {
        ...base,
        act: 'act2',
        realm: 'qi_mid',
        lifespanYears: 120,
        ageMonths: 20 * 12,
        year: START_YEAR + 4,
        might: 20,
        mind: 18,
        spiritStones: 100,
        relics: [],
      };

      // 无阵盘时炼气中闭关：24 月，耗 20 灵石，+10 修为 / +7 心境
      const optsNoArray = getCaveRetreatOptions(startState);
      const medNoArray = optsNoArray.find((o) => o.id === 'medium');
      expect(medNoArray).toMatchObject({
        timeMonths: 24,
        mightGain: 10,
        mindGain: 7,
        spiritStonesCost: 20,
        maxPerAct: 2,
        usedInAct: 0,
        locked: false,
      });

      // 持有【残缺聚灵阵盘】修为额外 +2
      const withArray: GameState = {
        ...startState,
        relics: ['broken_gathering_array'],
      };
      const medWithArray = getCaveRetreatOptions(withArray).find((o) => o.id === 'medium');
      expect(medWithArray?.mightGain).toBe(12);

      const r1 = performCaveRetreat(withArray, 'medium');
      expect(r1.ok).toBe(true);
      // 不修改原状态
      expect(withArray.ageMonths).toBe(20 * 12);
      expect(withArray.spiritStones).toBe(100);
      expect(r1.state.ageMonths).toBe(22 * 12);
      expect(r1.state.year).toBe(START_YEAR + 6);
      expect(r1.state.spiritStones).toBe(80);
      expect(r1.state.might).toBe(32);
      expect(r1.state.mind).toBe(25);
      expect(r1.state.cave.retreatCount).toBe(1);
      expect(r1.state.cave.totalRetreatMonths).toBe(24);
      expect(r1.state.actionUses['act2:cave_retreat_medium']).toBe(1);
      expect(r1.paragraphs.join('\n')).toContain('残缺聚灵阵盘');
      expect(r1.state.historyLog.at(-1)?.title).toBe('洞府静修');

      // 第二次后达本卷上限 (2/2)，第三次应锁定拒绝
      const r2 = performCaveRetreat(r1.state, 'medium');
      expect(r2.ok).toBe(true);
      const r3 = performCaveRetreat(r2.state, 'medium');
      expect(r3.ok).toBe(false);
      expect(r3.notice).toContain('2/2');
      expect(r3.state.ageMonths).toBe(r2.state.ageMonths);

      // 灵石不足时锁定
      const broke = performCaveRetreat({ ...startState, spiritStones: 5 }, 'medium');
      expect(broke.ok).toBe(false);
      expect(broke.notice).toContain('需灵石 20');

      // 余寿安全锁：118 岁（寿限 120）不可闭关 24 月或 60 月，避免手滑坐化静室；但 6 月短修仍可行
      const nearLimit: GameState = {
        ...startState,
        ageMonths: 118 * 12,
        lifespanYears: 120,
        spiritStones: 200,
      };
      const nearOpts = getCaveRetreatOptions(nearLimit);
      expect(nearOpts.find((o) => o.id === 'short')?.locked).toBe(false);
      expect(nearOpts.find((o) => o.id === 'medium')?.locked).toBe(true);
      expect(nearOpts.find((o) => o.id === 'medium')?.lockReason).toContain('余寿不足');
      expect(nearOpts.find((o) => o.id === 'long')?.locked).toBe(true);

      const blockedRetreat = performCaveRetreat(nearLimit, 'long');
      expect(blockedRetreat.ok).toBe(false);
      expect(blockedRetreat.state.ageMonths).toBe(118 * 12);
      expect(blockedRetreat.state.endingId).toBeUndefined();
    });

    it('洞府小阶突破：贯通四大境 12 次小阶晋升，并在各大境圆满严格阻断跨大境直跳', () => {
      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

      const groups: Array<{
        act: GameState['act'];
        tiers: RealmId[];
      }> = [
        { act: 'act2', tiers: ['qi_early', 'qi_mid', 'qi_late', 'qi_peak'] },
        {
          act: 'act3',
          tiers: ['foundation_early', 'foundation_mid', 'foundation_late', 'foundation_peak'],
        },
        {
          act: 'act4',
          tiers: ['golden_core_early', 'golden_core_mid', 'golden_core_late', 'golden_core_peak'],
        },
        {
          act: 'act5',
          tiers: [
            'nascent_soul_early',
            'nascent_soul_mid',
            'nascent_soul_late',
            'nascent_soul_peak',
          ],
        },
      ];

      for (const { act, tiers } of groups) {
        let state: GameState = {
          ...base,
          act,
          realm: tiers[0],
          lifespanBonus: 10,
          lifespanYears: REALMS[tiers[0]].lifespanYears + 10,
          ageMonths: 20 * 12,
          might: 500,
          mind: 400,
          spiritStones: 5000,
        };

        for (let i = 0; i < tiers.length - 1; i++) {
          const plan = getMinorBreakthroughPlan(state, CONTENT_REGISTRY);
          expect(plan).not.toBeNull();
          expect(plan?.currentRealm).toBe(tiers[i]);
          expect(plan?.nextRealm).toBe(tiers[i + 1]);
          expect(plan?.ready).toBe(true);
          expect(plan?.nextLifespanYears).toBe(REALMS[tiers[i + 1]].lifespanYears + 10);

          const prevAge = state.ageMonths;
          const prevStones = state.spiritStones;
          const prevMight = state.might;
          const prevMind = state.mind;

          const res = performCaveMinorBreakthrough(state, CONTENT_REGISTRY);
          expect(res.ok).toBe(true);
          expect(res.state.realm).toBe(tiers[i + 1]);
          expect(res.state.lifespanYears).toBe(REALMS[tiers[i + 1]].lifespanYears + 10);
          expect(res.state.ageMonths).toBe(prevAge + plan!.timeMonths);
          expect(res.state.spiritStones).toBe(prevStones - plan!.spiritStonesCost);
          expect(res.state.might).toBe(prevMight + plan!.mightBonus);
          expect(res.state.mind).toBe(prevMind + plan!.mindBonus);
          state = res.state;
        }

        // 大境圆满处必须返回 null 并阻断越级直破下一大境
        expect(state.realm).toBe(tiers[tiers.length - 1]);
        expect(getMinorBreakthroughPlan(state, CONTENT_REGISTRY)).toBeNull();
        const blockedPeak = performCaveMinorBreakthrough(state, CONTENT_REGISTRY);
        expect(blockedPeak.ok).toBe(false);
        expect(blockedPeak.paragraphs.join('')).toContain('主线关口');
      }

      // 凡胎与化神同样不可走洞府小阶突破
      expect(getMinorBreakthroughPlan({ ...base, realm: 'mortal' }, CONTENT_REGISTRY)).toBeNull();
      expect(
        getMinorBreakthroughPlan(
          { ...base, act: 'act5', realm: 'deity_transform' },
          CONTENT_REGISTRY
        )
      ).toBeNull();

      // 修为、心境、灵石或余寿不足时锁定
      const qiState: GameState = {
        ...base,
        act: 'act2',
        realm: 'qi_early',
        lifespanYears: 115,
        ageMonths: 20 * 12,
        might: 10,
        mind: 30,
        spiritStones: 100,
      };
      expect(getMinorBreakthroughPlan(qiState, CONTENT_REGISTRY)?.ready).toBe(false);
      expect(getMinorBreakthroughPlan(qiState, CONTENT_REGISTRY)?.lockReason).toContain('修为火候');
      expect(
        getMinorBreakthroughPlan({ ...qiState, might: 30, mind: 5 }, CONTENT_REGISTRY)?.lockReason
      ).toContain('心境定力');
      expect(
        getMinorBreakthroughPlan({ ...qiState, might: 30, spiritStones: 5 }, CONTENT_REGISTRY)
          ?.lockReason
      ).toContain('需备灵石');
      expect(
        getMinorBreakthroughPlan(
          { ...qiState, might: 30, ageMonths: 114 * 12, lifespanYears: 115 },
          CONTENT_REGISTRY
        )?.lockReason
      ).toContain('余寿不足');
    });

    it('开炉炼丹：上品丹纹 1.3 倍加成、延寿丹次数上限与【星海青囊丹】专属前置/单周目限制', () => {
      expect(CAVE_ALCHEMY_RECIPES.map((r) => r.id)).toContain('elixir_qingnang_star');

      const baseNonHerb = createInitialState(
        makeProfile({ originId: 'orphan', openingEventIds: ['ev_broken_array', 'ev_qingzhou_vow'] }),
        CONTENT_REGISTRY
      );

      // 1) 养气清心丹：普通品质 vs 上品丹纹（心境达标 1.3 倍）
      const normalBrewState: GameState = {
        ...baseNonHerb,
        act: 'act2',
        realm: 'qi_early',
        lifespanYears: 115,
        might: 15,
        mind: 20, // < 35 + 1 * 7 = 42 -> 普通丹
        spiritStones: 100,
        market: {
          ...baseNonHerb.market,
          holdings: { qingxin_herb: { qty: 2, avgCost: 15 } },
        },
      };
      const normalRes = performCaveAlchemy(normalBrewState, 'elixir_yangqi', CONTENT_REGISTRY);
      expect(normalRes.ok).toBe(true);
      expect(normalRes.title).toContain('温润成丹');
      expect(normalRes.state.might).toBe(21); // +6
      expect(normalRes.state.mind).toBe(26); // +6
      expect(normalRes.state.spiritStones).toBe(70); // -30
      expect(normalRes.state.market.holdings.qingxin_herb?.qty).toBe(1);
      expect(normalRes.state.cave.alchemyCount).toBe(1);

      const highGradeState: GameState = { ...normalBrewState, mind: 50 };
      const highRes = performCaveAlchemy(highGradeState, 'elixir_yangqi', CONTENT_REGISTRY);
      expect(highRes.ok).toBe(true);
      expect(highRes.title).toContain('上品丹纹');
      expect(highRes.state.might).toBe(15 + Math.round(6 * 1.3)); // +8
      expect(highRes.state.mind).toBe(50 + Math.round(6 * 1.3)); // +8

      // 2) 固元培基丹：寿元 +5 载，至多延寿 3 回，第 4 回不再生效延寿
      let lifeState: GameState = {
        ...baseNonHerb,
        act: 'act3',
        realm: 'foundation_early',
        lifespanYears: 240,
        lifespanBonus: 0,
        ageMonths: 30 * 12,
        might: 60,
        mind: 40,
        spiritStones: 1000,
        market: {
          ...baseNonHerb.market,
          holdings: {
            spirit_marrow_oil: { qty: 5, avgCost: 60 },
            qingxin_herb: { qty: 5, avgCost: 15 },
          },
        },
      };
      for (let i = 0; i < 4; i++) {
        const step = performCaveAlchemy(lifeState, 'elixir_guyuan', CONTENT_REGISTRY);
        expect(step.ok).toBe(true);
        lifeState = step.state;
      }
      expect(lifeState.lifespanBonus).toBe(15); // 5 * 3, 第 4 次不再叠加
      expect(lifeState.lifespanYears).toBe(255);
      expect(lifeState.flags.alchemy_life_elixir_guyuan).toBe(3);

      // 3) 【星海青囊丹】：卷二/卷三可见且须识苏知微、药引参照、灵材与 180 灵石；单周目限炼一次
      const qnBase: GameState = {
        ...baseNonHerb,
        act: 'act3',
        realm: 'foundation_early',
        lifespanYears: 240,
        ageMonths: 40 * 12,
        might: 50,
        mind: 80,
        spiritStones: 300,
        relics: [],
        flags: {},
        companions: {
          ...baseNonHerb.companions,
          su_zhiwei: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
        },
        market: {
          ...baseNonHerb.market,
          holdings: {
            spirit_marrow_oil: { qty: 2, avgCost: 60 },
            qingxin_herb: { qty: 4, avgCost: 15 },
          },
        },
      };
      // 未识苏知微不可见
      expect(
        getCaveAlchemyStatuses(qnBase, CONTENT_REGISTRY).find(
          (s) => s.recipe.id === 'elixir_qingnang_star'
        )?.visible
      ).toBe(false);

      // 已识但缺药引（既无银针匣又无延寿露/未救过）-> 可见但锁定
      const qnNoRef: GameState = {
        ...qnBase,
        companions: {
          ...qnBase.companions,
          su_zhiwei: { met: true, affection: 55, stance: 'confidant', stage: 2, chronicle: [] },
        },
      };
      const noRefStatus = getCaveAlchemyStatuses(qnNoRef, CONTENT_REGISTRY).find(
        (s) => s.recipe.id === 'elixir_qingnang_star'
      );
      expect(noRefStatus?.visible).toBe(true);
      expect(noRefStatus?.canCraft).toBe(false);
      expect(noRefStatus?.lockReason).toContain('药引参照');

      // 补齐药引后开炉炼成【星海青囊丹】
      const qnReady: GameState = {
        ...qnNoRef,
        flags: { su_zhiwei_saved_longlife: true },
      };
      const brewQn = performCaveAlchemy(qnReady, 'elixir_qingnang_star', CONTENT_REGISTRY);
      expect(brewQn.ok).toBe(true);
      expect(brewQn.state.relics).toContain('star_qingnang_pill');
      expect(brewQn.state.flags.brewed_star_qingnang_pill).toBe(true);
      expect(brewQn.state.spiritStones).toBe(120); // 300 - 180
      expect(brewQn.state.ageMonths).toBe(41 * 12); // +12m
      expect(brewQn.state.might).toBe(54); // +4（秘药不吃 1.3 倍缩放）
      expect(brewQn.state.mind).toBe(90); // +10
      expect(brewQn.state.market.holdings.spirit_marrow_oil?.qty).toBe(1);
      expect(brewQn.state.market.holdings.qingxin_herb?.qty).toBe(2);

      // 不可重复炼制
      const secondQn = performCaveAlchemy(
        { ...brewQn.state, spiritStones: 500 },
        'elixir_qingnang_star',
        CONTENT_REGISTRY
      );
      expect(secondQn.ok).toBe(false);
      expect(secondQn.notice).toContain('无须重复开炉');
    });

    it('温养法宝：三重阶梯成长、满级封顶，并实时提供越阶底蕴加成（上限 +24）', () => {
      expect(Object.keys(NURTURABLE_RELICS).length).toBeGreaterThanOrEqual(9);

      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
      let state: GameState = {
        ...base,
        act: 'act4',
        realm: 'golden_core_early',
        lifespanYears: 480,
        ageMonths: 60 * 12,
        might: 100,
        mind: 90,
        spiritStones: 2000,
        relics: ['charred_jade_relic', 'severing_sword_embryo', 'broken_sky_seal'],
      };

      const beforeProfile = getOvermatchProfile(state);
      expect(beforeProfile.powerSources.some((s) => s.includes('洞府温养灵韵'))).toBe(false);

      // 将【焦黑断玉】自 0 温养至 3 重圆满
      const expectedSteps = [
        { timeMonths: 12, cost: 40, might: 6, mind: 5, title: '玉纹初醒' },
        { timeMonths: 36, cost: 110, might: 11, mind: 9, title: '剑意温润' },
        { timeMonths: 96, cost: 220, might: 18, mind: 14, title: '星辉共鸣' },
      ];
      for (let i = 0; i < expectedSteps.length; i++) {
        const exp = expectedSteps[i];
        const status = getCaveRelicNurtureStatuses(state, CONTENT_REGISTRY).find(
          (x) => x.relicId === 'charred_jade_relic'
        );
        expect(status?.level).toBe(i);
        expect(status?.canNurture).toBe(true);
        expect(status?.timeMonths).toBe(exp.timeMonths);
        expect(status?.spiritStonesCost).toBe(exp.cost);

        const prevAge = state.ageMonths;
        const prevStones = state.spiritStones;
        const prevMight = state.might;
        const prevMind = state.mind;

        const res = performCaveNurtureRelic(state, 'charred_jade_relic', CONTENT_REGISTRY);
        expect(res.ok).toBe(true);
        expect(res.title).toContain(exp.title);
        expect(res.state.cave.relicNurtures.charred_jade_relic).toBe(i + 1);
        expect(res.state.ageMonths).toBe(prevAge + exp.timeMonths);
        expect(res.state.spiritStones).toBe(prevStones - exp.cost);
        expect(res.state.might).toBe(prevMight + exp.might);
        expect(res.state.mind).toBe(prevMind + exp.mind);
        state = res.state;
      }

      // 3 重圆满后锁定
      const maxed = performCaveNurtureRelic(state, 'charred_jade_relic', CONTENT_REGISTRY);
      expect(maxed.ok).toBe(false);
      expect(maxed.notice).toContain('三重圆满');

      // 越阶底蕴增加 3 * 4 = +12
      const afterThree = getOvermatchProfile(state);
      expect(afterThree.powerSources).toContain('洞府温养灵韵 (+12)');
      expect(afterThree.crossRealmPower).toBeGreaterThanOrEqual(
        beforeProfile.crossRealmPower + 12
      );

      // 若 3 件奇物全部满级 (共 9 重)，越阶加成封顶 +24
      const allMaxState: GameState = {
        ...state,
        cave: {
          ...state.cave,
          relicNurtures: {
            charred_jade_relic: 3,
            severing_sword_embryo: 3,
            broken_sky_seal: 3,
          },
        },
      };
      expect(getOvermatchProfile(allMaxState).powerSources).toContain('洞府温养灵韵 (+24)');

      // 已失去的奇物不计入温养灵韵
      const lostRelicState: GameState = {
        ...allMaxState,
        relics: [],
      };
      expect(
        getOvermatchProfile(lostRelicState).powerSources.some((s) => s.includes('洞府温养灵韵'))
      ).toBe(false);

      // 余寿不足时拒绝温养
      const oldNurture = performCaveNurtureRelic(
        { ...state, ageMonths: 479 * 12, lifespanYears: 480 },
        'severing_sword_embryo',
        CONTENT_REGISTRY
      );
      expect(oldNurture.ok).toBe(false);
      expect(oldNurture.notice).toContain('余寿不足');
    });
  });

  describe('v1.0 → v3.0 存档迁移与洞府状态净化（storage.ts）', () => {
    it('导入或读取 schemaVersion: 1 的旧档时，自动迁移 golden_core / nascent_soul 并升至 schemaVersion: 3', () => {
      expect(SCHEMA_VERSION).toBe(3);
      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

      const legacyGoldenCoreRaw: Record<string, unknown> = {
        ...base,
        schemaVersion: 1,
        act: 'act4',
        realm: 'golden_core',
        currentSceneId: 'act4_hub',
        lifespanYears: 500,
      };
      delete legacyGoldenCoreRaw.cave;

      const importedCore = importSaveJson(
        JSON.stringify({
          format: 'changsheng-jin-save',
          schemaVersion: 1,
          state: legacyGoldenCoreRaw,
        }),
        CONTENT_REGISTRY
      );
      expect(importedCore).not.toBeNull();
      expect(importedCore?.realm).toBe('golden_core_early');
      expect(importedCore?.schemaVersion).toBe(3);
      expect(importedCore?.cave).toEqual({
        retreatCount: 0,
        totalRetreatMonths: 0,
        alchemyCount: 0,
        relicNurtures: {},
      });

      const legacyNascentRaw: Record<string, unknown> = {
        ...base,
        schemaVersion: 1,
        act: 'act5',
        realm: 'nascent_soul',
        currentSceneId: 'act5_hub',
        lifespanYears: 1000,
      };
      delete legacyNascentRaw.cave;

      const storage = makeMemoryStorage();
      storage.setItem(STORAGE_KEYS.ACTIVE_RUN, JSON.stringify(legacyNascentRaw));
      const loadedNascent = loadActiveRun(storage, CONTENT_REGISTRY);
      expect(loadedNascent).not.toBeNull();
      expect(loadedNascent?.realm).toBe('nascent_soul_early');
      expect(loadedNascent?.schemaVersion).toBe(3);
      expect(loadedNascent?.cave).toEqual({
        retreatCount: 0,
        totalRetreatMonths: 0,
        alchemyCount: 0,
        relicNurtures: {},
      });

      // 导出后再导入保持 v3 与 cave 状态无损往返
      const withCave: GameState = {
        ...loadedNascent!,
        cave: {
          retreatCount: 4,
          totalRetreatMonths: 180,
          alchemyCount: 2,
          relicNurtures: { charred_jade_relic: 2 },
        },
      };
      const exported = exportSaveJson(withCave);
      expect(JSON.parse(exported).schemaVersion).toBe(3);
      const roundTripped = importSaveJson(exported, CONTENT_REGISTRY);
      expect(roundTripped?.cave).toEqual(withCave.cave);
    });

    it('残损、越界或含原型污染键的 cave 字段能安全清洗而不抛错，非法版本/境界直接拒绝', () => {
      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

      const corruptedJson = JSON.stringify({
        format: 'changsheng-jin-save',
        schemaVersion: 2,
        state: {
          ...base,
          act: 'act3',
          realm: 'foundation_mid',
          currentSceneId: 'act3_hub',
          cave: {
            retreatCount: -50,
            totalRetreatMonths: 99999999,
            alchemyCount: 'not-a-number',
            relicNurtures: {
              charred_jade_relic: 99,
              baibao_token: 2.9,
              qingyun_sword_tally: 0,
              broken_gathering_array: -3,
              unknown_fake_relic: 2,
              ['__proto__']: 3,
              constructor: 3,
              prototype: 3,
            },
          },
        },
      });

      const sanitized = importSaveJson(corruptedJson, CONTENT_REGISTRY);
      expect(sanitized).not.toBeNull();
      expect(sanitized?.cave.retreatCount).toBe(0);
      expect(sanitized?.cave.totalRetreatMonths).toBe(120000);
      expect(sanitized?.cave.alchemyCount).toBe(0);
      expect(sanitized?.cave.relicNurtures).toEqual({
        charred_jade_relic: 3,
        baibao_token: 2,
      });
      expect(Object.prototype.hasOwnProperty.call(sanitized!.cave.relicNurtures, '__proto__')).toBe(
        false
      );

      // 非对象型 cave 亦平稳降级为默认空洞府
      const nonObjCave = validateAndNormalizeState(
        { ...base, act: 'act2', realm: 'qi_mid', currentSceneId: 'act2_hub', cave: 'broken' },
        CONTENT_REGISTRY
      );
      expect(nonObjCave?.cave).toEqual({
        retreatCount: 0,
        totalRetreatMonths: 0,
        alchemyCount: 0,
        relicNurtures: {},
      });

      // 非法 schemaVersion 与不存在的 realm 必须被拒绝
      expect(
        validateAndNormalizeState({ ...base, schemaVersion: 0 }, CONTENT_REGISTRY)
      ).toBeNull();
      expect(
        validateAndNormalizeState({ ...base, schemaVersion: SCHEMA_VERSION + 1 }, CONTENT_REGISTRY)
      ).toBeNull();
      expect(
        validateAndNormalizeState({ ...base, realm: 'immortal_king' }, CONTENT_REGISTRY)
      ).toBeNull();
    });
  });

  describe('苏知微双轨命数（凡医延寿线 vs 隐藏【青囊证道】长生同行线）', () => {
    it('凡医默认轨：常态 78 岁 / 沉疴 58 岁 / 延寿露延至 135 岁，卷四 95–135 岁正常触发槐阴诀别', () => {
      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
      const metSuBase: GameState = {
        ...base,
        act: 'act4',
        realm: 'golden_core_early',
        lifespanYears: 480,
        companions: {
          ...base.companions,
          su_zhiwei: { met: true, affection: 65, stance: 'confidant', stage: 3, chronicle: [] },
        },
      };

      // 未服露常规凡寿上限 78 岁
      expect(isSuZhiweiDeceased({ ...metSuBase, ageMonths: 78 * 12 })).toBe(false);
      expect(isSuZhiweiDeceased({ ...metSuBase, ageMonths: 79 * 12 })).toBe(true);

      // 沉疴未治上限 58 岁
      expect(
        isSuZhiweiDeceased({
          ...metSuBase,
          ageMonths: 58 * 12,
          flags: { su_zhiwei_fading: true },
        })
      ).toBe(false);
      expect(
        isSuZhiweiDeceased({
          ...metSuBase,
          ageMonths: 59 * 12,
          flags: { su_zhiwei_fading: true },
        })
      ).toBe(true);

      // 服用【九转延寿露】上限延至 135 岁
      const longLifeBase: GameState = {
        ...metSuBase,
        flags: { su_zhiwei_saved_longlife: true },
      };
      expect(isSuZhiweiDeceased({ ...longLifeBase, ageMonths: 95 * 12 })).toBe(false);
      expect(isSuZhiweiDeceased({ ...longLifeBase, ageMonths: 135 * 12 })).toBe(false);
      expect(isSuZhiweiDeceased({ ...longLifeBase, ageMonths: 136 * 12 })).toBe(true);

      // 卷四槐阴：< 95 岁仍为康健相逢，95–135 岁转入暮年诀别且不提前暴毙
      const healthyChoices = getResolvedChoices(
        { ...longLifeBase, ageMonths: 88 * 12, currentSceneId: 'act4_arc_mortal_truth' },
        CONTENT_REGISTRY.scenes.act4_arc_mortal_truth,
        CONTENT_REGISTRY
      );
      expect(healthyChoices.some((c) => c.id === 'mortal_su_warm_promise')).toBe(true);
      expect(healthyChoices.some((c) => c.id === 'mortal_su_farewell_quiet')).toBe(false);

      const farewellState: GameState = {
        ...longLifeBase,
        ageMonths: 100 * 12,
        year: START_YEAR + 84,
        currentSceneId: 'act4_arc_mortal_truth',
      };
      const farewellChoices = getResolvedChoices(
        farewellState,
        CONTENT_REGISTRY.scenes.act4_arc_mortal_truth,
        CONTENT_REGISTRY
      );
      expect(farewellChoices.some((c) => c.id === 'mortal_su_farewell_quiet')).toBe(true);
      const afterFarewell = playStep(farewellState, 'mortal_su_farewell_quiet').afterCommit;
      expect(afterFarewell.flags.su_zhiwei_passed).toBe(true);
      expect(afterFarewell.companions.su_zhiwei.deceased).toBe(true);

      // 洞府漫长闭关跨越 135 岁凡寿上限时自动同步辞世态，并将辞世年钳制在 START_YEAR + 119
      const preRetreat: GameState = {
        ...longLifeBase,
        ageMonths: 126 * 12,
        year: START_YEAR + 110,
        spiritStones: 500,
      };
      const longRetreat = performCaveRetreat(preRetreat, 'long'); // +35 年 -> 161 岁
      expect(longRetreat.ok).toBe(true);
      expect(longRetreat.state.flags.su_zhiwei_passed).toBe(true);
      expect(longRetreat.state.companions.su_zhiwei.deceased).toBe(true);
      expect(longRetreat.state.companions.su_zhiwei.deceasedYear).toBe(START_YEAR + 119);
    });

    it('隐藏【青囊证道】轨：炼成星海青囊丹 -> 卷三杏林证道 -> 卷四至卷六破凡寿、护道成婴/化神并共启双星通长明', () => {
      const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

      // 1) 在卷三洞府炼出【星海青囊丹】
      const act3PreBrew: GameState = {
        ...base,
        act: 'act3',
        realm: 'foundation_mid',
        lifespanYears: 255,
        ageMonths: 45 * 12,
        year: START_YEAR + 29,
        spiritStones: 300,
        relics: ['qingzhou_silver_needle'],
        flags: {},
        companions: {
          ...base.companions,
          su_zhiwei: { met: true, affection: 60, stance: 'confidant', stage: 3, chronicle: [] },
        },
        market: {
          ...base.market,
          holdings: {
            spirit_marrow_oil: { qty: 1, avgCost: 60 },
            qingxin_herb: { qty: 2, avgCost: 15 },
          },
        },
        currentSceneId: 'act3_arc_hearth_2',
      };
      const brewed = performCaveAlchemy(act3PreBrew, 'elixir_qingnang_star', CONTENT_REGISTRY);
      expect(brewed.ok).toBe(true);
      expect(brewed.state.relics).toContain('star_qingnang_pill');

      // 2) 未曾以【九转延寿露】救治沉疴时，卷三杏林【青囊证道】选项可见但锁定
      const hearthWithoutDew = getResolvedChoices(
        { ...brewed.state, currentSceneId: 'act3_arc_hearth_2' },
        CONTENT_REGISTRY.scenes.act3_arc_hearth_2,
        CONTENT_REGISTRY
      ).find((c) => c.id === 'hearth2_qingnang_immortal_dao');
      expect(hearthWithoutDew).toBeDefined();
      expect(hearthWithoutDew?.locked).toBe(true);
      expect(hearthWithoutDew?.lockReason).toContain('九转延寿露');
      expect(() =>
        advanceChoice(
          { ...brewed.state, currentSceneId: 'act3_arc_hearth_2' },
          'hearth2_qingnang_immortal_dao',
          CONTENT_REGISTRY
        )
      ).toThrow(/locked/);

      // 3) 已服【九转延寿露】且持【星海青囊丹】 -> 成功触发【青囊证道】
      const hearthReady: GameState = {
        ...brewed.state,
        flags: { ...brewed.state.flags, su_zhiwei_saved_longlife: true },
        currentSceneId: 'act3_arc_hearth_2',
      };
      const immortalStep = playStep(hearthReady, 'hearth2_qingnang_immortal_dao');
      const afterDao = immortalStep.afterCommit;
      expect(afterDao.flags.su_zhiwei_immortal_dao).toBe(true);
      expect(afterDao.tags).toContain('su_medical_dao');
      expect(afterDao.tags).toContain('mortal_keeper');
      expect(afterDao.relics).not.toContain('star_qingnang_pill');
      expect(afterDao.relics).toContain('mortal_hearth_talisman');
      expect(afterDao.companions.su_zhiwei.stance).toBe('bonded');
      expect(afterDao.companions.su_zhiwei.stage).toBe(4);

      // 4) 卷四至卷六漫长岁月（420 岁+、长闭关、跨卷五）绝不老死
      const agedImmortal: GameState = {
        ...afterDao,
        act: 'act4',
        realm: 'golden_core_peak',
        lifespanYears: 560,
        ageMonths: 420 * 12,
        year: START_YEAR + 404,
        spiritStones: 1000,
      };
      expect(isSuZhiweiDeceased(agedImmortal)).toBe(false);
      expect(isCompanionDeceased(agedImmortal, 'su_zhiwei')).toBe(false);

      const retreatAged = performCaveRetreat(agedImmortal, 'long'); // +35 年 -> 455 岁
      expect(retreatAged.ok).toBe(true);
      expect(retreatAged.state.companions.su_zhiwei.deceased).toBeFalsy();
      expect(retreatAged.state.flags.su_zhiwei_passed).toBeFalsy();

      // 跳过卷四槐阴直入卷五亦不触发自动辞世结算
      const skippedToAct5 = applyEffect(
        { ...agedImmortal, ageMonths: 180 * 12, year: START_YEAR + 164 },
        { setAct: 'act5', setRealm: 'nascent_soul_early' },
        CONTENT_REGISTRY
      ).state;
      expect(skippedToAct5.flags.su_zhiwei_passed).toBeFalsy();
      expect(skippedToAct5.companions.su_zhiwei.deceased).toBeFalsy();

      // 5) 仅苏知微一人同行时：凡医轨不可护法结婴/化神，青囊证道轨可独力护法结婴（act4_nascent_gate）
      const soloSuAct4: GameState = {
        ...agedImmortal,
        ageMonths: 180 * 12,
        year: START_YEAR + 164,
        currentSceneId: 'act4_nascent_gate',
        companions: {
          ...agedImmortal.companions,
          shen_qingshuang: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
          xie_wujiu: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
          cang_ming: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
          su_zhiwei: {
            met: true,
            affection: 95,
            stance: 'bonded',
            bondType: 'dao_partner',
            milestoneStage: 2,
            stage: 4,
            chronicle: [],
          },
        },
        daoPartnerId: 'su_zhiwei',
      };

      const mortalNascentGuard = getResolvedChoices(
        {
          ...soloSuAct4,
          ageMonths: 60 * 12,
          flags: { su_zhiwei_saved_longlife: true },
        },
        CONTENT_REGISTRY.scenes.act4_nascent_gate,
        CONTENT_REGISTRY
      ).some((c) => c.id === 'nascent_companion_guard');
      expect(mortalNascentGuard).toBe(false);

      const nascentGuardStep = playStep(soloSuAct4, 'nascent_companion_guard');
      expect(
        (nascentGuardStep.afterChoice.pendingTransition?.paragraphs ?? []).join('\n')
      ).toContain('青囊证道的苏知微');
      const nascentStep2 = playStep(nascentGuardStep.afterCommit, 'nascent_trib2_guardian');
      const nascentStep3 = playStep(nascentStep2.afterCommit, 'nascent_trib3_calm');
      expect(nascentStep3.afterCommit.realm).toBe('nascent_soul_early');
      expect(nascentStep3.afterCommit.flags.nascent_guardian).toBe('su_zhiwei');

      // 6) 卷五化神雷劫（act5_deity_breakthrough）：仅青囊证道苏知微可护法渡劫
      const soloSuAct5: GameState = {
        ...nascentStep3.afterCommit,
        act: 'act5',
        realm: 'nascent_soul_peak',
        lifespanYears: 1100,
        ageMonths: 360 * 12,
        year: START_YEAR + 344,
        currentSceneId: 'act5_deity_breakthrough',
      };
      const mortalDeityGuard = getResolvedChoices(
        {
          ...soloSuAct5,
          ageMonths: 80 * 12,
          flags: { su_zhiwei_saved_longlife: true },
        },
        CONTENT_REGISTRY.scenes.act5_deity_breakthrough,
        CONTENT_REGISTRY
      ).some((c) => c.id === 'deity_with_companion');
      expect(mortalDeityGuard).toBe(false);

      const deityGuardStep = playStep(soloSuAct5, 'deity_with_companion');
      expect(
        (deityGuardStep.afterChoice.pendingTransition?.paragraphs ?? []).join('\n')
      ).toContain('青囊草木生息大阵');
      const deityStep2 = playStep(deityGuardStep.afterCommit, 'deity_trib2_allies');
      const deityStep3 = playStep(deityStep2.afterCommit, 'deity_trib3_hearth');
      expect(deityStep3.afterCommit.realm).toBe('deity_transform');
      expect(deityStep3.afterCommit.act).toBe('act6');
      expect(deityStep3.afterCommit.companions.su_zhiwei.chronicle.join('\n')).toContain(
        '化神雷劫'
      );

      // 7) 卷六终局（act6_final_choice）：青囊证道苏知微解锁并肩【双星通长明】，凡医轨单独结契不可启此途
      const soloSuAct6: GameState = {
        ...deityStep3.afterCommit,
        act: 'act6',
        realm: 'deity_transform',
        lifespanYears: 2000,
        ageMonths: 430 * 12,
        year: START_YEAR + 414,
        currentSceneId: 'act6_final_choice',
        truthClues: [
          'clue_stele_gap',
          'clue_blood_pill_dust',
          'clue_changming_night',
          'clue_mortal_blindspot',
          'clue_mortal_bloodline',
          'clue_furnace_cycle',
          'clue_gate_weakness',
        ],
        flags: {
          ...deityGuardStep.afterCommit.flags,
          act5_final_vow: 'bonded',
        },
      };

      const mortalFinalBonded = getResolvedChoices(
        {
          ...soloSuAct6,
          ageMonths: 85 * 12,
          flags: { su_zhiwei_saved_longlife: true, act5_final_vow: 'bonded' },
        },
        CONTENT_REGISTRY.scenes.act6_final_choice,
        CONTENT_REGISTRY
      ).some((c) => c.id === 'final_sever_sky_bonded');
      expect(mortalFinalBonded).toBe(false);

      const immortalFinalChoice = getResolvedChoices(
        soloSuAct6,
        CONTENT_REGISTRY.scenes.act6_final_choice,
        CONTENT_REGISTRY
      ).find((c) => c.id === 'final_sever_sky_bonded');
      expect(immortalFinalChoice).toBeDefined();
      expect(immortalFinalChoice?.label).toContain('苏知微');

      const finalStep = playStep(soloSuAct6, 'final_sever_sky_bonded');
      expect(finalStep.afterCommit.endingId).toBe('ending_sever_sky_bonded');
      const epilogueText = CONTENT_REGISTRY.endings.ending_sever_sky_bonded
        .epilogue(finalStep.afterCommit)
        .join('\n');
      expect(epilogueText).toContain('苏知微');
      expect(epilogueText).toContain('医道长生');
      expect(getAgeYears(finalStep.afterCommit.ageMonths)).toBe(430);
    });
  });
});
