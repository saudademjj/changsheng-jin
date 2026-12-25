import {
  ChoiceEffect,
  CompanionId,
  CultivationMethodId,
  GameState,
  TribulationGateId,
  TribulationGrade,
  TribulationOmen,
} from './types';
import {
  evaluateTribulationResult,
  getMethodStage,
  getTribulationStabilityPhrase,
} from './cultivation';
import { isCompanionDeceased } from './systems';

/** 筑基只有两步，不设劫象；其余三关的第二劫各有劫象 */
export type OmenGateId = Exclude<TribulationGateId, 'foundation'>;

export function isOmenGate(gate: TribulationGateId): gate is OmenGateId {
  return gate !== 'foundation';
}

/** 第二劫压顶时先折去的稳度；对症才补得回来，不对症便要亏着进末劫 */
export const TRIBULATION_SHOCK: Record<OmenGateId, number> = {
  golden_core: 20,
  nascent_soul: 24,
  deity_transform: 28,
};

/** 应对不合劫象时，效力只剩几成 */
const MISMATCH_RATE = 0.4;
/** 上回退关摸清了关窍，重来时起势更稳 */
const RETRY_INSIGHT = 8;

/** 五部功法的破劫解招各自擅长哪一种劫象 */
const METHOD_ANSWERS: Record<CultivationMethodId, TribulationOmen> = {
  qingyun_sword: 'blaze',
  baibao_vein: 'blaze',
  qingnang_breath: 'crack',
  ancient_hide: 'crack',
  changming_star: 'echo',
};

interface OmenFactor {
  omen: TribulationOmen;
  weight: number;
  cause: string;
}

const ALIEN_FLOW = '阵中灌来的灵潮太猛，远超你一人所需。';
const ALIEN_THUNDER = '大阵聚来的雷势太盛，导入地下的，终究抵不过灌进来的。';
const DEMON_FIRE = '霸道煞气本就桀骜，如今又添了劫威。';
const NO_SHELTER = '你没有借丹宝护持，根基终究少了一层遮挡。';
const HURT_START = '起手时震伤的经脉还没长好，受不住这样的碾磨。';
const HELD_DEAR = '有人守在阵外，你越是挂念，心神越难收拢。';
const LOTUS_VEIL = '霜莲的寒华护住了外层，深处却还照应不到。';

const APPROACH_FACTORS: Record<string, OmenFactor> = {
  orthodox_elixir: {
    omen: 'blaze',
    weight: 2,
    cause: '九道丹环的药力一时化不开，尽数添作了柴薪。',
  },
  vein_array: { omen: 'blaze', weight: 3, cause: ALIEN_FLOW },
  wealth_array: { omen: 'blaze', weight: 3, cause: ALIEN_THUNDER },
  stones_array: { omen: 'blaze', weight: 3, cause: ALIEN_THUNDER },
  blood_demon: { omen: 'blaze', weight: 3, cause: DEMON_FIRE },
  cangming_sword_core: {
    omen: 'echo',
    weight: 2,
    cause: '古剑丹法牵动三千年前的剑意，连你自己的旧事也一并搅了起来。',
  },
  companion_guard: { omen: 'echo', weight: 2, cause: HELD_DEAR },
  companion: { omen: 'echo', weight: 2, cause: HELD_DEAR },
  lotus: { omen: 'crack', weight: 2, cause: LOTUS_VEIL },
  bare_force: { omen: 'crack', weight: 2, cause: NO_SHELTER },
  pure_will: { omen: 'crack', weight: 2, cause: NO_SHELTER },
  bare_force_injured: { omen: 'crack', weight: 4, cause: HURT_START },
  pure_will_injured: { omen: 'crack', weight: 4, cause: HURT_START },
};

/** 每卷席位有限，总有几桩大势注定错过；只有多错过的才算心结 */
const EXPECTED_MISSED: Record<OmenGateId, number> = {
  golden_core: 4,
  nascent_soul: 5,
  deity_transform: 6,
};

/** 各关之前，用心参悟的功法大致该到第几重 */
const EXPECTED_STAGE: Record<OmenGateId, number> = {
  golden_core: 2,
  nascent_soul: 3,
  deity_transform: 4,
};

function collectOmenFactors(
  state: GameState,
  gate: OmenGateId,
  approach?: string
): OmenFactor[] {
  const factors: OmenFactor[] = [];
  const base = approach ? APPROACH_FACTORS[approach] : undefined;
  if (base) factors.push(base);

  if (state.might >= state.mind) {
    factors.push({
      omen: 'blaze',
      weight: 2,
      cause: '这些年你修为涨得比心境快，蓄下的真元如今反成了负担。',
    });
  }
  if (state.tags.includes('blood_pill_tainted')) {
    factors.push({
      omen: 'blaze',
      weight: 2,
      cause: '早年丹毒留下的燥气，也在此时一并翻了上来。',
    });
  }

  const grades = state.breakthroughGrades ?? {};
  if (grades[gate] === 'retreated') {
    factors.push({
      omen: 'crack',
      weight: 3,
      cause: '上回退关时留下的旧伤，偏在此刻又裂开了一线。',
    });
  }
  if (Object.entries(grades).some(([g, grade]) => g !== gate && grade === 'scarred')) {
    factors.push({
      omen: 'crack',
      weight: 2,
      cause: '往年破境时落下的暗伤，原来从未真正长好。',
    });
  }
  if (getMethodStage(state) < EXPECTED_STAGE[gate]) {
    factors.push({
      omen: 'crack',
      weight: 1,
      cause: '本命功法参悟尚浅，周天里总有照应不到的地方。',
    });
  }

  const missed = Object.keys(state.flags).filter(
    (key) => key.startsWith('missed_thread_') && state.flags[key]
  ).length;
  if (missed > EXPECTED_MISSED[gate]) {
    factors.push({
      omen: 'echo',
      weight: Math.min(3, missed - EXPECTED_MISSED[gate] + 1),
      cause: '那些你没来得及插手的旧事，一桩桩都等在这里。',
    });
  }
  const companions = Object.keys(state.companions) as CompanionId[];
  const met = companions.filter((cid) => state.companions[cid].met);
  if (met.some((cid) => state.companions[cid].stance === 'estranged')) {
    factors.push({
      omen: 'echo',
      weight: 2,
      cause: '与你反目的故人隔着劫光望来，一句话也不说。',
    });
  }
  const departed = met.filter((cid) => isCompanionDeceased(state, cid));
  if (departed.length > 0) {
    factors.push({
      omen: 'echo',
      weight: departed.some((cid) => state.companions[cid].affection >= 60) ? 3 : 1,
      cause: '早已不在人世的故人坐在灯下，像是还在等你回去。',
    });
  }
  return factors;
}

/** 由此世经历推出第二劫的劫象；同分时先看根基，再看心结，最后看火候 */
export function deriveTribulationOmen(
  state: GameState,
  gate: OmenGateId,
  approach?: string
): TribulationOmen {
  const factors = collectOmenFactors(state, gate, approach);
  const score = (omen: TribulationOmen) =>
    factors.reduce((sum, f) => (f.omen === omen ? sum + f.weight : sum), 0);
  const order: TribulationOmen[] = ['crack', 'echo', 'blaze'];
  const top = order.reduce((best, omen) => (score(omen) > score(best) ? omen : best));
  return score(top) > 0 ? top : 'echo';
}

/** 旧存档可能停在第二劫而没有记下劫象，此时按当前经历补推 */
export function getTribulationOmen(
  state: GameState,
  gate: OmenGateId
): TribulationOmen {
  return (
    state.tribulation?.omen ??
    deriveTribulationOmen(state, gate, state.tribulation?.approach)
  );
}

/** 起势稳度经第二劫迎头一压之后，还剩多少 */
export function getStabilityAfterShock(
  state: GameState,
  gate: TribulationGateId,
  initialStability: number
): number {
  if (!isOmenGate(gate)) return initialStability;
  const retry = state.breakthroughGrades?.[gate] === 'retreated' ? RETRY_INSIGHT : 0;
  return Math.max(0, initialStability + retry - TRIBULATION_SHOCK[gate]);
}

/** 硬闯时底蕴够厚只保起手不受伤；第二劫还要压去一截，提示须按压过之后的稳度说话 */
export function hintBareStart(
  state: GameState,
  gate: OmenGateId,
  initialStability: number
): string {
  const { tone } = getTribulationStabilityPhrase(
    getStabilityAfterShock(state, gate, initialStability)
  );
  const lead = '以你眼下的修为与心境，起手不致受伤；';
  if (tone === 'danger') return `${lead}只是不借丹宝遮挡，次劫压下来便是险境，须认准劫象应对。`;
  if (tone === 'warm') return `${lead}次劫压下来也还撑得住，只是须认准劫象应对。`;
  return `${lead}次劫压下来仍有余力。`;
}

/** 末劫没能渡过而退关的承接语：无论自己收手还是被逼退，回到居所都要有个交代 */
const FORCED_RETREAT_NOTES: Record<OmenGateId, string> = {
  golden_core:
    '结丹末劫丹势难续，你带伤退关。四载疗养后灵脉渐稳，待火候再足，便可重叩金丹。',
  nascent_soul:
    '元婴末劫雷势难驯，你带伤退下雷台。六载疗养后气脉渐复，待底蕴再厚，便可重登雷台。',
  deity_transform:
    '化神末劫星潮难合，你带伤退下绝巅。八载调息后元婴渐复，待根基再固，便可重登问道台。',
};

export function describeForcedRetreat(state: GameState, gate: OmenGateId): string {
  return state.breakthroughGrades?.[gate] === 'retreated' ? FORCED_RETREAT_NOTES[gate] : '';
}

const OMEN_SIGNS: Record<OmenGateId, Record<TribulationOmen, string>> = {
  golden_core: {
    blaze:
      '丹火烧得太旺了。赤焰一层叠着一层往上蹿，丹胚边缘已泛起焦色，再添一分外力都嫌多。',
    crack:
      '火势你还压得住，可丹胚每转一周，深处便传来一声极轻的细响，像薄冰受了脚步。',
    echo:
      '丹火虽烈，丹胚却还安稳，先乱的是你自己：火光里浮出旧日面孔，手上法诀竟慢了半拍。',
  },
  nascent_soul: {
    blaze:
      '主雷来得太密，前一道还没化开，后一道已灌进经脉，紫府里涨得几乎容不下。',
    crack:
      '雷势尚在你意料之中，可元婴每受一击，眉心便多出一线细痕，灵光从那里一点点漏出去。',
    echo:
      '雷声忽然像是隔得很远，耳边响起的却是旧日人声。初生元婴四下张望，竟像是在寻什么人。',
  },
  deity_transform: {
    blaze:
      '罡雷并作一股，仍像嫌不够似的向你一人倾泻。元婴通体灼亮，再满一分便要溢出来。',
    crack:
      '罡雷之威你还接得住，只是元婴与肉身相连之处隐隐作响，一道细隙正随雷声缓缓张开。',
    echo:
      '雷海当中忽然静了。数百载旧事逐一浮上来，你的神魂本该向外舒展，却频频回头。',
  },
};

/** 第二劫正文：劫象与它的来由 */
export function describeTribulationOmen(state: GameState, gate: OmenGateId): string {
  const omen = getTribulationOmen(state, gate);
  const cause = collectOmenFactors(state, gate, state.tribulation?.approach)
    .filter((f) => f.omen === omen)
    .sort((x, y) => y.weight - x.weight)[0]?.cause;
  return `${OMEN_SIGNS[gate][omen]}${cause ?? '你以为早已放下的事，原来只是许久没有想起。'}`;
}

export function getMethodAnswer(state: GameState): TribulationOmen {
  const methodId = state.cultivation?.methodId ?? state.profile.cultivationMethodId;
  return methodId ? METHOD_ANSWERS[methodId] : 'echo';
}

const ANSWER_KINDS: Record<TribulationOmen, string> = {
  blaze: '泄势',
  crack: '养隙',
  echo: '守心',
};

/** 本命解招长于哪一路，写进选项说明供人对照劫象 */
export function describeMethodAnswer(state: GameState): string {
  return `此招长于${ANSWER_KINDS[getMethodAnswer(state)]}。`;
}

/** 第二劫应对：合乎劫象则效力完整，不合则大打折扣 */
export function answerTribulation(
  state: GameState,
  gate: OmenGateId,
  answer: TribulationOmen,
  fullGain: number,
  note: string
): NonNullable<ChoiceEffect['tribulationUpdate']> {
  const matched = getTribulationOmen(state, gate) === answer;
  return {
    advanceStep: 3,
    stabilityDelta: matched ? fullGain : Math.round(fullGain * MISMATCH_RATE),
    note,
  };
}

const ANSWER_ECHOES: Record<
  OmenGateId,
  Record<TribulationOmen, { matched: string; missed: string }>
> = {
  golden_core: {
    blaze: {
      matched: '过旺的火势泄去大半，丹胚边缘的焦色慢慢褪尽，炉火重新听你使唤。',
      missed: '可那股过旺的火势并未泄去，只是暂且压住，仍在经脉里闷烧。',
    },
    crack: {
      matched: '深处的细响终于停了。裂隙弥合之处，反倒比别处更坚实。',
      missed: '可丹胚深处的细响并没有停，每转一周，便又轻轻裂开一丝。',
    },
    echo: {
      matched: '火光里的面孔一张张淡去，你手上的法诀重新稳了下来。',
      missed: '可火光里的面孔还在。力气使得再足，也照不到你心里乱着的那一处。',
    },
  },
  nascent_soul: {
    blaze: {
      matched: '涌塞在经脉里的雷光找到了去处，紫府一下子松快许多。',
      missed: '可后头的雷光仍在往经脉里灌，紫府胀痛半分未减。',
    },
    crack: {
      matched: '元婴眉心那道细痕渐渐收拢，漏出去的灵光也一点点回来了。',
      missed: '可元婴眉心的细痕仍在，灵光还是一丝丝往外漏。',
    },
    echo: {
      matched: '旧日人声渐渐低下去，元婴收回目光，安安静静合上了眼。',
      missed: '可元婴并没有理会雷声，仍旧循着旧日人声四下张望。',
    },
  },
  deity_transform: {
    blaze: {
      matched: '满溢的雷光有了出口，元婴的灼亮收敛下来，像灯芯剪去了一截。',
      missed: '可罡雷只是换了个方向涌来，元婴依旧灼亮得几乎要溢开。',
    },
    crack: {
      matched: '那道细隙停在原处，随后一点点合拢，元婴与肉身重又连成一体。',
      missed: '可那道细隙并未停下，雷声每响一回，它便再张开一线。',
    },
    echo: {
      matched: '旧事仍在，却不再牵扯你。神魂不再回头，缓缓朝着星河舒展。',
      missed: '可你的神魂仍在频频回头，雷海再响，也盖不过那些旧事。',
    },
  },
};

/** 应对之后的回响，让人看得出这一步是否对症 */
export function describeAnswerEcho(
  state: GameState,
  gate: OmenGateId,
  answer: TribulationOmen
): string {
  const omen = getTribulationOmen(state, gate);
  const echo = ANSWER_ECHOES[gate][omen];
  return omen === answer ? echo.matched : echo.missed;
}

export function getAnswerTag(
  state: GameState,
  gate: OmenGateId,
  answer: TribulationOmen
): string {
  return getTribulationOmen(state, gate) === answer ? '正应此劫' : '不对此症 · 效力大减';
}

/** 末劫取舍：争上品，或只求安稳成境 */
export type FinaleStance = 'strive' | 'settle';

const STRIVE_FLAWLESS_AT: Record<OmenGateId, number> = {
  golden_core: 78,
  nascent_soul: 80,
  deity_transform: 82,
};
const SETTLE_SUPPORT = 16;

/** 没有秘闻印证时，争上品能倚仗的只有心境 */
export function getHeartSupport(state: GameState, gate: OmenGateId): number {
  if (gate === 'golden_core') return Math.min(10, Math.floor(state.mind / 12));
  if (gate === 'nascent_soul') return Math.min(12, Math.floor(state.mind / 16));
  return Math.min(12, Math.floor(state.mind / 22));
}

export function resolveTribulationFinale(
  state: GameState,
  gate: OmenGateId,
  stance: FinaleStance,
  support = 0
): TribulationGrade | 'fatal' {
  const stability = state.tribulation?.stability ?? 50;
  if (stance === 'settle') {
    return evaluateTribulationResult(stability + SETTLE_SUPPORT, {
      flawlessAt: Number.POSITIVE_INFINITY,
      steadyAt: 62,
      scarredAt: 46,
      fatalFloor: 0,
    });
  }
  const flawlessAt = STRIVE_FLAWLESS_AT[gate];
  return evaluateTribulationResult(stability + support, {
    flawlessAt,
    steadyAt: flawlessAt - 8,
    scarredAt: flawlessAt - 24,
    fatalFloor: 32,
  });
}

const FINALE_FORECASTS: Record<TribulationGrade | 'fatal', string> = {
  flawless: '推演：以眼下的稳度，可成【上品无瑕】。',
  steady: '推演：眼下只够平稳成境，争不到上品。',
  scarred: '推演：眼下稳度不足，成境也要落下暗伤。',
  retreated: '推演：眼下稳度太低，只能带伤退关。',
  fatal: '推演：气海将溃，强争必致身陨。',
};

/** 末劫之后要耗去的年月；两种模式的提示都从这里取，免得成境闭关几十载却没人提过 */
const FINALE_SPANS: Record<OmenGateId, { settle: string; heal: string }> = {
  golden_core: { settle: '十余载', heal: '四载' },
  nascent_soul: { settle: '二三十载', heal: '六载' },
  deity_transform: { settle: '三十载以上', heal: '八载' },
};

/** 推演开启时，末劫取舍的结果预判 */
export function forecastTribulationFinale(
  state: GameState,
  gate: OmenGateId,
  stance: FinaleStance,
  support = 0
): string {
  const result = resolveTribulationFinale(state, gate, stance, support);
  const forecast =
    stance === 'settle' && result === 'steady'
      ? '推演：以眼下的稳度，可平稳成境。'
      : FINALE_FORECASTS[result];
  if (result === 'fatal') return forecast;
  return result === 'retreated'
    ? `${forecast}疗伤须${FINALE_SPANS[gate].heal}。`
    : `${forecast}成境后稳固根基须${FINALE_SPANS[gate].settle}。`;
}

function hintFinaleSpan(gate: OmenGateId): string {
  return `成境后稳固根基须${FINALE_SPANS[gate].settle}，退关疗伤须${FINALE_SPANS[gate].heal}。`;
}

/** 闭关模式下，求稳一路的得失与年月 */
export function hintSettleFinale(gate: OmenGateId): string {
  return `求稳之选：不争上品。火候若差得太远，仍会落下暗伤或带伤退关。${hintFinaleSpan(gate)}`;
}

/** 闭关模式只说得失，唯独必死之局明言在先 */
export function hintStriveFinale(
  state: GameState,
  gate: OmenGateId,
  support = 0
): string {
  return resolveTribulationFinale(state, gate, 'strive', support) === 'fatal'
    ? '你眼下气海将溃，强争必致身陨。'
    : `成则上品无瑕；火候若差，轻则落下暗伤，重则带伤退关。${hintFinaleSpan(gate)}`;
}
