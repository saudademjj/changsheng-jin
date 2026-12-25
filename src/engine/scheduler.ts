import {
  ActId,
  ChoiceDefinition,
  ChoiceEffect,
  CompanionId,
  CompanionRuntimeState,
  CompanionStance,
  ContentRegistry,
  GameState,
  PlayerProfile,
  ResolvedChoice,
  SceneDefinition,
} from './types';
import {
  computeTimeAdvance,
  formatCalendarDate,
  formatChronicleEntry,
  getAgeYears,
  getSeason,
  START_AGE_MONTHS,
  START_YEAR,
} from './time';
import { recalculateMarketPulse } from './economy';
import {
  deriveTribulationOmen,
  getStabilityAfterShock,
  getTribulationOmen,
  isOmenGate,
} from './tribulation';
import {
  interpolateText,
  resolveParagraphs,
  resolveSceneProse,
  resolveTextValue,
} from './template';
import {
  ACT_MAJOR_THREADS,
  describeSuPassing,
  getSuDeathYear,
  isCompanionDeceased,
  MAJOR_THREAD_LABELS,
  MAX_MAJOR_ARCS_PER_ACT,
  needsSuPassingNews,
  recordSuPassing,
  SU_PASSING_NOTICE,
} from './systems';
import { canCommitBond, canTriggerMilestone1 } from './sanctuary';
import {
  CULTIVATION_METHODS,
  PAST_LIFE_EMBERS,
  TRIBULATION_GATE_NAMES,
  TRIBULATION_GRADE_LABELS,
} from './cultivation';

export const SCHEMA_VERSION = 3;

function makeEmptyCompanions(): Record<CompanionId, CompanionRuntimeState> {
  return {
    shen_qingshuang: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [], bondType: 'none', milestoneStage: 0, letters: [] },
    xie_wujiu: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [], bondType: 'none', milestoneStage: 0, letters: [] },
    su_zhiwei: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [], bondType: 'none', milestoneStage: 0, letters: [] },
    cang_ming: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [], bondType: 'none', milestoneStage: 0, letters: [] },
  };
}

export function autoDeriveStance(
  current: CompanionStance,
  affection: number
): CompanionStance {
  if (current === 'estranged') return 'estranged';
  if (affection <= -15) return 'rival';
  if (affection >= 75) return 'bonded';
  if (affection >= 30) return 'confidant';
  if (current === 'rival' && affection <= -5) return 'rival';
  return 'stranger';
}

export function applyEffect(
  state: GameState,
  effect: ChoiceEffect,
  registry: ContentRegistry,
  sceneTitle?: string
): { state: GameState; lifespanExceeded: boolean } {
  const notices: string[] = [];
  let next: GameState = {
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
    actMajorArcs: Object.fromEntries(
      Object.entries(state.actMajorArcs ?? {}).map(([k, arr]) => [k, [...arr]])
    ),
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
      : undefined,
    tribulation: state.tribulation
      ? { ...state.tribulation, notes: [...state.tribulation.notes] }
      : undefined,
    breakthroughGrades: state.breakthroughGrades
      ? { ...state.breakthroughGrades }
      : undefined,
    historyLog: [...state.historyLog],
    recentNotices: [],
  };

  if (effect.lifespanBonus) {
    next.lifespanBonus += effect.lifespanBonus;
    next.lifespanYears += effect.lifespanBonus;
    notices.push(
      effect.lifespanBonus > 0
        ? `寿元增延 ${effect.lifespanBonus} 载`
        : `伤及本源：寿元折损 ${Math.abs(effect.lifespanBonus)} 载`
    );
  }

  if (effect.setRealm && effect.setRealm !== next.realm) {
    const realmDef = registry.realms[effect.setRealm];
    if (realmDef) {
      next.realm = effect.setRealm;
      next.lifespanYears = realmDef.lifespanYears + next.lifespanBonus;
      notices.push(`破境成功：踏入【${realmDef.name}】（寿元上限 ${next.lifespanYears} 载）`);
    }
  }

  if (effect.setAct) {
    if (effect.setAct !== state.act) {
      const prevActThreads = ACT_MAJOR_THREADS[state.act] ?? [];
      for (const tid of prevActThreads) {
        if (!next.completedThreads.includes(tid)) {
          next.flags[`missed_${tid}`] = true;
          next.activeThreads = next.activeThreads.filter((a) => a !== tid);
        }
      }
    }
    next.act = effect.setAct;
    next.actBeat = 0;
  }

  if (effect.beatDelta) {
    next.actBeat += effect.beatDelta;
  }

  if (effect.spiritStones) {
    next.spiritStones = Math.max(0, next.spiritStones + effect.spiritStones);
    if (effect.spiritStones > 0) {
      notices.push(`获得灵石 ${effect.spiritStones}`);
    } else {
      notices.push(`支出灵石 ${Math.abs(effect.spiritStones)}`);
    }
  }

  if (effect.might) next.might = Math.max(0, next.might + effect.might);
  if (effect.mind) next.mind = Math.max(0, next.mind + effect.mind);
  if (effect.renown) next.renown = Math.max(0, next.renown + effect.renown);

  if (effect.righteous) {
    next.alignment.righteous = Math.max(
      -100,
      Math.min(100, next.alignment.righteous + effect.righteous)
    );
  }
  if (effect.worldly) {
    next.alignment.worldly = Math.max(
      -100,
      Math.min(100, next.alignment.worldly + effect.worldly)
    );
  }

  if (effect.addTags) {
    for (const tagId of effect.addTags) {
      if (!next.tags.includes(tagId)) {
        next.tags.push(tagId);
        const def = registry.tags[tagId];
        if (def) notices.push(`得命格【${def.name}】`);
      }
    }
  }

  if (effect.removeTags) {
    next.tags = next.tags.filter((t) => !effect.removeTags?.includes(t));
  }

  if (effect.addRelics) {
    for (const relicId of effect.addRelics) {
      if (!next.relics.includes(relicId)) {
        next.relics.push(relicId);
        const def = registry.relics[relicId];
        if (def) notices.push(`得奇物【${def.name}】`);
      }
    }
  }

  if (effect.removeRelics) {
    next.relics = next.relics.filter((r) => !effect.removeRelics?.includes(r));
  }

  if (effect.grantMarketGoods) {
    for (const item of effect.grantMarketGoods) {
      const prev = next.market.holdings[item.goodId] ?? { qty: 0, avgCost: 0 };
      const newQty = Math.max(0, prev.qty + item.qty);
      const goodName = registry.marketGoods[item.goodId]?.name ?? item.goodId;
      if (newQty === 0) {
        delete next.market.holdings[item.goodId];
      } else if (item.qty > 0) {
        const newAvg =
          (prev.qty * prev.avgCost + item.qty * item.unitCost) / newQty;
        next.market.holdings[item.goodId] = { qty: newQty, avgCost: newAvg };
      } else {
        next.market.holdings[item.goodId] = { qty: newQty, avgCost: prev.avgCost };
      }
      if (item.qty > 0) {
        notices.push(`收入货品【${goodName}】×${item.qty}`);
      } else if (item.qty < 0) {
        notices.push(`交出货品【${goodName}】×${Math.abs(item.qty)}`);
      }
    }
  }

  if (effect.addTruthClues) {
    for (const clueId of effect.addTruthClues) {
      if (!next.truthClues.includes(clueId)) {
        next.truthClues.push(clueId);
        const def = registry.truthClues[clueId];
        if (def) notices.push(`收录秘闻残卷【${def.title}】`);
      }
    }
  }

  if (effect.setFlags) {
    Object.assign(next.flags, effect.setFlags);
  }

  if (effect.setDaoPartnerId) {
    next.daoPartnerId = effect.setDaoPartnerId;
  }

  if (effect.activateThreads) {
    for (const th of effect.activateThreads) {
      if (!next.activeThreads.includes(th) && !next.completedThreads.includes(th)) {
        next.activeThreads.push(th);
      }
    }
  }

  if (effect.completeThreads) {
    for (const th of effect.completeThreads) {
      next.activeThreads = next.activeThreads.filter((a) => a !== th);
      if (!next.completedThreads.includes(th)) {
        next.completedThreads.push(th);
      }
    }
  }

  // 天时大势席位占位（每幕至多深度介入 2 条核心大势，占满后未介入大势自动演进为缺席余波）
  if (effect.commitMajorArc) {
    const { act: targetAct, threadId } = effect.commitMajorArc;
    const actPool = ACT_MAJOR_THREADS[targetAct] ?? [];
    if (actPool.includes(threadId)) {
      const committed = [...(next.actMajorArcs?.[targetAct] ?? [])];
      if (!committed.includes(threadId)) {
        committed.push(threadId);
        next.actMajorArcs = { ...(next.actMajorArcs ?? {}), [targetAct]: committed };
      }
      if (committed.length >= MAX_MAJOR_ARCS_PER_ACT) {
        const missedNames: string[] = [];
        for (const tid of actPool) {
          if (!committed.includes(tid) && !next.completedThreads.includes(tid)) {
            if (!next.flags[`missed_${tid}`]) {
              next.flags[`missed_${tid}`] = true;
              missedNames.push(MAJOR_THREAD_LABELS[tid] ?? tid);
            }
            next.activeThreads = next.activeThreads.filter((a) => a !== tid);
          }
        }
        if (missedNames.length > 0) {
          notices.push(
            `时局难兼：本卷已定两处大局，未及插手的【${missedNames.join('、')}】已随世局自行演进`
          );
        }
      }
    }
  }

  if (effect.setReturnSceneId !== undefined) {
    next.pendingReturnSceneId = effect.setReturnSceneId || undefined;
  }

  if (effect.trackActionKey) {
    const actScopedKey = `${next.act}:${effect.trackActionKey}`;
    next.actionUses[actScopedKey] = (next.actionUses[actScopedKey] ?? 0) + 1;
    next.actionLastTurn[actScopedKey] = next.totalActions;
  }

  // 时间推进
  const startYear = next.year;
  let lifespanExceeded = false;
  if (effect.timeMonths && effect.timeMonths > 0) {
    const timeRes = computeTimeAdvance(next, effect.timeMonths);
    next.year = timeRes.year;
    next.seasonIndex = timeRes.seasonIndex;
    next.ageMonths = timeRes.ageMonths;
    lifespanExceeded = timeRes.lifespanExceeded;
    if (timeRes.notice) notices.unshift(timeRes.notice);
  }

  // 伴侣状态更新（与 systems.ts 中 isSuZhiweiDeceased 寿限推演严格一致：青囊证道同行数百载 / 服露135岁 / 沉疴58岁 / 常态78岁）
  const suWasDeceased = isCompanionDeceased(state, 'su_zhiwei');
  const maxSuDeathYear = getSuDeathYear(next);

  // 凡医延寿线（未开启青囊证道医道长生）年满一百三十五且未赴卷四槐阴送别者，在跨入卷五瞬间即时结算辞世态
  if (
    effect.setAct === 'act5' &&
    !next.flags.su_zhiwei_immortal_dao &&
    getAgeYears(next.ageMonths) >= 135 &&
    next.flags.su_zhiwei_saved_longlife &&
    !next.flags.act4_mortal_truth_found &&
    !next.flags.su_zhiwei_passed &&
    !next.flags.su_passing_told &&
    !next.companions.su_zhiwei.deceased
  ) {
    next.flags.su_zhiwei_passed = true;
    next.flags.su_auto_passed_act5_opening = true;
    if (next.companions.su_zhiwei.met) {
      const deathYear = Math.min(next.year, START_YEAR + 119);
      const autoChronicle =
        '你于卷四错过槐阴末面，待元婴出关时，她已于槐阴药庐安然辞世，余灯与《青囊医典》交由阿芸一脉续燃。';
      const entry = formatChronicleEntry(deathYear, autoChronicle);
      const hasEntry = next.companions.su_zhiwei.chronicle.some(
        (existing) => existing === entry || existing.endsWith(` · ${autoChronicle}`)
      );
      if (!hasEntry) {
        next.companions.su_zhiwei.chronicle.push(entry);
      }
    }
  }

  if (next.flags.su_zhiwei_passed && !next.flags.su_zhiwei_immortal_dao && !next.companions.su_zhiwei.deceased) {
    next.companions.su_zhiwei.deceased = true;
    next.companions.su_zhiwei.deceasedYear = Math.min(next.year, maxSuDeathYear);
    if (!suWasDeceased && next.companions.su_zhiwei.met) {
      notices.push('故人【苏知微】安然辞世，杏林余灯长留心间');
    }
  }

  const affNoticeCandidates: Array<{ cid: CompanionId; prevAff: number }> = [];
  if (effect.companionUpdates) {
    for (const [key, upd] of Object.entries(effect.companionUpdates)) {
      if (!upd) continue;
      const cid = key as CompanionId;
      const comp = next.companions[cid];
      const def = registry.companions[cid];
      if (!comp || !def) continue;

      const wasDeceased = isCompanionDeceased(state, cid);
      if (upd.markDeceased && !comp.deceased) {
        comp.deceased = true;
        comp.deceasedYear =
          cid === 'su_zhiwei' ? Math.min(next.year, maxSuDeathYear) : next.year;
        if (!wasDeceased && comp.met) {
          notices.push(`故人【${def.name}】已然辞世`);
        }
      }
      const isDeceasedNow = isCompanionDeceased(next, cid);

      if (upd.meet && !comp.met) {
        comp.met = true;
        comp.metAtAgeMonths = next.ageMonths;
        comp.lastSeenAgeMonths = next.ageMonths;
        comp.stance = upd.setStance ?? 'stranger';
        notices.push(`初遇故人【${def.name}】`);
      } else if (upd.markSeen && comp.met) {
        comp.lastSeenAgeMonths = next.ageMonths;
      }

      const prevAff = comp.affection;
      const breakingNow =
        upd.setStance === 'estranged' || upd.setStance === 'rival';
      const prior = state.companions[cid];
      const wasHostile =
        prior.met && (prior.stance === 'estranged' || prior.stance === 'rival');
      if (upd.affectionDelta) {
        comp.affection = Math.max(-100, Math.min(500, comp.affection + upd.affectionDelta));
        // 已辞世（或本步刚刚辞世 / 决裂）的故人绝不推送“对你心生亲近”等活人好感提示
        if (comp.met && !isDeceasedNow && !upd.silentNotice) {
          if (upd.affectionDelta >= 8 && !breakingNow) {
            if (comp.bondType === 'dao_partner') {
              notices.push(`${def.name}与你心意愈契`);
            } else if (comp.stance === 'bonded' || comp.affection >= 75) {
              notices.push(`${def.name}对你情深意重`);
            } else if (comp.stance === 'confidant' || comp.affection >= 30) {
              notices.push(`${def.name}与你默契渐深`);
            } else {
              notices.push(`${def.name}对你多了几分信任`);
            }
          } else if (upd.affectionDelta <= -8) {
            // 裂痕只在当回说破；早已反目的，说的是旧怨，不再是初生的芥蒂
            notices.push(
              upd.setStance === 'estranged' && prior.stance !== 'estranged'
                ? `你与${def.name}就此决裂`
                : wasHostile
                ? `${def.name}对你旧怨更深`
                : upd.setStance === 'rival'
                ? `${def.name}自此与你道途相左`
                : `${def.name}与你心生芥蒂`
            );
          }
          if (upd.affectionDelta > 0 && !breakingNow) {
            affNoticeCandidates.push({ cid, prevAff });
          }
        }
      }

      if (upd.setBondType) {
        comp.bondType = upd.setBondType;
        if (upd.setBondType === 'dao_partner') {
          next.daoPartnerId = cid;
        }
      }

      if (upd.setMilestoneStage !== undefined) {
        comp.milestoneStage = Math.max(comp.milestoneStage ?? 0, upd.setMilestoneStage);
      }

      if (upd.addLetter && comp.met) {
        const letters = comp.letters ?? [];
        if (!letters.some((l) => l.id === upd.addLetter!.id)) {
          letters.push({
            id: upd.addLetter.id,
            year: next.year,
            title: interpolateText(upd.addLetter.title, next),
            body: interpolateText(upd.addLetter.body, next),
          });
          comp.letters = letters;
        }
      }

      if (upd.setStage !== undefined) {
        comp.stage = upd.setStage;
      } else if (upd.stageDelta) {
        comp.stage += upd.stageDelta;
      }

      if (upd.setStance) {
        const prevStance = comp.stance;
        if (upd.setStance === 'estranged') {
          comp.stance = 'estranged';
          comp.affection = Math.min(comp.affection, -30);
          if (comp.bondType === 'dao_partner' || next.daoPartnerId === cid) {
            next.flags.former_dao_partner = cid;
            if (next.daoPartnerId === cid) next.daoPartnerId = undefined;
          }
          comp.bondType = 'none';
        } else if (upd.setStance === 'rival') {
          comp.stance = 'rival';
          comp.affection = Math.min(comp.affection, -15);
          if (comp.bondType === 'dao_partner' || next.daoPartnerId === cid) {
            next.flags.former_dao_partner = cid;
            if (next.daoPartnerId === cid) next.daoPartnerId = undefined;
          }
          comp.bondType = 'none';
        } else if (upd.setStance === 'bonded') {
          // 除非由结契仪式/极深牺牲明确授予，或好感已达 75，否则不越级跳至心许
          if (upd.setBondType || comp.affection >= 75 || prevStance === 'bonded') {
            comp.stance = 'bonded';
            comp.affection = Math.max(comp.affection, 75);
          } else {
            comp.stance = 'confidant';
            comp.affection = Math.max(comp.affection, 30);
          }
        } else if (upd.setStance === 'confidant') {
          comp.affection = Math.max(comp.affection, 30);
          comp.stance =
            prevStance === 'bonded' || comp.affection >= 75
              ? 'bonded'
              : 'confidant';
        } else {
          comp.stance = upd.setStance;
        }
      } else if (comp.met && !isDeceasedNow) {
        const derived = autoDeriveStance(comp.stance, comp.affection);
        const keepBonded =
          comp.stance === 'bonded' &&
          (upd.affectionDelta ?? 0) >= 0 &&
          (comp.bondType === 'dao_partner' ||
            comp.bondType === 'sworn' ||
            comp.affection >= 50);
        comp.stance = keepBonded ? 'bonded' : derived;
      }

      if (upd.chronicle && comp.met) {
        const logYear = upd.chronicleAtStartYear ? startYear : next.year;
        const resolvedChronicle = interpolateText(upd.chronicle, next);
        const entry = formatChronicleEntry(logYear, resolvedChronicle);
        const duplicateBody = comp.chronicle.some(
          (existing) => existing === entry || existing.endsWith(` · ${resolvedChronicle}`)
        );
        if (!duplicateBody) {
          comp.chronicle.push(entry);
        }
      }
    }
  }

  // 若苍溟已被永封断玉，清除其既有道侣/挚交名分
  if (next.flags.cangming_sealed || next.flags.act4_cangming_sealed) {
    if (
      next.companions.cang_ming.bondType === 'dao_partner' ||
      next.daoPartnerId === 'cang_ming'
    ) {
      next.flags.former_dao_partner = 'cang_ming';
      if (next.daoPartnerId === 'cang_ming') next.daoPartnerId = undefined;
    }
    if (next.companions.cang_ming.bondType && next.companions.cang_ming.bondType !== 'none') {
      next.companions.cang_ming.bondType = 'none';
    }
  }

  // 全部 stance / milestone / 永封结算完毕后，再校验真正的仙缘 / 结契契机
  for (const { cid, prevAff } of affNoticeCandidates) {
    const comp = next.companions[cid];
    const def = registry.companions[cid];
    if (!comp || !def || !comp.met) continue;
    if (prevAff < 30 && comp.affection >= 30 && canTriggerMilestone1(next, cid)) {
      notices.push(`【仙缘契机】可往「仙缘」与${def.name}推心深谈`);
    } else if (prevAff < 75 && comp.affection >= 75) {
      const canDao = canCommitBond(next, cid, 'dao_partner').ok;
      const canSworn = canCommitBond(next, cid, 'sworn').ok;
      if (canDao && canSworn) {
        notices.push(`【结契契机】你与${def.name}情谊已深，可往「仙缘」共定道侣或挚交之誓`);
      } else if (canSworn) {
        notices.push(`【结契契机】你与${def.name}情谊已深，可往「仙缘」共定生死挚交之誓`);
      } else if (canDao) {
        notices.push(`【结契契机】你与${def.name}情谊已深，可往「仙缘」共定此生唯一道侣之誓`);
      }
    }
  }

  if (effect.tribulationUpdate === null) {
    next.tribulation = undefined;
  } else if (effect.tribulationUpdate) {
    const tu = effect.tribulationUpdate;
    if (tu.start) {
      next.tribulation = {
        gate: tu.start.gate,
        step: 1,
        totalSteps: tu.start.totalSteps,
        stability: getStabilityAfterShock(next, tu.start.gate, tu.start.initialStability),
        approach: tu.start.approach,
        omen: isOmenGate(tu.start.gate)
          ? deriveTribulationOmen(next, tu.start.gate, tu.start.approach)
          : undefined,
        notes: tu.start.note ? [tu.start.note] : [],
      };
    }
    if (next.tribulation) {
      const { gate, omen } = next.tribulation;
      if (!omen && isOmenGate(gate)) {
        next.tribulation.omen = getTribulationOmen(state, gate);
      }
      if (tu.advanceStep !== undefined) {
        next.tribulation.step = Math.max(
          1,
          Math.min(next.tribulation.totalSteps, tu.advanceStep)
        );
      }
      if (tu.stabilityDelta) {
        next.tribulation.stability = Math.max(
          0,
          Math.min(120, next.tribulation.stability + tu.stabilityDelta)
        );
      }
      if (tu.note) {
        next.tribulation.notes.push(tu.note);
      }
    }
    if (tu.recordGrade) {
      next.breakthroughGrades = {
        ...(next.breakthroughGrades ?? {}),
        [tu.recordGrade.gate]: tu.recordGrade.grade,
      };
      notices.push(
        `${TRIBULATION_GATE_NAMES[tu.recordGrade.gate]}评定：【${TRIBULATION_GRADE_LABELS[tu.recordGrade.grade]}】`
      );
    }
    if (tu.clearAfterRecord) {
      next.tribulation = undefined;
    }
  }

  if (effect.notice) {
    if (Array.isArray(effect.notice)) {
      notices.push(...effect.notice.map((n) => interpolateText(n, next)));
    } else {
      notices.push(interpolateText(effect.notice, next));
    }
  }

  if (effect.logSummary) {
    next.historyLog.push({
      year: next.year,
      season: getSeason(next.seasonIndex),
      ageYears: getAgeYears(next.ageMonths),
      title: sceneTitle ? interpolateText(sceneTitle, next) : '尘缘纪事',
      summary: interpolateText(effect.logSummary, next),
    });
  }

  next.market = recalculateMarketPulse(next);
  next.recentNotices = notices.slice(0, 5);

  return { state: next, lifespanExceeded };
}

export function createInitialState(
  profile: PlayerProfile,
  registry: ContentRegistry
): GameState {
  const origin =
    registry.origins.find((o) => o.id === profile.originId) ?? registry.origins[0];
  const daoHeart =
    registry.daoHearts.find((d) => d.id === profile.daoHeartId) ??
    registry.daoHearts[0];
  const mortalRealm = registry.realms.mortal;

  let state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    runId: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    profile,
    year: START_YEAR,
    seasonIndex: 0,
    ageMonths: START_AGE_MONTHS,
    lifespanYears: mortalRealm.lifespanYears,
    lifespanBonus: 0,
    realm: 'mortal',
    might: origin.initialMight,
    mind: origin.initialMind,
    renown: origin.initialRenown,
    alignment: {
      righteous: origin.initialRighteous,
      worldly: origin.initialWorldly,
    },
    tags: [...origin.initialTags],
    flags: { ...(origin.initialFlags ?? {}) },
    truthClues: [],
    spiritStones: origin.initialStones,
    relics: [...(origin.initialRelics ?? [])],
    market: {
      elixirIndex: 1.0,
      artifactIndex: 1.0,
      curioIndex: 1.0,
      holdings: {},
      rumorText: '',
    },
    cave: {
      retreatCount: 0,
      totalRetreatMonths: 0,
      alchemyCount: 0,
      relicNurtures: {},
    },
    cultivation: profile.cultivationMethodId
      ? { methodId: profile.cultivationMethodId, stage: 1 }
      : { stage: 1, legacyPendingPick: true },
    breakthroughGrades: {},
    companions: makeEmptyCompanions(),
    actMajorArcs: {},
    act: 'act1',
    actBeat: 0,
    totalActions: 0,
    actionUses: {},
    actionLastTurn: {},
    activeThreads: [],
    completedThreads: [],
    completedScenes: [],
    seenRandomEvents: [],
    currentSceneId: origin.startSceneId,
    recentNotices: [],
    historyLog: [
      {
        year: START_YEAR,
        season: '春',
        ageYears: 16,
        title: '初临尘世',
        summary: `以【${origin.name}】出身踏入青岚界域，心怀「${daoHeart.name}」。`,
      },
    ],
  };

  // 应用道心初衷
  state = applyEffect(state, daoHeart.effect, registry, '道心初立').state;

  // 应用选中的开局事件
  for (const evId of profile.openingEventIds) {
    const ev = registry.openingEvents.find((e) => e.id === evId);
    if (ev) {
      state = applyEffect(state, ev.effect, registry, `开局奇遇·${ev.name}`).state;
    }
  }

  // 应用终身本命功法初阶底蕴（旧测试未传 cultivationMethodId 时保持零改动）
  if (profile.cultivationMethodId && CULTIVATION_METHODS[profile.cultivationMethodId]) {
    const methodDef = CULTIVATION_METHODS[profile.cultivationMethodId];
    if (profile.cultivationMethodId === 'ancient_hide') {
      state = applyEffect(
        state,
        {
          lifespanBonus: 6,
          mind: 2,
          logSummary: `择定终身本命功法《${methodDef.name}》，初修龟息养神，寿元底蕴略厚。`,
        },
        registry,
        `本命功法·${methodDef.name}`
      ).state;
    } else {
      state.historyLog.push({
        year: state.year,
        season: getSeason(state.seasonIndex),
        ageYears: getAgeYears(state.ageMonths),
        title: `本命功法·${methodDef.name}`,
        summary: `择定终身主修《${methodDef.name}》（${methodDef.shortTitle}），立下百载道基。`,
      });
    }
  }

  // 应用二周目「前世余烬」轻传承（至多 1 枚，默认素身轮回零加成）
  if (profile.pastLifeEmberId && PAST_LIFE_EMBERS[profile.pastLifeEmberId]) {
    const ember = PAST_LIFE_EMBERS[profile.pastLifeEmberId];
    const emberEffects: Record<string, ChoiceEffect> = {
      ember_star_sword: {
        might: 4,
        setFlags: { ember_star_sword_active: true },
        logSummary: '携前世余烬【星剑宿痕】入世，掌心犹存一缕星河剑鸣。',
      },
      ember_merchant_ledger: {
        spiritStones: 50,
        setFlags: { ember_merchant_ledger_active: true },
        logSummary: '携前世余烬【百宝旧账】入世，随身余资与辨货眼力更胜寻常。',
      },
      ember_apricot_hearth: {
        grantMarketGoods: [{ goodId: 'qingxin_herb', qty: 1, unitCost: 40 }],
        setFlags: { ember_apricot_warmth: true },
        logSummary: '携前世余烬【杏林余温】入世，行囊自生淡淡桂花药香。',
      },
      ember_star_chart: {
        mind: 6,
        setFlags: { ember_star_sense: true },
        logSummary: '携前世余烬【星图宿忆】入世，灵台澄明且对星灰异象隐有感应。',
      },
      ember_ancient_jade: {
        mind: 3,
        setFlags: { ember_jade_resonance: true },
        logSummary: '携前世余烬【古玉先鸣】入世，对前朝古玉与剑意格外亲和。',
      },
      ember_hidden_years: {
        lifespanBonus: 5,
        mind: 4,
        setFlags: { ember_hidden_years_active: true },
        logSummary: '携前世余烬【藏息余年】入世，呼吸绵长，天生多五载寿元底气。',
      },
    };
    const ef = emberEffects[ember.id];
    if (ef) {
      state = applyEffect(state, ef, registry, `前世余烬·${ember.name}`).state;
    }
  }

  state.market = recalculateMarketPulse(state);
  state.recentNotices = [
    `长明三千零一十二年 · 春，十六岁的${profile.name}启程入世`,
  ];
  return state;
}

export function evaluateChoiceRequirement(
  state: GameState,
  choice: ChoiceDefinition,
  registry: ContentRegistry
): { locked: boolean; lockReason?: string } {
  const req = choice.requirement;
  if (!req) return { locked: false };

  if (req.minSpiritStones !== undefined && state.spiritStones < req.minSpiritStones) {
    return {
      locked: true,
      lockReason: req.lockReason ?? `需灵石 ${req.minSpiritStones}`,
    };
  }
  if (req.hasRelic && !state.relics.includes(req.hasRelic)) {
    const relicName = registry.relics[req.hasRelic]?.name ?? req.hasRelic;
    return {
      locked: true,
      lockReason: req.lockReason ?? `需持有【${relicName}】`,
    };
  }
  if (req.hasTag && !state.tags.includes(req.hasTag)) {
    const tagName = registry.tags[req.hasTag]?.name ?? req.hasTag;
    return {
      locked: true,
      lockReason: req.lockReason ?? `需命格【${tagName}】`,
    };
  }
  if (req.minMight !== undefined && state.might < req.minMight) {
    return {
      locked: true,
      lockReason: req.lockReason ?? `修为底蕴不足（需 ${req.minMight}）`,
    };
  }
  if (req.minMind !== undefined && state.mind < req.minMind) {
    return {
      locked: true,
      lockReason: req.lockReason ?? `心境尚浅（需 ${req.minMind}）`,
    };
  }
  if (req.minRenown !== undefined && state.renown < req.minRenown) {
    return {
      locked: true,
      lockReason: req.lockReason ?? `声望不足（需 ${req.minRenown}）`,
    };
  }
  if (req.maxUsesInAct) {
    const scoped = `${state.act}:${req.maxUsesInAct.key}`;
    const used = state.actionUses?.[scoped] ?? 0;
    if (used >= req.maxUsesInAct.max) {
      return {
        locked: true,
        lockReason:
          req.maxUsesInAct.reason ??
          req.lockReason ??
          `此境已历数回，暂难再启（${used}/${req.maxUsesInAct.max}）`,
      };
    }
  }
  if (req.cooldownTurns) {
    const scoped = `${state.act}:${req.cooldownTurns.key}`;
    const lastTurn = state.actionLastTurn?.[scoped];
    if (
      lastTurn !== undefined &&
      (state.totalActions ?? 0) - lastTurn <= req.cooldownTurns.turns
    ) {
      return {
        locked: true,
        lockReason:
          req.cooldownTurns.reason ?? req.lockReason ?? '方才行过此事，须过些时日再议',
      };
    }
  }
  if (req.custom) {
    const res = req.custom(state);
    if (!res.ok) {
      return { locked: true, lockReason: res.reason ?? req.lockReason ?? '条件未成' };
    }
  }

  return { locked: false };
}

export function getResolvedChoices(
  state: GameState,
  scene: SceneDefinition,
  registry: ContentRegistry,
  tianjiInsight = true
): ResolvedChoice[] {
  const result: ResolvedChoice[] = [];
  for (const choice of scene.choices) {
    if (choice.visible && !choice.visible(state)) continue;
    const { locked, lockReason } = evaluateChoiceRequirement(state, choice, registry);
    const resolvedInsightTags =
      typeof choice.insightTags === 'function'
        ? choice.insightTags(state)
        : choice.insightTags;
    result.push({
      id: choice.id,
      category: choice.category,
      label: resolveTextValue(choice.label, state) ?? '',
      subtext: resolveTextValue(
        tianjiInsight ? choice.subtext : choice.blindSubtext ?? choice.subtext,
        state
      ),
      insightTags: resolvedInsightTags,
      locked,
      lockReason,
    });
  }
  return result;
}

export function drawRandomEventSceneId(
  state: GameState,
  registry: ContentRegistry,
  act: ActId,
  rng: () => number = Math.random
): string | null {
  const candidates = registry.randomEvents.filter((ev) => {
    if (ev.act !== act) return false;
    if (ev.once !== false && state.seenRandomEvents.includes(ev.sceneId)) {
      return false;
    }
    if (ev.when && !ev.when(state)) return false;
    return Boolean(registry.scenes[ev.sceneId]);
  });

  if (candidates.length === 0) return null;

  const weighted = candidates.map((ev) => ({
    ev,
    w: Math.max(1, typeof ev.weight === 'function' ? ev.weight(state) : ev.weight),
  }));
  const total = weighted.reduce((sum, item) => sum + item.w, 0);
  let roll = rng() * total;
  for (const item of weighted) {
    roll -= item.w;
    if (roll <= 0) return item.ev.sceneId;
  }
  return weighted[weighted.length - 1].ev.sceneId;
}

export interface StepResult {
  state: GameState;
  shouldCheckpoint: boolean;
  checkpointLabel?: string;
}

export function advanceChoice(
  state: GameState,
  choiceId: string,
  registry: ContentRegistry,
  rng: () => number = Math.random
): StepResult {
  if (state.pendingTransition) {
    throw new Error('Cannot pick a new choice while a transition outcome is pending.');
  }
  const scene = registry.scenes[state.currentSceneId];
  if (!scene) {
    throw new Error(`Unknown current scene: ${state.currentSceneId}`);
  }
  const choice = scene.choices.find((c) => c.id === choiceId);
  if (!choice) {
    throw new Error(`Unknown choice "${choiceId}" in scene "${scene.id}"`);
  }
  if (choice.visible && !choice.visible(state)) {
    throw new Error(`Choice "${choiceId}" is not visible in scene "${scene.id}"`);
  }
  const reqCheck = evaluateChoiceRequirement(state, choice, registry);
  if (reqCheck.locked) {
    throw new Error(`Choice "${choiceId}" is locked: ${reqCheck.lockReason}`);
  }

  const chosenLabel = resolveTextValue(choice.label, state) ?? '';
  const prose = resolveSceneProse(scene, state);
  const effect =
    typeof choice.effect === 'function' ? choice.effect(state) : choice.effect;

  let nextState = state;
  let lifespanExceeded = false;

  if (effect) {
    const applied = applyEffect(state, effect, registry, scene.title);
    nextState = applied.state;
    lifespanExceeded = applied.lifespanExceeded;
  } else {
    nextState = { ...state, recentNotices: [] };
  }

  // 标记当前场景已读，并在推进真实时间时递增行动计数（用于冷静期与节奏限制）
  const progressedTime = Boolean(effect?.timeMonths && effect.timeMonths > 0);
  if (progressedTime) {
    nextState = {
      ...nextState,
      totalActions: (nextState.totalActions ?? 0) + 1,
    };
  }
  if (!nextState.completedScenes.includes(scene.id)) {
    nextState = {
      ...nextState,
      completedScenes: [...nextState.completedScenes, scene.id],
    };
  }
  if (scene.isHub) {
    nextState = { ...nextState, hubSeen: { sceneId: scene.id, lines: prose.full } };
  }

  const defaultHubForAct = (act: ActId): string => {
    if (act === 'act1') return 'act1_qinglan_arrival';
    if (act === 'act2') return 'act2_hub';
    if (act === 'act3') return 'act3_hub';
    if (act === 'act4') return 'act4_hub';
    if (act === 'act5') return 'act5_hub';
    return 'act6_sky_gate';
  };

  // 解析下一场景
  let nextSceneId =
    typeof choice.next === 'function' ? choice.next(nextState) : choice.next;

  if (nextSceneId === '__RETURN__') {
    nextSceneId =
      nextState.pendingReturnSceneId ?? defaultHubForAct(nextState.act);
    nextState = { ...nextState, pendingReturnSceneId: undefined };
  } else if (
    nextSceneId === '__RANDOM_ACT1__' ||
    nextSceneId === '__RANDOM_ACT2__' ||
    nextSceneId === '__RANDOM_ACT3__' ||
    nextSceneId === '__RANDOM_ACT4__' ||
    nextSceneId === '__RANDOM_ACT5__'
  ) {
    const targetAct = nextSceneId.replace('__RANDOM_', '').replace('__', '').toLowerCase() as ActId;
    const drawn = drawRandomEventSceneId(nextState, registry, targetAct, rng);
    if (drawn) {
      nextSceneId = drawn;
      nextState = {
        ...nextState,
        seenRandomEvents: [...nextState.seenRandomEvents, drawn],
      };
    } else {
      nextSceneId =
        nextState.pendingReturnSceneId ?? defaultHubForAct(targetAct);
      nextState = { ...nextState, pendingReturnSceneId: undefined };
    }
  }

  // 若寿元耗尽且尚未进入结局（正在渡筑基问心劫者豁免），直接转入大限坐化结局
  const targetScene = registry.scenes[nextSceneId];
  let triggeredMortality = false;
  let dewHistoryEntry: GameState['historyLog'][number] | undefined;
  const exemptMortality =
    nextSceneId === 'act2_heart_demon' || Boolean(targetScene?.isEndingTrigger);
  if (lifespanExceeded && !exemptMortality) {
    if (nextState.relics.includes('longevity_dew') && !nextState.flags.longevity_dew_self_used) {
      const prevLifespan = nextState.lifespanYears;
      const newLifespan = prevLifespan + 20;
      const stillExceeds = getAgeYears(nextState.ageMonths) >= newLifespan;
      const dewAgeYears = stillExceeds
        ? prevLifespan
        : getAgeYears(nextState.ageMonths);
      const dewYear = stillExceeds
        ? START_YEAR + (prevLifespan - 16)
        : nextState.year;
      dewHistoryEntry = {
        year: dewYear,
        season: getSeason(nextState.seasonIndex),
        ageYears: dewAgeYears,
        title: '延寿续元',
        summary: '大限将至之际，怀中【九转延寿露】自行化气护脉，逆天续命二十载。',
      };
      nextState = {
        ...nextState,
        flags: { ...nextState.flags, longevity_dew_self_used: true },
        relics: nextState.relics.filter((r) => r !== 'longevity_dew'),
        lifespanBonus: nextState.lifespanBonus + 20,
        lifespanYears: newLifespan,
        historyLog: [...nextState.historyLog, dewHistoryEntry],
        recentNotices: [
          ...nextState.recentNotices,
          '大限将至之际，怀中【九转延寿露】自行化气护脉，续命二十载！',
        ],
      };
      if (stillExceeds) {
        nextState = {
          ...nextState,
          recentNotices: [
            ...nextState.recentNotices,
            '纵得延寿露续命二十载，此番漫长闭关仍耗尽了余寿。',
          ],
        };
        nextSceneId = 'ending_lifespan';
        triggeredMortality = true;
      }
    } else {
      nextSceneId = 'ending_lifespan';
      triggeredMortality = true;
    }
  }

  // 确认步入寿尽坐化时：钳位超寿年岁、撤销本步未竟行动的故人纪事与原行动编年，并落笔【枯骨问天】坐化编年
  if (triggeredMortality) {
    let finalAgeMonths = nextState.ageMonths;
    let finalYear = nextState.year;
    let finalSeasonIndex = nextState.seasonIndex;
    let finalAgeYears = getAgeYears(nextState.ageMonths);
    let finalNotices = nextState.recentNotices;

    if (finalAgeYears > nextState.lifespanYears) {
      const remMonths = ((nextState.ageMonths % 12) + 12) % 12;
      finalAgeMonths = nextState.lifespanYears * 12 + remMonths;
      const clampedElapsed = finalAgeMonths - START_AGE_MONTHS;
      finalYear = START_YEAR + Math.floor(clampedElapsed / 12);
      finalSeasonIndex = Math.floor((((clampedElapsed % 12) + 12) % 12) / 3);
      finalAgeYears = nextState.lifespanYears;
      const clampedDateLabel = formatCalendarDate(finalYear, finalSeasonIndex);
      finalNotices = nextState.recentNotices.map((n) =>
        n.startsWith('光阴流转：') ? `光阴流转：至寿元大限（${clampedDateLabel}）` : n
      );
    }

    const revertedCompanions = { ...nextState.companions };
    for (const cid of Object.keys(revertedCompanions) as CompanionId[]) {
      const origComp = state.companions[cid];
      const currComp = revertedCompanions[cid];
      if (origComp && currComp && currComp.chronicle.length > origComp.chronicle.length) {
        revertedCompanions[cid] = {
          ...currComp,
          chronicle: [...origComp.chronicle],
        };
      }
    }

    const isLongRetreat =
      scene.id.includes('_cultivate') ||
      scene.id.includes('breakthrough') ||
      scene.id.endsWith('_gate') ||
      effect?.trackActionKey === 'cultivate' ||
      /闭关|闭死关|静室|枯坐|破境|破关/.test(chosenLabel);

    const mortalityEntry: GameState['historyLog'][number] = {
      year: finalYear,
      season: getSeason(finalSeasonIndex),
      ageYears: finalAgeYears,
      title: '枯骨问天',
      summary: isLongRetreat
        ? '寿元耗尽、大限临头，未及破关便坐化于闭关静室。'
        : '寿元耗尽、大限临头，未及破关便气绝于问道途中。',
    };
    const finalHistoryLog = [
      ...state.historyLog,
      ...(dewHistoryEntry ? [dewHistoryEntry] : []),
      mortalityEntry,
    ];

    nextState = {
      ...nextState,
      ageMonths: finalAgeMonths,
      year: finalYear,
      seasonIndex: finalSeasonIndex,
      tribulation: undefined,
      recentNotices: finalNotices.filter(
        (n) => !n.startsWith('【仙缘契机】') && !n.startsWith('【结契契机】')
      ),
      companions: revertedCompanions,
      historyLog: finalHistoryLog,
    };
  }

  const finalScene = registry.scenes[nextSceneId];
  if (!finalScene) {
    throw new Error(`Destination scene not found: ${nextSceneId}`);
  }

  if (finalScene.isEndingTrigger) {
    nextState = {
      ...nextState,
      tribulation: undefined,
      recentNotices: nextState.recentNotices.filter(
        (n) => !n.startsWith('【仙缘契机】') && !n.startsWith('【结契契机】')
      ),
    };
  }

  const bridgeNote = choice.bridgeNote
    ? resolveTextValue(choice.bridgeNote, nextState)
    : undefined;
  if (bridgeNote !== undefined) {
    nextState = { ...nextState, lastBridgeNote: bridgeNote };
  } else if (!finalScene.isHub) {
    nextState = { ...nextState, lastBridgeNote: undefined };
  }

  // 苏知微若在奔波闭关间寿终，回到居所时总要有人把消息带到，不能悄无声息地没了
  if (finalScene.isHub && !triggeredMortality && needsSuPassingNews(nextState)) {
    nextState = {
      ...recordSuPassing(nextState),
      lastBridgeNote: `${bridgeNote ?? ''}${describeSuPassing(nextState)}`,
      recentNotices: [...nextState.recentNotices, SU_PASSING_NOTICE],
    };
  }

  // 若该选择配置了专属剧情演绎段落，则在当前页先展开演绎，再由玩家翻页步入下一场景
  let outcomeParagraphs = choice.outcome
    ? resolveParagraphs(choice.outcome, nextState)
    : [];

  if (triggeredMortality && outcomeParagraphs.length > 0) {
    const isLongRetreat = Boolean(effect?.timeMonths && effect.timeMonths >= 120);
    outcomeParagraphs = isLongRetreat
      ? [
          '你闭死关静坐石室，想再从光阴里榨出几分破境底蕴。',
          '可未及功成出关，胸口那点生机便如残烛般骤然沉下去。任你如何强压经脉，寿元大限终究到了尽头。',
        ]
      : [
          outcomeParagraphs[0],
          '可气机方动，胸口那点生机却像残烛般骤然沉下去。任你如何强压经脉，寿元大限终究到了尽头。',
        ];
  }

  if (outcomeParagraphs.length > 0) {
    const defaultContinue = finalScene.isEndingTrigger
      ? `步入终局 · ${finalScene.title}`
      : finalScene.isHub
      ? '收拢心绪，归回问途云海'
      : `继续前行 · ${finalScene.title}`;
    const continueLabel = triggeredMortality
      ? '步入终局 · 枯骨问天'
      : resolveTextValue(choice.outcomeContinueLabel, nextState) ?? defaultContinue;

    nextState = {
      ...nextState,
      pendingTransition: {
        chosenLabel,
        originParagraphs: prose.shown,
        paragraphs: outcomeParagraphs,
        continueLabel,
        nextSceneId,
        notices: nextState.recentNotices,
      },
      recentNotices: [],
    };

    return {
      state: nextState,
      shouldCheckpoint: false,
    };
  }

  nextState = {
    ...nextState,
    currentSceneId: nextSceneId,
    endingId: finalScene.isEndingTrigger ?? nextState.endingId,
  };

  return {
    state: nextState,
    shouldCheckpoint: Boolean(finalScene.checkpoint),
    checkpointLabel: finalScene.checkpointLabel ?? finalScene.title,
  };
}

export function commitTransition(
  state: GameState,
  registry: ContentRegistry
): StepResult {
  const pending = state.pendingTransition;
  if (!pending) {
    return { state, shouldCheckpoint: false };
  }
  const finalScene = registry.scenes[pending.nextSceneId];
  if (!finalScene) {
    throw new Error(`Destination scene not found: ${pending.nextSceneId}`);
  }

  const nextState: GameState = {
    ...state,
    currentSceneId: pending.nextSceneId,
    pendingTransition: undefined,
    recentNotices: [],
    endingId: finalScene.isEndingTrigger ?? state.endingId,
  };

  return {
    state: nextState,
    shouldCheckpoint: Boolean(finalScene.checkpoint),
    checkpointLabel: finalScene.checkpointLabel ?? finalScene.title,
  };
}

export function getDaoHeartSummary(state: GameState): string {
  const { righteous, worldly } = state.alignment;
  if (righteous <= -25) return '孤峭染煞';
  if (righteous >= 25 && worldly >= 10) return '侠骨入世';
  if (righteous >= 25) return '剑心清明';
  if (worldly >= 25) return '红尘长情';
  if (worldly <= -20) return '冷眼出世';
  return '审时守中';
}
