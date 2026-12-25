import {
  ChoiceEffect,
  CompanionId,
  GameState,
  RandomEventDefinition,
  RealmId,
  SceneDefinition,
} from '../engine/types';
import { getAgeYears, toChineseYearNumber } from '../engine/time';
import {
  getInvestigationProgress,
  getOvermatchProfile,
  hasCherishedTies,
  hasDeepBond,
  isActiveDaoPartner,
  isDaoPartner,
  isNascentSoulRealm,
  isSuZhiweiDeceased,
} from '../engine/systems';
import {
  getCultivationMethodDef,
  getMaxNurturedRelicLevel,
  getMethodStage,
  getMethodTribulationBonus,
} from '../engine/cultivation';
import {
  answerTribulation,
  describeAnswerEcho,
  describeForcedRetreat,
  describeMethodAnswer,
  describeTribulationOmen,
  forecastTribulationFinale,
  getAnswerTag,
  getHeartSupport,
  getMethodAnswer,
  hintBareStart,
  hintSettleFinale,
  hintStriveFinale,
  resolveTribulationFinale,
  TRIBULATION_SHOCK,
  type FinaleStance,
} from '../engine/tribulation';

const BASE_COMPANION_IDS: CompanionId[] = [
  'shen_qingshuang',
  'xie_wujiu',
  'cang_ming',
];

function nascentRealmLabel(realm: RealmId): string {
  if (realm === 'nascent_soul_peak') return '元婴圆满';
  if (realm === 'nascent_soul_late') return '元婴后期';
  if (realm === 'nascent_soul_mid') return '元婴中期';
  return '元婴初期';
}

function nextNascentRealm(state: GameState): RealmId {
  if (state.realm === 'nascent_soul_early') return 'nascent_soul_mid';
  if (state.realm === 'nascent_soul_mid') return 'nascent_soul_late';
  return 'nascent_soul_peak';
}

function isCangMingSealed(state: GameState): boolean {
  return Boolean(state.flags.cangming_sealed || state.flags.act4_cangming_sealed);
}

function isCangMingReborn(state: GameState): boolean {
  return state.tags.includes('cangming_reborn') && !isCangMingSealed(state);
}

function isSuImmortal(state: GameState): boolean {
  return Boolean(
    state.companions.su_zhiwei.met &&
      Boolean(state.flags.su_zhiwei_immortal_dao) &&
      !isHostileCompanion(state, 'su_zhiwei') &&
      !isSuZhiweiDeceased(state) &&
      !state.flags.su_zhiwei_passed &&
      !state.companions.su_zhiwei.deceased
  );
}

function getAllActiveCompanionIds(state: GameState): CompanionId[] {
  return isSuImmortal(state)
    ? [...BASE_COMPANION_IDS, 'su_zhiwei']
    : BASE_COMPANION_IDS;
}

function isLoyalCompanion(state: GameState, id: CompanionId): boolean {
  if (id === 'cang_ming' && isCangMingSealed(state)) return false;
  if (id === 'su_zhiwei' && !isSuImmortal(state)) return false;
  const c = state.companions[id];
  if (!c.met || c.stance === 'estranged' || c.stance === 'rival') return false;
  if (id === 'cang_ming' && state.flags.cangming_distrusted && c.affection < 20) {
    return false;
  }
  return c.stance === 'confidant' || c.stance === 'bonded' || c.affection >= 20;
}

function isHostileCompanion(state: GameState, id: CompanionId): boolean {
  const c = state.companions[id];
  return c.met && (c.stance === 'estranged' || c.stance === 'rival');
}

function getSnowFoes(state: GameState): CompanionId[] {
  return BASE_COMPANION_IDS.filter((id) => {
    if (!isHostileCompanion(state, id)) return false;
    if (id === 'cang_ming') return isCangMingReborn(state);
    return true;
  });
}

function isSuZhiweiAliveInAct5(state: GameState): boolean {
  return Boolean(state.companions.su_zhiwei.met && !isSuZhiweiDeceased(state));
}

function shouldAutoPassSuInAct5(state: GameState): boolean {
  if (state.flags.su_zhiwei_immortal_dao) return false;
  return Boolean(
    getAgeYears(state.ageMonths) >= 135 &&
      state.flags.su_zhiwei_saved_longlife &&
      !state.flags.act4_mortal_truth_found &&
      // 死讯已在别处说过，便不再报第二回
      !state.flags.su_passing_told &&
      !state.flags.su_zhiwei_passed &&
      !state.companions.su_zhiwei.deceased
  );
}

function isShenLeftSect(state: GameState): boolean {
  return Boolean(
    state.flags.shen_left_sect ||
      state.flags.shen_freed_from_sect ||
      state.flags.shen_saved_from_sect
  );
}

function journeySpanZai(state: GameState): string {
  const years = Math.max(10, getAgeYears(state.ageMonths) - 16);
  if (years < 70) return '数十载';
  if (years <= 150) return '百余载';
  if (years <= 280) return '两百余载';
  return '数百载';
}

function journeySpanNian(state: GameState): string {
  const years = Math.max(10, getAgeYears(state.ageMonths) - 16);
  if (years < 70) return '数十年';
  if (years <= 150) return '百余年';
  if (years <= 280) return '两百余年';
  return '数百年';
}

function knowsEarthTideLore(state: GameState): boolean {
  return Boolean(
    state.relics.includes('mortal_hearth_talisman') ||
      state.truthClues.includes('clue_mortal_blindspot') ||
      state.truthClues.includes('clue_mortal_bloodline')
  );
}

function isPactPublicInAct3(state: GameState): boolean {
  return Boolean(
    state.truthClues.includes('clue_alliance_pact') && !state.flags.act3_sect_compromise
  );
}

function hasSuMedicalCodex(state: GameState): boolean {
  return Boolean(
    state.companions.su_zhiwei.met &&
      !isHostileCompanion(state, 'su_zhiwei') &&
      !state.flags.left_qingzhou_coldly &&
      (state.flags.act3_hearth_done ||
        state.relics.includes('mortal_hearth_talisman') ||
        state.truthClues.includes('clue_mortal_blindspot') ||
        state.completedThreads.includes('thread_act3_hearth'))
  );
}

function knowsStarSeaTruth(state: GameState): boolean {
  return state.truthClues.length >= 3 || state.relics.includes('ascension_ledger');
}

/** 进入本卷之前便已知晓：飘落的灰烬是星海彼岸寄回的家书 */
function knewAshLetters(state: GameState): boolean {
  return (
    ['clue_changming_night', 'clue_tianji_portal', 'clue_zhantian_remnant'].some((id) =>
      state.truthClues.includes(id)
    ) || state.relics.includes('ascension_ledger')
  );
}

function isSuWarm(state: GameState): boolean {
  return (
    state.companions.su_zhiwei.met &&
    state.companions.su_zhiwei.affection >= 10 &&
    !state.flags.left_qingzhou_coldly
  );
}

function getBondedCompanions(state: GameState): CompanionId[] {
  return getAllActiveCompanionIds(state).filter(
    (id) =>
      isLoyalCompanion(state, id) &&
      (hasDeepBond(state, id) || state.companions[id].affection >= 75)
  );
}

function getPhysicalLoyalAllies(state: GameState): CompanionId[] {
  return getAllActiveCompanionIds(state).filter((id) => {
    if (!isLoyalCompanion(state, id)) return false;
    if (id === 'cang_ming') return isCangMingReborn(state);
    return true;
  });
}

function hasJadeLoyalCangMing(state: GameState): boolean {
  return isLoyalCompanion(state, 'cang_ming') && !isCangMingReborn(state);
}

function companionDisplayName(id: CompanionId): string {
  if (id === 'shen_qingshuang') return '沈清霜';
  if (id === 'xie_wujiu') return '谢无咎';
  if (id === 'su_zhiwei') return '苏知微';
  return '苍溟';
}

function formatNameList(names: string[]): string {
  return names.join('、');
}

/** 已能亲身同行的道侣；仍在断玉里的苍溟、留守青州的苏知微不算 */
function getPhysicalPartner(state: GameState): CompanionId | undefined {
  return getPhysicalLoyalAllies(state).find((id) => isActiveDaoPartner(state, id));
}

/** 带上道侣名分的故人名单；道侣排在最后，免得「道侣某某、某某」读成有两位道侣 */
function titledNames(state: GameState, ids: CompanionId[]): string {
  return formatNameList(
    [...ids]
      .sort(
        (a, b) =>
          Number(isActiveDaoPartner(state, a)) - Number(isActiveDaoPartner(state, b))
      )
      .map((id) =>
        isActiveDaoPartner(state, id)
          ? `道侣${companionDisplayName(id)}`
          : companionDisplayName(id)
      )
  );
}

/** 雪夜了断旧怨之后，草庐里还有谁在等 */
function snowNightHearth(state: GameState): string {
  const partner = getPhysicalPartner(state);
  if (partner) return `草庐窗上还亮着灯，${companionDisplayName(partner)}正立在门边等你。`;
  const allies = getPhysicalLoyalAllies(state);
  if (allies.length > 0) {
    return `草庐窗上还亮着灯，${formatNameList(allies.map(companionDisplayName))}还在炉边等你回去。`;
  }
  if (hasJadeLoyalCangMing(state)) return '草庐窗上还亮着灯，案头断玉的青光也还没有熄。';
  if (isSuWarm(state)) return '草庐窗上还亮着灯，案头那包秋桂的香气，隔着风雪也闻得见。';
  return '草庐窗上还亮着灯。';
}

/** 无宝硬渡化神的起手稳度：选项提示与实际结算共用一处 */
function getDeityBareStart(strong: boolean): number {
  return strong ? 52 : 34;
}

/** 化神末劫结算：品阶由末劫取舍与稳度而定 */
function resolveDeityFinale(s: GameState, stance: FinaleStance, support = 0): ChoiceEffect {
  const res = resolveTribulationFinale(s, 'deity_transform', stance, support);
  if (res === 'fatal') {
    return {
      timeMonths: 24,
      setFlags: { deity_trib_outcome: 'fatal' },
      tribulationUpdate: null,
      logSummary: '化神末关气海将溃仍强争上品，神魂溃散，终陨问道绝巅。',
    };
  }
  if (res === 'retreated') {
    return {
      timeMonths: 96,
      might: -10,
      mind: 5,
      setFlags: { deity_trib_outcome: 'retreated' },
      tribulationUpdate: {
        recordGrade: { gate: 'deity_transform', grade: 'retreated' },
        clearAfterRecord: true,
      },
      logSummary: '化神末劫神魂微震，果断收魂带伤退关，蛰伏八载再备合道。',
    };
  }
  return {
    timeMonths: Number(s.flags.deity_retreat_months ?? 360),
    might: res === 'flawless' ? 18 : res === 'steady' ? 10 : -4,
    mind: res === 'flawless' ? 18 : res === 'steady' ? 10 : -2,
    setRealm: 'deity_transform',
    setAct: 'act6',
    addTags: ['deity_dao'],
    setFlags: {
      deity_trib_outcome: res,
      deity_pure_injured: res === 'scarred' || Boolean(s.flags.deity_pure_injured),
    },
    tribulationUpdate: {
      recordGrade: { gate: 'deity_transform', grade: res },
      clearAfterRecord: true,
    },
    logSummary:
      res === 'flawless'
        ? '上品无瑕渡过化神大劫，寿逾两千载步入【化神问道】！'
        : res === 'scarred'
        ? '带伤险渡化神大劫，虽损几分元气终证【化神问道】。'
        : '平稳渡过化神大劫，合道大成步入【化神问道】，静候古天门洞开！',
  };
}

export const ACT56_SCENES: Record<string, SceneDefinition> = {
  // ==================== 卷五开篇 · 星潮将起 ====================
  act5_opening: {
    id: 'act5_opening',
    act: 'act5',
    title: '星潮将起',
    subtitle: (s) =>
      knowsStarSeaTruth(s)
        ? '卷五 · 星潮将起（三千年灵潮将复）'
        : '卷五 · 星潮将起（九霄异象初显）',
    location: '青州北巅 · 望天台',
    checkpoint: true,
    checkpointLabel: '卷五初启 · 元婴观星潮',
    paragraphs: [
      (s) => {
        const retreatMonths = Number(s.flags.nascent_retreat_months ?? 0);
        const spanPhrase =
          retreatMonths >= 240
            ? '碎丹成婴后的二十余载寒暑终于落幕。'
            : '碎丹成婴后的漫长闭关终于落幕。';
        return `${spanPhrase}你出关推开石门，抬头便望见苍穹正中横亘着一道流光澄澈的星河霓光。白日里它如云海银虹，入夜后则透出浩瀚苍茫的域外星辉，不时有细碎温热的银灰光屑如雪飘落山河——九州万里无一处看不见这三千年一遇的天门星潮。`;
      },
      (s) =>
        knowsStarSeaTruth(s)
          ? '元婴神识放开五百里，山河气象一览无余。持续三千年的灵潮低谷正走到最后拐点，各地浅脉虽一时紧绷，却隐隐透出回春脉动；而云端飘落的灰白星屑经神识细辨，竟隐约残留着彼岸前辈笔墨的余韵。三千载星海归航之期，落到了这一代人头上。'
          : '元婴神识放开五百里，山河气象一览无余。持续三千年的灵潮低谷正走到最后拐点，各地浅脉紧绷，诸多小宗门暂闭外山观望天象。席卷九州的天门星潮异象，落到了这一代人头上。',
      {
        when: (s) => s.tags.includes('spirit_eyes'),
        text: '你双目微灼，天生异瞳望穿铅云：年少时暮色里偶见的那几缕淡青游丝，此刻正与九霄星光遥遥呼应，隐约勾勒出九州九座上古接引阵的宏阔星图。',
      },
      {
        when: (s) => isCangMingReborn(s) && isLoyalCompanion(s, 'cang_ming'),
        text: (s) =>
          `石阶尽头，重塑真身的苍溟负手仰望九霄星河，衣袂被高空清风吹得猎猎作响。“和长明元年那夜一模一样，”他声音低沉而透着久违的笑意，“星潮回转，古天门即将重开。${
            knowsStarSeaTruth(s)
              ? '当年我留守下界没来得及点亮的归航古阵，这一回终于等到时机了。'
              : '当年我在下头仰着脖子看了一夜，这一回，总不能还只是看着。'
          }”`,
      },
      {
        when: (s) =>
          !isCangMingReborn(s) &&
          !isCangMingSealed(s) &&
          isLoyalCompanion(s, 'cang_ming'),
        text: (s) =>
          `袖中焦黑断玉发烫得温热颤鸣，苍溟沉朗的嗓音在识海深处响起：“别发愣了，这就是长明元年那晚的天色！三千年灵潮低谷将尽，古天门要开了${
            knowsStarSeaTruth(s)
              ? '——彼岸那帮老家伙寄了三千年的家书，这回咱们得替他们点亮归航古阵。'
              : '。那一夜的旧事说来话长，你先把眼前的路走稳，本座自会一件件说给你听。'
          }”`,
      },
      {
        when: (s) => isCangMingSealed(s),
        text: '袖中那枚被你亲手重印深封的【焦黑断玉】彻底沉寂冰冷，任凭头顶星河翻涌，再无半缕残识回声。',
      },
      {
        when: (s) => isLoyalCompanion(s, 'shen_qingshuang'),
        text: (s) =>
          isShenLeftSect(s)
            ? '案头压着一封霜梅暗印剑札，是沈清霜托灵鹤连夜递来的。信末只淡淡附了一句，她亦已于寒崖破丹成婴、霜剑初成；正文仅有两行墨字：仙盟已发青铜钟帖，定于近岁在中州天柱残峰召开九州群雄会，守旧与拓荒两派必见分晓，她已提前动身赴约，请你在峰下旧松林会合。'
            : '案头压着一封青云密信，是沈清霜托灵鹤连夜递来的。信末只淡淡附了一句，她亦已于剑阁闭关破丹成婴、霜剑初成；正文仅有两行墨字：仙盟已发青铜钟帖，定于近岁在中州天柱残峰召开九州群雄会，守旧与拓荒两派必见分晓，她已提前动身赴约，请你在峰下旧松林会合。',
      },
      {
        when: (s) => isLoyalCompanion(s, 'xie_wujiu'),
        text: '窗格里插着一枚百宝斋火漆急笺。谢无咎虽止步金丹后期，却执掌百宝总号百年积攒的商盟公仓与阵器底蕴；他在信中算得明白：星潮将启之际，玄霄大长老正召集九州元婴老祖赴天柱残峰议事，意图借古阵再次封锁天门旧闻、固守九州，正需你我当众亮明实据。',
      },
      {
        when: (s) => isSuImmortal(s),
        text: (s) =>
          `望天台青石案旁，一袭青衫的苏知微正替你温着一壶新焙桂花茶。虽已历经两百余载春秋，青囊证道的她眉眼仍清丽安然，望着漫天飘落的微暖星屑轻声一笑：“方才我用银针探过一星落灰，${
            knowsStarSeaTruth(s)
              ? '里头竟真藏着三千年前远行先贤报平安的灵墨。待你整顿好行囊，我陪你同去中州看看这场星海大潮。'
              : '竟还是温的，不像寻常劫灰，来历我也说不准。待你整顿好行囊，我陪你同去中州看看这场大潮。'
          }”`,
      },
      {
        when: (s) =>
          s.companions.su_zhiwei.met &&
          !isSuImmortal(s) &&
          (Boolean(s.flags.su_auto_passed_act5_opening) || shouldAutoPassSuInAct5(s)),
        text: (s) =>
          getAgeYears(s.ageMonths) >= 120
            ? '案角另压着一封自青州槐阴辗转递来的素笺。你闭关成婴这段漫长光阴里，苏知微终究走完尘世百年高寿，已于槐阴古碑旁的药庐安然辞世，临终前将《青囊医典》与青州杏林暖灯尽数托付给了阿芸一脉传人。'
            : '案角另压着一封自青州槐阴辗转递来的素笺。你闭关成婴这段漫长光阴里，苏知微终究走完尘世高寿，已于槐阴古碑旁的药庐安然辞世，临终前将《青囊医典》与青州杏林暖灯尽数托付给了徒弟阿芸。',
      },
      {
        when: (s) =>
          s.companions.su_zhiwei.met &&
          !isSuImmortal(s) &&
          (s.relics.includes('mortal_hearth_talisman') ||
            s.relics.includes('qingzhou_silver_needle')),
        text: (s) => {
          const hasNeedle = s.relics.includes('qingzhou_silver_needle');
          const hasSeal = s.relics.includes('mortal_hearth_talisman');
          const itemLabel =
            hasNeedle && hasSeal
              ? '紫檀针匣与温润古印'
              : hasNeedle
              ? '紫檀针匣'
              : '温润古印';
          const knowsLore =
            hasSeal ||
            s.truthClues.includes('clue_mortal_blindspot') ||
            s.truthClues.includes('clue_mortal_bloodline') ||
            s.completedThreads.includes('thread_qingzhou_plague') ||
            s.completedThreads.includes('thread_act3_hearth');
          return knowsLore
            ? `你低头触碰怀中旧物，${itemLabel}还残留着极淡的干桂花气。算来自青州杏林初见，早已隔了几世光阴。凡人一生不过寒暑几十回，唯有她留下的那部《青囊医典》与温脉医理，在这星潮翻涌的夜色里仍透着一丝令人心安的暖意。`
            : `你低头触碰怀中旧物，${itemLabel}还残留着极淡的干桂花气。算来自青州杏林初见，早已隔了几世光阴。凡人一生不过寒暑几十回，唯当年杏林那盏暖黄药火，在这星潮夜色里仍透着一丝令人心静的余温。`;
        },
      },
    ],
    choices: [
      {
        id: 'act5_open_sword_resolve',
        label: '敛起元婴锋芒，静修五载理顺中州群雄会与终战筹谋',
        subtext: (s) =>
          knowsStarSeaTruth(s)
            ? '拼合漫天落灰记入【沧溟星海与归书余烬】，步入星潮终局筹谋。'
            : '收摄元婴心神，静修五载后步入星潮终局筹谋。',
        insightTags: (s) =>
          knowsStarSeaTruth(s)
            ? ['耗时五载', '得秘闻【沧溟星海与归书余烬】', '修为与心境']
            : ['耗时五载', '步入星潮将起', '修为与心境'],
        effect: (s) => {
          const knows = knowsStarSeaTruth(s);
          const autoPassSu = shouldAutoPassSuInAct5(s);
          return {
            timeMonths: 60,
            might: 8,
            mind: 8,
            setRealm: isNascentSoulRealm(s.realm) ? s.realm : 'nascent_soul_early',
            addTags: ['nascent_soul_dao'],
            addTruthClues: knows ? ['clue_furnace_cycle'] : undefined,
            activateThreads: ['thread_act5_summit', 'thread_act5_eve'],
            ...(autoPassSu
              ? {
                  setFlags: { su_zhiwei_passed: true },
                  companionUpdates: {
                    su_zhiwei: {
                      markDeceased: true,
                      chronicle:
                        '你于卷四错过槐阴末面，待元婴出关时，她已于槐阴药庐安然辞世，余灯与医典交由阿芸一脉续燃。',
                    },
                  },
                }
              : {}),
            logSummary: knows
              ? '元婴出关目睹九霄星潮，拼合漫天星灰残笺证实【沧溟星海与归书余烬】，启程谋划归航大局。'
              : '元婴出关目睹九霄星潮异象，静修五载后启程赴中州筹谋大局。',
          };
        },
        outcome: [
          (s) => {
            const lead = '你深吸一口带着微暖星辉的山风，将五百里神识收回丹田。';
            if (knowsStarSeaTruth(s)) {
              return knewAshLetters(s)
                ? `${lead}从前经手的残笺不过零星几笔，这一回漫天落灰拼在一处，断开的字句头尾相接，竟连成了整封整封的信。有人问故乡的雨，有人画来时的路，也有人只写了一句平安。那些烧作长生烬的家书与星图，你终于头一回读全了。`
                : `${lead}指尖拈起几片自云端飘落的灰白星屑细细感应，竟在焦黑微尘里辨出了三千年前远行前辈写下的温润墨意——所谓长生烬，原是一封封穿越域外罡风寄回故土的家书与星图！`;
            }
            return knewAshLetters(s)
              ? `${lead}指尖拈起几片自云端飘落的灰白星屑，那点温润墨意你早已认得，正是远行前辈寄回故土的家书余烬。只是眼下残片太碎，仍拼不成句。`
              : `${lead}指尖拈起几片自云端飘落的灰白星屑，触手微温，焦黑微尘里似有极淡的墨意一闪，未及细辨便散了。来历如何，你暂且记在心里。`;
          },
          (s) =>
            `五载整备悄然而过。中州天柱峰的青铜钟声已经传遍九州，各路元婴老祖、大宗掌门与各方同道正陆续汇聚，这三千年一遇的${
              knowsStarSeaTruth(s) ? '星海' : '天门'
            }契机已在眼前。`,
        ],
        outcomeContinueLabel: '收神入局 · 步入星潮将起',
        bridgeNote: (s) =>
          knowsStarSeaTruth(s)
            ? '星河悬顶，归书余烬之谜已明，九州群雄会与化神问道俱在眼前。'
            : '星河悬顶，九霄异象大起，九州群雄会与化神问道俱在眼前。',
        next: 'act5_hub',
      },
      {
        id: 'act5_open_calm_watch',
        label: '御剑巡视青州山河五载，体察民情与灵潮脉动再定终局之策',
        subtext: (s) =>
          knowsStarSeaTruth(s)
            ? '同样可证实【沧溟星海与归书余烬】，偏重澄明心境与入世体察。'
            : '偏重澄明心境与入世体察，巡视九州山河再谋终局。',
        insightTags: (s) =>
          knowsStarSeaTruth(s)
            ? ['耗时五载', '得秘闻【沧溟星海与归书余烬】', '心境与入世']
            : ['耗时五载', '心境与入世'],
        effect: (s) => {
          const autoPassSu = shouldAutoPassSuInAct5(s);
          return {
            timeMonths: 60,
            mind: 12,
            worldly: 8,
            setRealm: isNascentSoulRealm(s.realm) ? s.realm : 'nascent_soul_early',
            addTags: ['nascent_soul_dao'],
            addTruthClues: knowsStarSeaTruth(s) ? ['clue_furnace_cycle'] : undefined,
            activateThreads: ['thread_act5_summit', 'thread_act5_eve'],
            ...(autoPassSu
              ? {
                  setFlags: { su_zhiwei_passed: true },
                  companionUpdates: {
                    su_zhiwei: {
                      markDeceased: true,
                      chronicle:
                        '你于卷四错过槐阴末面，待元婴出关时，她已于槐阴药庐安然辞世，余灯与医典交由阿芸一脉续燃。',
                    },
                  },
                }
              : {}),
            logSummary:
              '御风巡视青州山河五载，亲见星潮回春之象与人间烟火，遂归座筹谋终局。',
          };
        },
        outcome: [
          '五载御剑巡行，青云山松海在星辉下泛起久违的微翠，青州城外麦田炊烟袅袅，天生没有灵根的农家照旧春耕秋收。几片温热的灰白星屑轻轻落在稻穗上，竟化作一缕润泽草木的清露。',
          (s) => {
            if (!knowsStarSeaTruth(s)) return null;
            return knewAshLetters(s)
              ? '沿途拾得的落灰，你都收进一只玉匣。五载下来，零星字句竟拼出好几封首尾完整的家书，从前只闻其事，如今才算一字一句读过。'
              : '沿途你随手拾起几片细看，焦痕底下竟是三千年前远行前辈报平安的字迹——所谓长生烬，原是一封封寄回故土的家书与星图。';
          },
          (s) =>
            knowsStarSeaTruth(s)
              ? '这一眼让你胸中再无迟疑。待回到观星高台，是时候替这三千年未归的星海长路续上回程之灯。'
              : '这一眼让你胸中再无迟疑。待回到观星高台，是时候去弄清那道天门背后，究竟藏着什么。',
        ],
        outcomeContinueLabel: '落座高台 · 筹谋终局',
        bridgeNote: '巡罢青州山河归来，九霄星河愈发明亮，中州群雄会已在眉睫。',
        next: 'act5_hub',
      },
    ],
  },

  // ==================== 卷五枢纽 · 星潮将起 ====================
  act5_hub: {
    id: 'act5_hub',
    act: 'act5',
    title: '星潮将起',
    subtitle: (s) =>
      s.flags.act5_summit_done && s.flags.act5_eve_done
        ? '卷五 · 万事俱备，唯余化神叩门'
        : '卷五 · 星河悬顶，终局筹谋',
    location: (s) => {
      if (s.tags.includes('sky_slayer_ally')) return '中州孤峰 · 问星观星台';
      if (s.tags.includes('demonic_sovereign')) return '玄渊绝壁 · 玄渊霸殿';
      if (s.tags.includes('merchant_fame')) {
        return isLoyalCompanion(s, 'xie_wujiu')
          ? '百宝总楼 · 悬空飞檐'
          : '中州商阁 · 悬空飞檐';
      }
      return '青州北巅 · 望天草庐';
    },
    isHub: true,
    paragraphs: [
      {
        when: (s) => Boolean(s.lastBridgeNote),
        text: (s) => s.lastBridgeNote ?? '',
      },
      {
        when: () => true,
        text: (s) =>
          `转眼已是{{year}}，你今岁{{age}}岁，身具【${nascentRealmLabel(s.realm)}】法身，寿数可逾${toChineseYearNumber(s.lifespanYears)}载。苍穹正中那道星河霓光已宽如天川，每逢子夜便有细碎温热的星灰残笺随云飘落，九州九大古脉隐隐传出复苏的清越龙吟。`,
        again: '{{year}}，你今岁{{age}}岁。',
      },
      (s) => {
        const lines: string[] = [];
        const spanZai = journeySpanZai(s);
        if (s.activeThreads.includes('thread_act5_summit')) {
          lines.push(
            '【九州群雄会】中州天柱残峰已聚齐九州元婴老祖与各大宗门执事，仙盟大长老玄霄正借古阵重申封脉旧议，白玉高坛背后必藏着古天门归航星阵的枢纽。'
          );
        }
        if (s.activeThreads.includes('thread_act5_eve')) {
          const hasPhysical = getPhysicalLoyalAllies(s).length > 0;
          const hasJade = hasJadeLoyalCangMing(s);
          const hasSuLetter = isSuWarm(s) && !isSuImmortal(s);
          const hasFoes = getSnowFoes(s).length > 0;
          const remoteLabel =
            hasJade && hasSuLetter
              ? '焦黑断玉与青州远信'
              : hasJade
              ? '案头焦黑断玉'
              : '青州远信与旧物';
          lines.push(
            hasPhysical && hasFoes
              ? `【星夜前夕】瑞雪已覆九州北境，在迈出化神一步之前，那些陪你走过${spanZai}风霜的故人，或曾分道扬镳的旧敌，都在等着与你做最后一场长谈。`
              : hasPhysical
              ? `【星夜前夕】瑞雪已覆九州北境，在迈出化神一步之前，那些陪你走过${spanZai}风霜的故人正候在炉火旁，等你共做最后一场长谈。`
              : (hasJade || hasSuLetter) && hasFoes
              ? `【星夜前夕】瑞雪已覆九州北境，孤峰草庐灯火如豆。${remoteLabel}犹带暖意，门外旧敌却已递来战帖，正待你今夜一并了断。`
              : hasJade || hasSuLetter
              ? `【星夜前夕】瑞雪已覆九州北境，孤峰草庐灯火如豆。${remoteLabel}犹带暖意，正待你寒炉静夜立下最后道誓。`
              : hasFoes
              ? `【星夜前夕】瑞雪已覆九州北境，在迈出化神一步之前，昔日与你反目决裂的旧敌已在风雪外递来战帖，候着了断${spanZai}恩怨。`
              : '【星夜前夕】瑞雪已覆九州北境，孤峰草庐灯火如豆。在迈出化神一步之前，是时候独对寒炉与长剑，立下叩天门前的最后道誓。'
          );
        }
        if (lines.length === 0) {
          lines.push(
            s.truthClues.includes('clue_gate_weakness')
              ? '九州群雄会与风雪夜谈俱已尘埃落定。你已摸清天门归航古阵的九大星标，也立定了此生最后的道誓，唯余踏破化神关口，直面九霄星门。'
              : '终局筹谋已近尾声。唯余踏破化神关口，直面九霄星门。'
          );
        }
        return lines;
      },
      (s) => {
        const clueMood =
          s.truthClues.length >= 10
            ? '袖中积攒的星海秘闻已近乎拼全三千年真相，'
            : s.truthClues.length >= 6
            ? '袖中积攒的星海秘闻已拼出三千年旧事的大半轮廓，'
            : s.truthClues.length >= 3
            ? '案头零散旧录已串起几段脉络，'
            : '三千年天门旧事仍笼在薄雾之中，';
        const wealthMood =
          s.spiritStones >= 800
            ? '行囊里的灵石亦沉甸甸足堪布阵立港。'
            : s.spiritStones >= 300
            ? '手头灵石尚可周转一二。'
            : '手头灵石所剩无几，每一步筹谋皆须落在实处。';
        return [`${clueMood}${wealthMood}`, `【九州风声】${s.market.rumorText}`];
      },
    ],
    choices: [
      {
        id: 'hub5_summit',
        category: 'story',
        label: '亲赴中州天柱残峰，出席九州群雄会并探明【天门归航古阵】',
        subtext: (s) =>
          s.relics.includes('ascension_ledger') || s.truthClues.length >= 3
            ? '九州元婴齐聚白玉高坛，可亮出星账总录廓清流言、强夺星枢阵器，或暗查古阵方位（耗时约廿载）。'
            : '九州元婴齐聚白玉高坛，可伺机强夺星枢阵器，或潜入后殿暗查古阵方位（耗时约廿载）。',
        visible: (s) => s.activeThreads.includes('thread_act5_summit'),
        insightTags: ['得秘闻【天门归航古阵】', '星枢残印与阵核', '决定九州大势'],
        effect: { timeMonths: 240, beatDelta: 1 },
        next: 'act5_arc_summit',
      },
      {
        id: 'hub5_final_eve',
        category: 'story',
        label: (s) => {
          const hasPhysical = getPhysicalLoyalAllies(s).length > 0;
          const hasJade = hasJadeLoyalCangMing(s);
          const hasSu = isSuWarm(s) && !isSuImmortal(s);
          const hasFoes = getSnowFoes(s).length > 0;
          if (hasPhysical) return '在星潮前夜的瑞雪里赴故人之约，立下叩天门前最后道誓';
          if (hasFoes) return '踏入星潮前夜的瑞雪，了断旧敌恩怨并立下叩天门前最后道誓';
          if (hasJade && hasSu) return '在星潮前夜的瑞雪里守炉读信叩玉，立下叩天门前最后道誓';
          if (hasJade) return '在星潮前夜的瑞雪里孤庐叩玉，立下叩天门前最后道誓';
          if (hasSu) return '在星潮前夜的瑞雪里展读青州远信，立下叩天门前最后道誓';
          return '在星潮前夜的瑞雪里独坐草庐，立下叩天门前最后道誓';
        },
        subtext: (s) => {
          const hasPhysical = getPhysicalLoyalAllies(s).length > 0;
          const hasJade = hasJadeLoyalCangMing(s);
          const hasSu = isSuWarm(s) && !isSuImmortal(s);
          const hasFoes = getSnowFoes(s).length > 0;
          if (hasPhysical && hasFoes) {
            return '瑞雪覆满孤峰，与挚友围炉长谈、共许人间旧愿，或直面决裂故敌（耗时约十五载）。';
          }
          if (hasPhysical) {
            return '瑞雪覆满孤峰，与挚友围炉长谈、共许人间旧愿，或独坐拭剑明志（耗时约十五载）。';
          }
          if (hasFoes) {
            if (hasJade && hasSu) return '瑞雪覆满孤峰，孤庐读信叩玉明志，或推门直面决裂旧敌（耗时约十五载）。';
            if (hasJade) return '瑞雪覆满孤峰，孤庐隔玉立誓，或推门直面决裂旧敌（耗时约十五载）。';
            if (hasSu) return '瑞雪覆满孤峰，孤庐展读青州远信，或推门直面决裂旧敌（耗时约十五载）。';
            return '瑞雪覆满孤峰，推门直面决裂旧敌，或独对孤灯拭剑明志（耗时约十五载）。';
          }
          if (hasJade && hasSu) {
            return '瑞雪覆满孤峰，独对寒炉隔玉立誓、重温青州远信，或独坐拭剑明志（耗时约十五载）。';
          }
          if (hasJade) {
            return '瑞雪覆满孤峰，独对寒炉隔玉与苍溟立誓，或独坐拭剑明志（耗时约十五载）。';
          }
          if (hasSu) {
            return '瑞雪覆满孤峰，独对寒炉展读青州远信、承继人间旧愿，或独坐拭剑明志（耗时约十五载）。';
          }
          return '瑞雪覆满孤峰，独对寒炉拭剑明志，或遥寄人间灵潮旧愿（耗时约十五载）。';
        },
        visible: (s) => s.activeThreads.includes('thread_act5_eve'),
        insightTags: (s) =>
          getPhysicalLoyalAllies(s).length > 0
            ? ['故人风雪夜话', '心境大涨', '开启双星通长明契机']
            : hasJadeLoyalCangMing(s)
            ? ['孤庐叩玉共誓', '心境大涨', '开启双星通长明契机']
            : ['终局道誓', '心境大涨'],
        effect: { timeMonths: 180, beatDelta: 1 },
        next: 'act5_arc_final_eve',
      },
      {
        id: 'hub5_cultivate',
        category: 'plan',
        label: '入静室闭关打磨元婴法身（观星河 / 燃灵石 / 演古阵）',
        subtext: '元婴境至多闭关三回，每次历二十至三十载，逐阶磨进元婴中期、后期直至圆满。',
        requirement: {
          maxUsesInAct: {
            key: 'cultivate',
            max: 3,
            reason: '元婴法身已温养至圆满极限，再行闭关亦难寸进，唯有直叩化神',
          },
        },
        insightTags: ['自主潜修', '步步登阶', '限3回'],
        next: 'act5_action_cultivate',
      },
      {
        id: 'hub5_wander',
        category: 'plan',
        label: '御剑巡游星辉下的九州山河，体察灵潮转折中的众生百态',
        subtext: '元婴期间至多巡游两回，每次历十五载，遍览九州见闻，磨砺元婴道心。',
        visible: (s) =>
          s.seenRandomEvents.filter((id) => id.startsWith('rand_act5_')).length < 3,
        requirement: {
          maxUsesInAct: {
            key: 'wander',
            max: 2,
            reason: '九州山河已巡视两遭，星门启期在即，宜速决终局',
          },
        },
        insightTags: ['九州星潮奇遇', '限2回'],
        effect: {
          timeMonths: 180,
          might: 5,
          mind: 5,
          beatDelta: 1,
          trackActionKey: 'wander',
          setReturnSceneId: 'act5_hub',
        },
        next: '__RANDOM_ACT5__',
      },
      {
        id: 'hub5_market',
        category: 'market',
        label: '踏入中州群雄易物会，查验牌价、出清灵材或购置重宝',
        subtext: '叩天门前最后一次大拍，随时可入阁查价换取星枢残印、古剑胚或霜莲。',
        insightTags: ['群雄易物会', '自由入阁不耗光阴'],
        next: 'act5_market',
      },
      {
        id: 'hub5_companion_parley',
        category: 'companion',
        label: '飞符传讯旧日同道，调集叩天门前最后一批筹码与剑意印证',
        subtext: '化神前仅可传讯一回，按已有交情向故人借势、问剑或结清商路余利。',
        visible: (s) =>
          isLoyalCompanion(s, 'shen_qingshuang') ||
          isLoyalCompanion(s, 'xie_wujiu') ||
          isLoyalCompanion(s, 'cang_ming') ||
          isSuWarm(s),
        requirement: {
          maxUsesInAct: {
            key: 'companion_parley',
            max: 1,
            reason: '终局前传讯已发，余下前路唯凭各人赴约',
          },
        },
        insightTags: ['故人筹备', '限1回'],
        next: 'act5_companion_parley',
      },
      {
        id: 'hub5_deity_breakthrough',
        category: 'breakthrough',
        label: '【化神关口】登问道绝巅，踏破化神问道或敛锋隐入红尘',
        subtext: (s) =>
          s.flags.act5_summit_done && s.flags.act5_eve_done
            ? '天门归航古阵与终局道誓皆已就绪，迈出这一步便将迎来叩天门终局。'
            : !s.truthClues.includes('clue_gate_weakness')
            ? '尚未赴九州群雄会探明【天门归航古阵】的九座星标；若执意跳过群雄会提前破境，面对古天门时将难以重燃双向星路。'
            : '可先赴星夜长谈立定道誓。若执意提前破境，也可径直登山。',
        visible: (s) =>
          s.actBeat >= 2 ||
          s.completedThreads.some((id) => id.startsWith('thread_act5_')),
        insightTags: (s) => [
          '踏入化神问道',
          `当前修为+心境 ${s.might + s.mind}（孤身稳渡≥620）`,
          '开启叩天门终局',
        ],
        next: 'act5_deity_breakthrough',
      },
    ],
  },

  // ==================== 剧情弧 1：九州群雄会 · 天门归航古阵 ====================
  act5_arc_summit: {
    id: 'act5_arc_summit',
    act: 'act5',
    title: '九州群雄会',
    subtitle: '卷五主势 · 天门归航古阵',
    location: '中州天柱残峰 · 白玉高坛',
    checkpoint: true,
    checkpointLabel: '卷五 · 九州群雄会前',
    paragraphs: [
      '天柱残峰曾是中州观星圣地。如今云海翻涌，峰顶百丈白玉坛上聚齐了自中州、青州及沧州、云州、炎州、幽州、玄州、澜州、灵州赶来的三十余名元婴老祖与大宗掌门。持续三千年的灵潮低谷令各大宗元气紧绷，而今九霄忽现横贯天际的星河霓光，究竟是灵潮回春的吉兆、还是会耗尽九州残脉的动荡？平日稳如泰山的人物此刻俱都锁眉，频频仰望头顶流转的漫天星芒。',
      (s) => {
        const vesselDesc = s.relics.includes('broken_sky_seal')
          ? '身前铜鼎浮着一枚与你怀中【天门星枢残印】呼应的青铜阵核'
          : '身前铜鼎浮着一方缺角古印【天门星枢残印】';
        if (isPactPublicInAct3(s)) {
          return `高坛正中，仙盟守旧派大长老玄霄真人身披九星道袍，${vesselDesc}。因云岭旧议早已令封脉之争传遍九州，玄霄神色凝重，抢先朗声陈词：“诸位道友！三千年来七度登门皆无归音，九州地脉又刚经低谷，如今星潮忽动，若任由化神大能盲目启门远赴，岂非再一次掏空我九州最后一口元气？老夫仍主封脉固本、谨守山河！”`;
        }
        return `高坛正中，仙盟守旧派大长老玄霄真人身披九星道袍，${vesselDesc}。玄霄朗声陈词：“诸位道友！三千年来历代化神踏入天门便杳无音讯，谁知彼岸是福是祸？如今九州地脉方经低谷，老夫力主借古阵暂封九霄星标、收束大矿休养生息，切莫被轻率远航之言误了道统！”`;
      },
      {
        when: (s) => s.tags.includes('sect_rebel') || s.tags.includes('blood_pill_whistleblower'),
        text: '你刚踏上白玉石阶，几名守旧派执法长老便齐齐投来戒备目光。当年你在青岚与云岭力主查明真相的锋芒，他们至今记忆犹新。',
      },
      {
        when: (s) => isLoyalCompanion(s, 'shen_qingshuang'),
        text: '东侧枯松下，一袭霜白道袍的沈清霜如约而至。她只微微颔首，指尖在剑鞘上轻扣两下，示意高坛后殿典籍阁的禁制轮值已按昨夜商定的时辰空出一角。',
      },
      {
        when: (s) => isLoyalCompanion(s, 'xie_wujiu'),
        text: (s) =>
          s.flags.act4_chamber_collapsed || s.relics.includes('ascension_ledger')
            ? '西厢商盟席位上，谢无咎摇着那柄玄铁折扇，唇角噙着三分笃定笑意。他冲你极轻地抬了抬下巴，袖口露出一角星账副本，正等着你先落子。'
            : '西厢商盟席位上，谢无咎摇着那柄玄铁折扇，唇角噙着三分笃定笑意。他冲你极轻地抬了抬下巴，袖口露出一角百宝斋矿账抄卷，正等着你先落子。',
      },
      {
        when: (s) => isSuImmortal(s),
        text: '白玉坛侧青松影里，苏知微提着一盏清润药灯静静望向你，袖中藏着拓自槐阴古碑的《太古灵潮盛衰碑》注解，随时可为你作地脉回春之证。',
      },
      '石坛下议论纷纷。许多元婴老祖既忧心九州地脉难支，又对三千年杳无音讯的古天门满怀牵挂，只缺一把能拨开迷雾、说透实据的明灯。',
    ],
    choices: [
      {
        id: 'summit_expose_ledger',
        label: (s) => {
          const thesis = isPactPublicInAct3(s)
            ? '「封脉闭门旧议」'
            : '「盲目封锁天门」之议';
          return s.relics.includes('ascension_ledger')
            ? `当众展呈【长明三千年星账总录】与诸般秘闻实证，廓清流言并驳倒玄霄${thesis}`
            : `当众摊开环环相扣的诸般星海实证，廓清流言并驳倒玄霄${thesis}`;
        },
        subtext: (s) => {
          const prog = getInvestigationProgress(s);
          return `须诸般实证齐备（至少 6 卷秘闻，或持【长明三千年星账总录】且 ≥ 4 卷秘闻；当前 ${prog.totalClues} 卷 · ${prog.tierLabel}），方能折服三十余位元婴老祖（前后耗时十载）。`;
        },
        blindSubtext: (s) =>
          `须诸般实证齐备（至少六卷秘闻，或持【长明三千年星账总录】且有四卷秘闻；眼下${getInvestigationProgress(s).tierLabel}），方能折服三十余位元婴老祖（前后耗时十载）。`,
        requirement: {
          custom: (s) => {
            const ok =
              s.truthClues.length >= 6 ||
              (s.relics.includes('ascension_ledger') && s.truthClues.length >= 4);
            return ok
              ? { ok: true }
              : {
                  ok: false,
                  reason: `手中尚缺关键星海实证（当前 ${s.truthClues.length} 卷；需 ≥ 6 卷，或持【长明三千年星账总录】且 ≥ 4 卷），难以当众折服群修`,
                };
          },
        },
        insightTags: ['诸般实证廓清', '得【天门归航古阵】', '星枢残印与阵核'],
        effect: (s) => {
          const hadSeal = s.relics.includes('broken_sky_seal');
          const canRedeem =
            (s.tags.includes('demonic_sovereign') ||
              s.tags.includes('blood_pill_tainted')) &&
            s.alignment.righteous >= -25;
          const staysDemon = s.tags.includes('demonic_sovereign') && !canRedeem;
          return {
            timeMonths: 120,
            might: hadSeal ? 12 : 0,
            renown: (s.relics.includes('heaven_dust_shard') ? 26 : 22) + (hadSeal ? 6 : 0),
            mind: hadSeal ? 26 : 14,
            righteous: 10,
            beatDelta: 1,
            addTruthClues: ['clue_gate_weakness'],
            addTags: staysDemon ? undefined : ['sky_slayer_ally'],
            removeTags: canRedeem
              ? ['demonic_sovereign', 'blood_pill_tainted']
              : undefined,
            notice: canRedeem
              ? '当众廓清三千年星海迷雾、散尽旧年戾气，昔日苛名已随山风化作尘烟。'
              : undefined,
            addRelics: hadSeal ? undefined : ['broken_sky_seal'],
            completeThreads: ['thread_act5_summit'],
            setFlags: {
              act5_summit_done: true,
              act5_summit_outcome: 'exposed',
              act5_summit_completed_seal: hadSeal,
              act5_summit_stayed_demon: staysDemon,
            },
            companionUpdates: {
              ...(isLoyalCompanion(s, 'shen_qingshuang')
                ? {
                    shen_qingshuang: {
                      affectionDelta: 10,
                      markSeen: true,
                      chronicle: '在天柱残峰群雄会上与你并肩陈证，当众廓清三千年飞升迷雾。',
                    },
                  }
                : {}),
              ...(isLoyalCompanion(s, 'xie_wujiu')
                ? {
                    xie_wujiu: {
                      affectionDelta: 10,
                      markSeen: true,
                      chronicle:
                        s.flags.act4_chamber_collapsed || s.relics.includes('ascension_ledger')
                          ? '在群雄会上甩出星账总录副本佐证，揭破私截星灰与囤矿黑幕，令群修豁然开朗。'
                          : '在群雄会上甩出百宝斋三百年矿脉实账佐证，令守旧派无言以对。',
                    },
                  }
                : {}),
              ...(isLoyalCompanion(s, 'cang_ming')
                ? {
                    cang_ming: {
                      affectionDelta: 8,
                      markSeen: true,
                      chronicle: '见你于九州群雄前道破长明远航真相、重启归航古阵之议，长笑称快。',
                    },
                  }
                : {}),
              ...(isSuImmortal(s)
                ? {
                    su_zhiwei: {
                      affectionDelta: 8,
                      markSeen: true,
                      chronicle: '在群雄会上呈出槐阴古碑拓注与《青囊医典》养脉之理，令诸宗宿老动容。',
                    },
                  }
                : {}),
            },
            logSummary: staysDemon
              ? hadSeal
                ? '于天柱残峰群雄会亮出三千年星海铁证，以霸威压场取回铜鼎阵核并明晰【天门归航古阵】。'
                : '于天柱残峰九州群雄会亮出三千年星海铁证，震服群修取得【天门星枢残印】并明晰【天门归航古阵】。'
              : hadSeal
              ? '于天柱残峰群雄会廓清三千年飞升迷雾，合全天门星枢残印并明晰【天门归航古阵】。'
              : '于天柱残峰九州群雄会廓清三千年飞升迷雾，凝聚问星同盟，承接【天门星枢残印】并明晰【天门归航古阵】。',
          };
        },
        outcome: [
          (s) => {
            const exhibits: string[] = [];
            if (s.relics.includes('ascension_ledger')) exhibits.push('详录截灰黑幕的【长明三千年星账总录】');
            if (s.relics.includes('ancient_stele_rubbing') || s.truthClues.includes('clue_stele_gap')) {
              exhibits.push('青云飞升碑三千年无归记拓影');
            }
            if (s.truthClues.includes('clue_vein_drain')) exhibits.push('青州灵矿虚报总账');
            if (s.truthClues.includes('clue_alliance_pact')) exhibits.push('云岭封脉旧议纪要');
            if (s.relics.includes('heaven_dust_shard')) exhibits.push('藏有彼岸墨韵的【九霄落灰玉片】');
            const exhibitStr =
              exhibits.length > 0 ? exhibits.join('、') : '历年搜集的星灰残笺与灵潮潮汐密卷';
            const support: string[] = [];
            if (isLoyalCompanion(s, 'xie_wujiu')) {
              support.push(
                s.flags.act4_chamber_collapsed || s.relics.includes('ascension_ledger')
                  ? '西厢席间，谢无咎扬手展呈赤阳行营星账副本，揭破天机激进执事私建聚灰高塔截留家书的劣迹'
                  : '西厢席间，谢无咎扬手展呈百宝斋三百年矿脉实账，点破近年灵石紧俏多半源于人为囤积'
              );
            }
            if (isLoyalCompanion(s, 'shen_qingshuang')) {
              support.push('东侧松林霜芒清越，沈清霜御剑登阶，亲证青云旧碑“单程易去而逆航难返”的先贤手迹');
            }
            if (isLoyalCompanion(s, 'cang_ming')) {
              support.push(
                isCangMingReborn(s)
                  ? '苍溟负剑踏阶，以三千年前亲历者之身道出长明元年远赴沧溟星海的旧约'
                  : '袖中断玉青芒大盛，苍溟三千年前的古剑意在空中勾勒出沧溟星海与归航古阵虚影'
              );
            }
            if (isSuImmortal(s)) {
              support.push('白玉坛侧，苏知微托起槐阴古碑拓本，道出三千年灵潮低谷将尽、草木温脉即可回春之理');
            }
            const allyLine = support.length > 0 ? `${support.join('。')}。` : '';
            return `你排众而出，元婴华光直贯苍穹。真元托举之下，${exhibitStr}凌空舒卷，于白玉高坛之上化作十丈星图光幕，字字如铁。${allyLine}台下初时死寂无声，俄而一名苦修四百载的老散修热泪盈眶，仰望苍穹轻叹：“原来历代先辈并未遇难，那些飘落山河的灰白长生烬，竟是彼岸隔着三千年寄回来的家书！”玄霄真人凝望光幕良久，肩头紧绷了百年的寒霜悄然化开，长叹一揖：“数百年前老夫亲送师兄登门却杳无音讯，这才忧愤封脉、恐后辈再蹈覆辙……既知先辈在沧溟星海安好，老夫便不再阻拦，这尊古鼎阵核，便托付给真正能点亮归航古阵之人！”`;
          },
          (s) =>
            s.flags.act5_summit_completed_seal
              ? '玄霄真人敛袖启阵，将铜鼎中沉睡千年的青铜阵核郑重奉出。阵核入掌，竟与怀中【天门星枢残印】严丝合缝嵌作一器，印底九道星标阵纹应声亮起澄澈清光。'
              : '玄霄真人敛袖启阵，将铜鼎中沉睡千年的【天门星枢残印】郑重奉出。古印入掌温润沉厚，指腹之下，赫然触及印底九道对应九州主脉的归航星标阵纹。',
          (s) =>
            s.flags.act5_summit_stayed_demon
              ? '群雄会落幕，座下十余尊元婴老祖虽慑于你周身霸威未敢轻易结盟，却皆被沧溟星海真相彻底震撼。你垂首细审印底古篆，豁然贯通：古天门本有出入双枢，三千年前灵潮骤退令归航星阵沉眠熄火；唯合化神大道之力与残印点亮九州九座接引古阵，方可重通双向星路。'
              : '群雄会落幕，座下二十余尊元婴老祖与宗门掌门齐齐向你拱手托付，愿在星门重开之日各守一处接引古阵。你垂首细审印底古篆，豁然贯通：古天门本有出入双枢，唯合化神大道之力与【天门星枢残印】点亮九州九座接引古阵，便可迎来「长明三千年，天门终有归人」。',
        ],
        outcomeContinueLabel: '收好星枢重宝，归返观星台',
        bridgeNote: '九州群雄会廓清三千年星海迷雾，你手握完整星枢残印与九座归航古阵图归来。',
        next: 'act5_hub',
      },
      {
        id: 'summit_storm_altar',
        label: '废话多说无益，以元婴法身悍然镇压高坛，硬取铜鼎中的星枢阵器',
        subtext: (s) =>
          isLoyalCompanion(s, 'shen_qingshuang') || isLoyalCompanion(s, 'xie_wujiu')
            ? '以绝对实力强夺高坛重宝与九阵星图，却会令正气大损、同场旧友寒心疏离（前后耗时十载）。'
            : '以绝对实力硬夺高坛重宝与九阵星图，此举行事酷烈、正气大损（前后耗时十载）。',
        requirement: {
          custom: (s) =>
            s.might >= 235 ||
            getOvermatchProfile(s).crossRealmPower >= 60 ||
            s.tags.includes('demonic_sovereign')
              ? { ok: true }
              : {
                  ok: false,
                  reason:
                    '需修为底蕴达 235、具逆伐跨阶之威（越阶战力 ≥ 60），或身具【玄渊霸主】命格',
                },
        },
        insightTags: (s) => [
          '强权夺宝',
          '得【天门归航古阵】',
          '正气大损',
          ...(isLoyalCompanion(s, 'shen_qingshuang') ? ['沈清霜寒心'] : []),
          ...(isLoyalCompanion(s, 'xie_wujiu') ? ['谢无咎微愠'] : []),
        ],
        effect: (s) => {
          const hadSeal = s.relics.includes('broken_sky_seal');
          const wasRighteous = s.alignment.righteous >= 20;
          const rgDelta = wasRighteous ? -38 : -16;
          const becomesDemon =
            s.tags.includes('demonic_sovereign') ||
            s.alignment.righteous + rgDelta <= 10;
          return {
            timeMonths: 120,
            might: hadSeal ? 24 : 16,
            renown: 16,
            righteous: rgDelta,
            beatDelta: 1,
            addTruthClues: ['clue_gate_weakness'],
            addTags: becomesDemon ? ['demonic_sovereign'] : undefined,
            removeTags: becomesDemon ? ['sky_slayer_ally'] : undefined,
            addRelics: hadSeal ? undefined : ['broken_sky_seal'],
            completeThreads: ['thread_act5_summit'],
            setFlags: {
              act5_summit_done: true,
              act5_summit_outcome: 'stormed',
              act5_summit_completed_seal: hadSeal,
              act5_storm_became_demon: becomesDemon,
              act5_storm_shocked_shen: isLoyalCompanion(s, 'shen_qingshuang'),
              act5_storm_shocked_xie: isLoyalCompanion(s, 'xie_wujiu'),
            },
            companionUpdates: {
              ...(isLoyalCompanion(s, 'shen_qingshuang')
                ? {
                    shen_qingshuang: {
                      affectionDelta: -18,
                      markSeen: true,
                      chronicle:
                        '群雄会上你悍然踏碎白玉坛强抢古印、视同道如无物，她在松林下收剑沉默良久，眼底添了三分冷意。',
                    },
                  }
                : {}),
              ...(isLoyalCompanion(s, 'xie_wujiu')
                ? {
                    xie_wujiu: {
                      affectionDelta: -10,
                      markSeen: true,
                      chronicle:
                        '群雄会上你打断商盟预演好的陈证局势、硬靠拳头抢印，他合上折扇暗自皱眉。',
                    },
                  }
                : {}),
            },
            logSummary: hadSeal
              ? '于天柱残峰踏碎仙盟白玉坛，强夺铜鼎阵核补全星枢残印并烙下【天门归航古阵】星图。'
              : '于天柱残峰以元婴巨力踏碎仙盟白玉坛，强夺【天门星枢残印】并烙下【天门归航古阵】星图。',
          };
        },
        outcome: [
          '你懒得与满坛争论不休的宿老多费口舌。脚步前踏半寸，元婴威压如坍塌山岳轰然砸落，白玉石阶从你脚下寸寸崩裂，直逼高坛铜鼎。',
          (s) =>
            s.flags.act5_summit_completed_seal
              ? '玄霄真人惊怒祭出本命金钟硬抗一掌，被震得连退七步。坛下二十余名外宗元婴慑于你的绝对威压，竟无一人敢上前阻拦。你探手穿过护坛剑阵，生生拔出青铜阵核嵌入星枢残印缺角，神识直冲印核，将九座接引古阵方位烙进识海。'
              : '玄霄真人惊怒祭出本命金钟硬抗一掌，被震得连退七步。坛下二十余名外宗元婴慑于你的绝对威压，竟无一人敢拦。你探手穿过护坛剑阵拔出沉重古印，神识直冲印核，将九座接引古阵方位烙进识海。',
          (s) => {
            const titleStr = s.flags.act5_storm_became_demon
              ? '玄渊霸主之名'
              : '横行无忌的霸主之名';
            const quote = '“天门重开也好、九州定序也罢，合该由最强者执印作主。”';
            const shenShock = Boolean(s.flags.act5_storm_shocked_shen);
            const xieShock = Boolean(s.flags.act5_storm_shocked_xie);
            const allyReaction =
              shenShock && xieShock
                ? '远处松林与西厢席间，原本等你陈证的沈清霜与谢无咎各自按住剑柄、折扇，神色陡然转冷。'
                : shenShock
                ? '远处松林下，原本等你陈证的沈清霜缓缓按住剑柄，神色陡然转冷。'
                : xieShock
                ? '西厢席间，原本等你陈证的谢无咎重重合上折扇，笑意彻底淡了下去。'
                : '';
            return `临行前你扫过满地碎玉与噤若寒蝉的众修，淡声丢下一句${quote}${allyReaction}漫天冷风里，${titleStr}再无人敢轻慢半分。`;
          },
        ],
        outcomeContinueLabel: '提印踏风，返回驻地',
        bridgeNote: '你以雷霆之势踏碎天柱高坛，硬夺星枢阵器与九座古阵星图而归。',
        next: 'act5_hub',
      },
      {
        id: 'summit_stealth_copy',
        label: '避开正面争执，趁午时撞钟潜入高坛后殿拓下九座归航古阵方位',
        subtext: '稳妥周全之策，不引发九州内耗，同样可摸清【天门归航古阵】星标（前后耗时十载）。',
        insightTags: ['潜行拓图', '得【天门归航古阵】', '免于内耗'],
        effect: (s) => ({
          timeMonths: 120,
          mind: 12,
          might: 8,
          beatDelta: 1,
          addTruthClues: ['clue_gate_weakness'],
          completeThreads: ['thread_act5_summit'],
          setFlags: { act5_summit_done: true, act5_summit_outcome: 'stealth' },
          companionUpdates: {
            ...(isLoyalCompanion(s, 'xie_wujiu')
              ? {
                  xie_wujiu: {
                    affectionDelta: 8,
                    markSeen: true,
                    chronicle: '在群雄会午钟响起时借盘账拖住仙盟执事，掩护你潜入后殿拓下古阵星图。',
                  },
                }
              : {}),
            ...(isLoyalCompanion(s, 'shen_qingshuang')
              ? {
                  shen_qingshuang: {
                    affectionDelta: 8,
                    markSeen: true,
                    chronicle: '在天柱峰东麓布下寒雾剑幕，替你遮掩潜入后殿的气机。',
                  },
                }
              : {}),
          },
          logSummary:
            '趁天柱残峰群雄会午钟杂乱之际潜入后殿，秘密拓下九座天门归航古阵方位。',
        }),
        outcome: [
          (s) => {
            const hasXie = isLoyalCompanion(s, 'xie_wujiu');
            const hasShen = isLoyalCompanion(s, 'shen_qingshuang');
            if (hasXie && hasShen) {
              return '午时青铜大钟连鸣九响。西厢谢无咎恰到好处地拍案争执灵矿折算，引走三名值守执事。东侧枯松林同时漫出清冷剑雾，沈清霜以寒锋折偏了巡山灵镜的探照。一商一武无声合围，你化作贴地清风直入檀香沉沉的典籍秘阁。';
            }
            if (hasXie) {
              return '午时青铜大钟连鸣九响，谢无咎恰到好处地在西厢拍案争执灵矿折算，引得三名值守后殿的仙盟执事匆忙前去调停。你化作一缕贴地清风，无声滑入檀香沉沉的秘阁。';
            }
            if (hasShen) {
              return '午时钟声起，东侧枯松林漫出一层清冷剑雾，将仙盟巡山灵镜的探照尽数折偏半寸。你借着沈清霜遮出的这片盲区，悄无声息翻入高坛后殿。';
            }
            return '星潮在即，再在山下掀起元婴纷争只会徒增内耗。你耐心等到午时青铜大钟连鸣九响，收敛元婴气息化作一缕极淡的游风，避开巡逻弟子悄然潜入高坛后殿。';
          },
          '石壁悬着上古青铜星盘。星盘背面以极细朱砂标着九州九座主灵眼的归航星标阵纹，你展帛速拓，立时印证古天门原具出入双枢，只要点亮九座古阵便能接引三千年远行者逆航归来。',
          '一刻钟后你悄然退回山道，后殿门锁未损分毫。高坛上群修仍在争论不休，全然不知最要紧的归航星图已被你揣进袖中。',
        ],
        outcomeContinueLabel: '收拢拓片，悄然下山',
        bridgeNote: '后殿暗拓得手，天门归航古阵的九座星标已尽数掌于胸中。',
        next: 'act5_hub',
      },
      {
        id: 'summit_observe_orthodox',
        label: '不动声色旁听三日，私下结交心向星海的宗门宿老探听古阵秘闻',
        subtext: '进退自如，既得【天门归航古阵】情报，亦能收拢一笔灵石人脉（前后耗时十载）。',
        insightTags: ['稳健观局', '得灵石与声望', '得【天门归航古阵】'],
        effect: {
          timeMonths: 120,
          mind: 8,
          spiritStones: 180,
          renown: 8,
          beatDelta: 1,
          addTruthClues: ['clue_gate_weakness'],
          completeThreads: ['thread_act5_summit'],
          setFlags: { act5_summit_done: true, act5_summit_outcome: 'observed' },
          logSummary:
            '在九州群雄会冷眼旁听三日，从几位心向星海的宿老口中探明了天门九座归航古阵之秘。',
        },
        outcome: [
          '三天会期里你始终端坐末席品茗，既不与守旧派硬顶，也不轻易显露锋芒。到了第三夜散席时，两名早已想重开星路的丹宗宿老主动寻到客舍，送上折合一百八十灵石的高纯灵晶与半卷师门秘传星志。',
          '顺着他们提到的“古天门启时，九州九大古脉必与归航星阵同频呼应”，你把历年线索一并串联，瞬间摸透了点亮双向星路的关键所在。',
        ],
        outcomeContinueLabel: '记下情报，辞别天柱残峰',
        bridgeNote: '群雄会散场，你虽未亮剑，却已摸透天门归航古阵的启动关窍。',
        next: 'act5_hub',
      },
    ],
  },

  // ==================== 剧情弧 2：星夜前夕 · 风雪长谈 ====================
  act5_arc_final_eve: {
    id: 'act5_arc_final_eve',
    act: 'act5',
    title: '风雪长谈',
    subtitle: '卷五情缘 · 星夜前夕',
    location: '星河雪夜 · 炭炉草庐',
    paragraphs: [
      '九霄星河下的初雪落得格外温柔。鹅毛大雪混着微暖的星尘洒满青石板，落地竟泛起一星清润银辉。你生起一盆银丝炭火，把长剑横在膝侧，迎来叩问化神之前的最后一场长谈。',
      {
        when: (s) => isLoyalCompanion(s, 'shen_qingshuang'),
        text: (s) => {
          const multi =
            getAllActiveCompanionIds(s).filter((id) => isLoyalCompanion(s, id)).length > 1;
          const teaAct = multi ? '往炭炉上坐了一壶雪水' : '斟满两盏热茶';
          const originLine = s.truthClues.includes('clue_stele_gap')
            ? '从青云后山那块飞升碑算起'
            : s.completedThreads.includes('thread_act3_sect')
            ? '从云岭大议并肩算起'
            : '从当年初见算起';
          const planLine = s.truthClues.includes('clue_gate_weakness')
            ? '来日星门若开，东侧三座归航古阵的星标我替你稳住。'
            : '来日星门若开，护持登门剑路的第一阵我替你守住。';
          if (isActiveDaoPartner(s, 'shen_qingshuang')) {
            return `戌时刚过，沈清霜踏雪归来，没有叩门。她解下佩剑搁在炉边，挨着你坐下，指尖还带着雪意，在你腰间那枚霜梅剑坠上停了一停。漫长春秋未曾在她眉眼留下多少衰老，昔日青云首座的孤峭，也只在望向你时才化开。她${teaAct}，轻声道：“${originLine}，我们走了${journeySpanNian(s)}。${planLine}守完了，一起回来。”`;
          }
          return `戌时刚过，门外传来轻缓叩门声。沈清霜拍去肩头新雪走进来，解下佩剑搁在炉边。漫长春秋未曾在她眉眼留下多少衰老，昔日青云首座的孤峭已化作沉静笃定。她${teaAct}，轻声道：“${originLine}，我们走了${journeySpanNian(s)}。${planLine}”`;
        },
      },
      {
        when: (s) => isLoyalCompanion(s, 'xie_wujiu'),
        text: (s) => {
          const partner = isActiveDaoPartner(s, 'xie_wujiu');
          const lead = partner
            ? '院门轻响，谢无咎披着一身寒气回来了，手里拎着两坛封泥斑驳的老酒。他挨着你在炭炉旁坐下，先把你的手拢进自己袖中捂着，眉眼罕见地透出几分豪情：'
            : '风雪里响起熟悉的折扇轻敲木柱声。谢无咎按前日约好的时辰推门入内，手里拎着两坛封泥斑驳的老酒，往炭炉旁一坐，眉眼罕见地透出几分豪情：';
          const pour = partner ? '他腾出一只手替你满上一碗' : '他替你满上一碗';
          const plan = s.flags.xie_new_order_founded
            ? '我哥留下的那半幅星港草图，这一回，我陪你亲手把它修成九州第一座通往星海的明港。他当年从东海走的，总不能叫他再绕那么远的路回来。'
            : s.truthClues.includes('clue_tianji_portal')
            ? '我哥拼死护下的只有半张星图残角，剩下那半张，这一回我陪你一道补全。天门若真开了，我头一件事，便是打听他的下落。'
            : '三千年都没通开的两界商路，这一回，我陪你把这笔大账算明白。';
          const tail = partner ? '他顿了顿，又低声添了一句：“有你在，赔光了也不算亏。”' : '';
          return `${lead}“九州商盟公仓和灵脉契我都压上去了，”${pour}，“${plan}”${tail}`;
        },
      },
      {
        when: (s) => isLoyalCompanion(s, 'cang_ming') && isCangMingReborn(s),
        text: (s) => {
          const lead = `屋檐下，重塑真身的苍溟伸出手指接住一片带星辉的新雪，看着雪花在温热掌心融成水珠，忽地低笑出声。“三千年没觉得${s.seasonIndex === 3 ? '冬天' : '风雪'}这么清爽过了，”`;
          return isActiveDaoPartner(s, 'cang_ming')
            ? `${lead}他转身进屋，把你膝侧那柄剑往旁边一挪，径直挨着你坐下，“长明元年那夜，我送八位师兄弟远赴沧溟星海时，说过会守着归航灯。如今要守的，不止是一盏灯了。来日并肩上去，你走在前头也好，走在后头也好，别叫我一回头寻不见人。”`
            : `${lead}他转身坐到火盆对面，眸子里燃着淬火般的剑芒，“长明元年那夜，我送八位师兄弟远赴沧溟星海时说过会守着归航灯。来日并肩上去，也算对得起这具新骨头。”`;
        },
      },
      {
        when: (s) => isLoyalCompanion(s, 'cang_ming') && !isCangMingReborn(s),
        text: (s) =>
          `焦黑断玉静静躺在油灯旁，温润青光把你的影子拉得很长。苍溟难得没再毒舌嗤笑，只沉声道：“一路从炼气看你走到元婴，你比当年的我更沉得住气。来日天门洞开，放开手去点亮归航古阵——三千年前的老朋友们，可都在星海那头等着呢。”${
            isActiveDaoPartner(s, 'cang_ming')
              ? '隔了片刻，青光悄悄绕上你的指节，那道嗓音又低了几分：“欠你的并肩同行，本座也还记着。”'
              : ''
          }`,
      },
      {
        when: (s) => isSuImmortal(s),
        text: (s) =>
          isActiveDaoPartner(s, 'su_zhiwei')
            ? '青囊证道的苏知微挨着你坐在炭炉边，替你续上一盏新焙的秋桂热茶。清雅药香驱散了雪夜寒意，她把手覆在你手背上，笑吟吟道：“当年青州城外送你半包干桂花时，从没想过有一日真能陪你走到天门星海之下。来日无论重燃归航古阵还是唤醒九州灵潮，我都在你身旁。结发那日便说好了的。”'
            : '炭炉另一侧，青囊证道的苏知微正替众人续上新焙的秋桂热茶。清雅药香驱散了雪夜寒意，她笑吟吟望向你：“当年青州城外送你半包干桂花时，从没想过有一日真能陪你走到天门星海之下。来日无论重燃归航古阵还是唤醒九州灵潮，我都在你身旁。”',
      },
      {
        when: (s) => getPhysicalLoyalAllies(s).length >= 2,
        text: (s) => {
          const hasShen = isLoyalCompanion(s, 'shen_qingshuang');
          const hasXie = isLoyalCompanion(s, 'xie_wujiu');
          const hasRebornCm =
            isLoyalCompanion(s, 'cang_ming') && isCangMingReborn(s);
          const hasSu = isSuImmortal(s);
          const knowsPivot = s.truthClues.includes('clue_gate_weakness');
          if (hasShen && hasXie && hasRebornCm) {
            const suTail = hasSu ? '一旁的苏知微含笑递过温热的醒酒药茶，满室顿时生出几分久违的人间暖意。' : '';
            return `炭火噼啪一响。沈清霜瞥了一眼谢无咎手里的酒坛，淡声提醒：“${
              knowsPivot ? '来日还要启九座归航古阵，少饮些。' : '来日还要直面古天门星潮，少饮些。'
            }”谢无咎笑叹着将温好的茶盏推过她手边：“沈姑娘放心，我这把老骨头还得留着去星海开分号呢。”对面的苍溟端起粗瓷酒碗哼笑一声：“一个青云丫头，一个市井商贾，倒凑在了一张桌子上。来日别掉链子，省得星海那帮老家伙笑话。”${suTail}`;
          }
          if (hasShen && hasXie) {
            return `炭火噼啪一响。沈清霜瞥了眼谢无咎手里的酒坛，淡声道：“${
              knowsPivot
                ? '来日启九座归航古阵容不得半分迟钝，少喝些。'
                : '来日直面星潮容不得半分迟钝，少喝些。'
            }”谢无咎失笑，顺手替她添了半盏滚水：“沈姑娘连我喝酒都要管了？放心，我这生意人比谁都稳妥，来日绝不拖你剑势后腿。”`;
          }
          if (hasShen && hasRebornCm) {
            return `苍溟打量着炉边那柄霜剑，唇角微挑：“青云宗这些年没出几个像样货色，你这丫头的剑倒有几分当年老三的寒气。”沈清霜迎上他目光，不卑不亢颔首：“前辈过誉。${
              knowsPivot
                ? '来日东侧三座古阵，清霜绝不让一道星标失辉。'
                : '来日迎向天门星潮，清霜绝不退让半寸。'
            }”`;
          }
          if (hasSu) {
            const other = getPhysicalLoyalAllies(s).find((id) => id !== 'su_zhiwei');
            return `苏知微替${other ? companionDisplayName(other) : '你'}斟满一盏桂花热茶，轻声细语间冲淡了星夜的紧张。炉火映着几张历经风霜却依旧澄明的面庞，漫长仙途难得有此一夜松快。`;
          }
          const guards = String(s.flags.nascent_guardians_csv ?? '').split(',');
          const oldDebt =
            guards.includes('xie_wujiu') && guards.includes('cang_ming')
              ? '那年{{name}}碎丹引雷，你我一左一右在雷圈外守到天明，我还欠前辈一坛好酒。今夜补上，不记账。'
              : '前辈上回喝空的三坛陈酿，账还挂在百宝斋头一页。今夜这坛算我请，旧账照旧。';
          return `谢无咎麻利替苍溟满上一大碗老酒，摇扇笑道：“${oldDebt}”苍溟仰脖饮尽，抹去唇边酒渍冷哼：“少油嘴滑舌。${
            knowsPivot
              ? '来日归航阵一开，你这商贾记得把灵石备足了。'
              : '来日天门一开，你这商贾记得把灵石备足了。'
          }”`;
        },
      },
      {
        when: (s) => isSuWarm(s) && !isSuImmortal(s),
        text: (s) =>
          isSuZhiweiAliveInAct5(s)
            ? '案头摆着青州驿马送来的旧木匣。里头一包新焙秋桂，一封字迹微颤的长信。苏知微已满头银丝。信尾只淡淡一句：听说天上星河亮了，若真要登门远望，穿暖些。莫把身子累着。'
            : getAgeYears(s.ageMonths) >= 120
            ? '案头摆着一只从青州驿站快马送来的旧木匣，里头是一包新焙的秋桂花与两卷续写的《青囊医典》。寄信人是承继阿芸一脉的青州杏林传人，如今已接掌药庐。信尾仍抄着先师当年的嘱托：“先师临终前交代过，待天上星潮重起那日，请您务必穿暖些。青州药炉的灯还亮着，人间这一头，杏林一脉代代替她守着。”'
            : '案头摆着一只从青州驿站快马送来的旧木匣，里头是一包新焙的秋桂花与两卷续写的《青囊医典》。寄信人是苏知微当年的徒弟阿芸，如今已接掌青州杏林药庐。她在信尾替故去的师父带了句话：“师父临终前吩咐过，待天上星潮重起那日，请您务必穿暖些。青州药炉的灯还亮着，人间这一头，弟子替她守着。”',
      },
      {
        when: (s) => getSnowFoes(s).length > 0,
        text: (s) => {
          const foes = getSnowFoes(s).map(companionDisplayName);
          const figWord = foes.length === 1 ? '一道冷寂身影' : '几道冷寂身影';
          return `子夜前，院外竹篱忽然停了${figWord}。${formatNameList(foes)}早先递过战帖，今夜如约立在雪地里，隔着一院飞雪静静望向灯光里的你。${journeySpanZai(s)}恩怨走到星潮将起这一夜，终究到了清算的时候。`;
        },
      },
      {
        when: (s) =>
          !isLoyalCompanion(s, 'shen_qingshuang') &&
          !isLoyalCompanion(s, 'xie_wujiu') &&
          !isLoyalCompanion(s, 'cang_ming') &&
          !isSuWarm(s) &&
          getSnowFoes(s).length === 0,
        text: (s) =>
          s.truthClues.length >= 3
            ? '草庐里只有炭火轻响与窗外拂雪清风。你独自温了一壶浊酒，想起十六岁踏入尘世那年，谁也没料到这条漫漫长生路的尽头，竟连着一片等待三千年的沧溟星海。'
            : '草庐里只有炭火轻响与窗外拂雪清风。你独自温了一壶浊酒，想起十六岁离开凡尘那年，谁也没料到问仙路的尽头竟会走到星河洞开这一步。',
      },
    ],
    choices: [
      {
        id: 'eve_vow_bonded',
        label: (s) => {
          const partner = getPhysicalPartner(s);
          const others = getPhysicalLoyalAllies(s).length > 1;
          if (partner) {
            return `举盏敬漫天星雪，与道侣${companionDisplayName(partner)}${others ? '、诸位知己' : ''}立誓共启归航古阵、同迎星海归人`;
          }
          const jadePartner = hasJadeLoyalCangMing(s) && isActiveDaoPartner(s, 'cang_ming');
          if (getPhysicalLoyalAllies(s).length > 0) {
            return `举盏敬漫天星雪，与${jadePartner ? '玉中道侣苍溟、诸位' : ''}知己立誓共启归航古阵、同迎星海归人`;
          }
          return `举盏敬漫天星雪，与玉中${jadePartner ? '道侣' : ''}苍溟立誓来日点亮归航古阵了结三千年旧约`;
        },
        subtext: '深化同行羁绊，定下心许同行之誓，来日天门之前便不是孤身一人。',
        visible: (s) =>
          isLoyalCompanion(s, 'shen_qingshuang') ||
          isLoyalCompanion(s, 'xie_wujiu') ||
          isLoyalCompanion(s, 'cang_ming') ||
          isSuImmortal(s),
        insightTags: ['挚友终局羁绊', '心境大涨', '开启双星通长明契机'],
        effect: (s) => {
          const physical = getPhysicalLoyalAllies(s);
          const updates: NonNullable<
            import('../engine/types').ChoiceEffect['companionUpdates']
          > = {};
          for (const id of getAllActiveCompanionIds(s)) {
            if (isLoyalCompanion(s, id)) {
              const nextAff = s.companions[id].affection + 15;
              const isJadeCm = id === 'cang_ming' && !isCangMingReborn(s);
              updates[id] = {
                affectionDelta: 15,
                setStance: nextAff >= 75 ? 'bonded' : undefined,
                markSeen: true,
                chronicle: isJadeCm
                  ? '于星夜前夕孤灯下隔玉共誓，言明来日必点亮归航古阵、迎故友归来。'
                  : '于星夜前夕炭炉旁共饮瑞雪，立誓共启两界星门后一同游历星海人间。',
              };
            }
          }
          return {
            mind: 14,
            might: 8,
            beatDelta: 1,
            completeThreads: ['thread_act5_eve'],
            setFlags: { act5_eve_done: true, act5_final_vow: 'bonded' },
            companionUpdates: updates,
            logSummary:
              physical.length > 0
                ? `星夜前夕与${
                    getPhysicalPartner(s)
                      ? titledNames(s, physical)
                      : '生死挚友'
                  }围炉长谈，立下共启两界星路、并肩同行之约。`
                : '星夜前夕孤灯叩玉，与苍溟残识定下来日共燃归航古阵之约。',
          };
        },
        outcome: [
          (s) => {
            const physical = getPhysicalLoyalAllies(s).map(companionDisplayName);
            const hasJade = hasJadeLoyalCangMing(s);
            if (physical.length > 0) {
              const jadeTail = hasJade ? '案头焦黑断玉随之清鸣一声，青光微漾。' : '';
              return `你举起粗瓷酒碗，火光映在${formatNameList(physical)}眼底。“三千年都没人从天门回来，”你一饮而尽，“这一回，我们亲手把归航的灯点亮，往后星海与人间，都要一起走遍。”${jadeTail}`;
            }
            return '你举起粗瓷酒碗，对着油灯旁的焦黑断玉一饮而尽：“三千年都没通开过归航星路。来日上去，我们一起把长明元年那桩旧约彻底圆上。”断玉骤然发出一声清越剑鸣，青光在孤庐内流转不散。';
          },
          (s) =>
            getPhysicalLoyalAllies(s).length > 0
              ? `碗底磕在木案上，发出清脆一响。窗外星雪静静飘落，屋里炉火却烧得极旺。${journeySpanZai(s)}修仙路上的风雨与孤寂，都在这一夜化作彼此背脊相托的笃定。`
              : '碗底磕在木案上，发出清脆一响。窗外星雪静静飘落，识海里苍溟低笑一声：“算你这小辈有骨气。今夜歇足精神，来日莫给本座丢人。”',
          (s) => {
            const partner = getPhysicalPartner(s);
            if (partner) {
              const name = companionDisplayName(partner);
              return getPhysicalLoyalAllies(s).length > 1
                ? `天色微明时，雪势渐歇。旁人各自整衣佩剑，约好化神雷劫过后于九霄星门正下会师。${name}没有走，只替你拂去肩头落雪，与你一道望着他们的背影没入晨光。`
                : `天色微明时，雪势渐歇。${name}替你拂去肩头落雪，没有再说约期。化神雷劫过后，九霄星门之下，自有人与你同去。`;
            }
            return getPhysicalLoyalAllies(s).length > 0
              ? '天色微明时，雪势渐歇。你们各自整衣佩剑，约好化神雷劫过后于九霄星门正下会师。'
              : '天色微明时，雪势渐歇。你将尚带余温的焦黑断玉贴身收妥，提剑推门，迎向九霄星河。';
          },
        ],
        outcomeContinueLabel: '拂雪起身，准备踏入化神',
        bridgeNote: '星夜同行之约已定，纵使九霄罡风浩荡，你也不再孤身一人。',
        next: 'act5_hub',
      },
      {
        id: 'eve_vow_mortal',
        label: (s) =>
          isSuWarm(s)
            ? '煮一壶青州桂花茶，立誓以医道养脉重唤九州灵潮，还人间千载春和'
            : s.flags.act4_mortal_truth_found
            ? '抚过青州古碑拓文，立誓顺应太古生息之理重唤九州灵潮，泽被苍生'
            : '回望南岭人间炊烟之悟，立誓以己道果温润地脉、重唤九州灵潮',
        subtext: (s) =>
          isSuWarm(s)
            ? '承继苏知微《青囊医典》与青州古碑之志，坚定向人间回春的守灯道心。'
            : s.flags.act4_mortal_truth_found
            ? '承继槐阴青州古碑之志，坚定向人间回春的守灯道心。'
            : '承继人间守灯之悟，坚定向人间回春的守灯道心。',
        visible: (s) =>
          s.alignment.righteous >= -25 &&
          (s.truthClues.includes('clue_mortal_bloodline') ||
            s.relics.includes('mortal_hearth_talisman') ||
            s.tags.includes('mortal_keeper')),
        insightTags: ['红尘守灯人', '心境与入世大涨', '灵潮归人间契机'],
        effect: (s) => {
          const canRedeem =
            (s.tags.includes('demonic_sovereign') ||
              s.tags.includes('blood_pill_tainted')) &&
            s.alignment.righteous >= -25;
          return {
            mind: 16,
            worldly: 14,
            beatDelta: 1,
            addTags: ['mortal_keeper'],
            removeTags: canRedeem
              ? ['demonic_sovereign', 'blood_pill_tainted']
              : undefined,
            notice: canRedeem
              ? '炉火茶香里你放下旧年戾气，昔日苛名与残烬暗伤尽散。'
              : undefined,
            completeThreads: ['thread_act5_eve'],
            setFlags: { act5_eve_done: true, act5_final_vow: 'mortal' },
            logSummary: isSuWarm(s)
              ? '星夜前夕烹桂花旧茶，立誓以草木医理重唤九州灵潮、泽被仙凡苍生。'
              : s.flags.act4_mortal_truth_found
              ? '星夜前夕静观青州古碑拓文，立誓以化神道果重唤九州灵潮、泽被仙凡苍生。'
              : '星夜前夕静思人间灯火真意，立誓以化神道果重唤九州灵潮、泽被苍生。',
          };
        },
        outcome: [
          (s) =>
            isSuWarm(s)
              ? '你取来几撮新焙干桂花投进沸水，清甜药香很快漫满草庐。青州城外那座杏林小院仿佛就在眼前，檐下油灯微黄，草木生息与山川灵潮原是一体相连。'
              : s.flags.act4_mortal_truth_found
              ? '青州古碑拓文在灯下铺开。炭火映着太古朴素石篆，山脚下万家炊烟袅袅升起，草木同灵脉休戚与共，人间暖灯便是最深的道源。'
              : '孤灯映着炭火，你回想起星河之下那些安稳炊烟的凡人村舍。天地灵潮终归生于山河沃土，护住人间灯火便是最稳的问道之心。',
          (s) => {
            const physical = getPhysicalLoyalAllies(s);
            const hasJade = hasJadeLoyalCangMing(s);
            const sealPart = s.relics.includes('mortal_hearth_talisman')
              ? '你把藏息古印贴身收好'
              : s.flags.act4_mortal_truth_found
              ? '你合上那卷古碑拓文'
              : '你缓缓敛起袖中凡尘旧札';
            const foes = getSnowFoes(s);
            const foeTail =
              foes.length > 1
                ? '推窗望去，竹篱外雪地里那几道冷冽身影只隔空停驻了三息，见你无意出门争锋，终究各自转身没入雪雾。'
                : foes.length === 1
                ? '推窗望去，竹篱外雪地里那道冷冽身影只隔空停驻了三息，见你无意出门争锋，终究转身没入雪雾。'
                : '';
            if (physical.length >= 2) {
              return `${sealPart}，炭炉旁诸人听清你的志向后各自搁下酒碗，不约而同端起刚沏好的热茶与你一碰。远航星海固然壮阔，可若能让脚下这片九州提前迎来新一轮丰沛灵潮、仙凡同乐安康，又何尝不是万古不朽之功！${foeTail}`;
            }
            if (physical.length === 1) {
              const gesture =
                physical[0] === 'shen_qingshuang' || physical[0] === 'su_zhiwei'
                  ? '微微颔首，端起刚沏好的热茶与你轻轻一碰'
                  : '搁下酒碗，端起刚沏好的热茶与你轻轻一碰';
              return `${sealPart}，${getPhysicalPartner(s) ? '身侧' : '炉火对面'}的${companionDisplayName(physical[0])}听清你的志向后${gesture}。远航星海固然壮阔，可若能让脚下这片九州提前迎来新一轮丰沛灵潮、仙凡同乐安康，又何尝不是万古不朽之功！${foeTail}`;
            }
            if (hasJade) {
              return `${sealPart}，油灯旁的焦黑断玉轻鸣一声，苍溟在识海里低笑赞许。你对着孤灯低声许诺：来日引九霄星潮反哺九州沃土，令灵潮归于人间、山河重焕春和。${foeTail}`;
            }
            return `${sealPart}，对着孤灯低声许诺：来日引九霄星潮反哺九州沃土，令灵潮归于人间、山河重焕春和。${foeTail}`;
          },
        ],
        outcomeContinueLabel: '熄灯整衣，迎向终局',
        bridgeNote: '星夜前夕立下红尘守灯、灵潮归人间之誓，你的心境澄明无垢。',
        next: 'act5_hub',
      },
      {
        id: 'eve_confront_rival',
        label: '推门步入深雪，与昔日决裂故人做最后一次了断',
        subtext: '直面恩怨旧敌，斩却心头余念，换得孤绝凌厉的元婴剑意。',
        visible: (s) => getSnowFoes(s).length > 0,
        insightTags: ['直面旧敌', '修为与心境大进', '斩断旧缘'],
        effect: (s) => {
          const foes = getSnowFoes(s);
          const updates: NonNullable<
            import('../engine/types').ChoiceEffect['companionUpdates']
          > = {};
          for (const id of foes) {
            updates[id] = {
              markSeen: true,
              chronicle:
                id === 'shen_qingshuang'
                  ? `星河雪夜竹篱外与你最后相见，未动血光而了断${journeySpanZai(s)}旧账，各自赴天门前程。`
                  : id === 'xie_wujiu'
                  ? `星河雪夜踏雪相见，弹落一枚玄铁算珠，言明${journeySpanZai(s)}商怨至此勾销、来日各凭本事。`
                  : '星河雪夜院外一剑划石，笑言旧债至此两清，来日天门下各凭剑锋。',
            };
          }
          return {
            might: 15,
            mind: 12,
            beatDelta: 1,
            completeThreads: ['thread_act5_eve'],
            setFlags: {
              act5_eve_done: true,
              act5_final_vow: 'severed',
              act5_snow_foes_csv: foes.join(','),
            },
            companionUpdates: updates,
            logSummary: hasCherishedTies(s)
              ? '星夜前夕踏雪会旧敌，未见血光而了断旧怨，道心愈发凝定。'
              : '星夜前夕踏雪会旧敌，未见血光而断尽前尘，道心愈发孤峻冷利。',
          };
        },
        outcome: [
          (s) => {
            const csv = String(s.flags.act5_snow_foes_csv ?? '');
            const foes = csv
              ? (csv.split(',') as CompanionId[])
              : getSnowFoes(s);
            const lines: string[] = [];
            if (foes.includes('shen_qingshuang')) {
              lines.push(
                s.flags.betrayed_shen_at_stele
                  ? `沈清霜立在寒梅影里，将一件早年断了半幅袖的旧素衣掷入雪堆，嗓音冷澈：“飞升崖的账我记了${journeySpanNian(s)}。来日星门若开，先论九州大局，再算私怨。”`
                  : '沈清霜按剑立于雪中，眉目如冰：“道不同不相为谋。来日星门洞开，若你敢乱九州大局，我先拦你。”'
              );
            }
            if (foes.includes('xie_wujiu')) {
              lines.push(
                `谢无咎指尖弹飞一枚玄铁算珠落入你脚前雪地，笑意已无半分温度：“${journeySpanZai(s)}烂账一笔勾销。来日谁先走到星海那头，谁才算赢家。”`
              );
            }
            if (foes.includes('cang_ming')) {
              lines.push(
                '复生的苍溟反手在冻石上划出一道半寸深剑痕，嗤笑转身：“小辈，这具新身子的因果今日两清。来日看谁的剑先劈开域外罡风。”'
              );
            }
            return `你提剑推开木门，踩碎积雪停在三丈之外。无人拔剑，亦无多余寒暄。${lines.join('')}`;
          },
          (s) =>
            hasCherishedTies(s)
              ? `身影次第没入漫天星雪。你俯身拂去剑鞘霜花，胸口那点旧怨随之散尽。回身望去，${snowNightHearth(s)}`
              : '身影次第没入漫天星雪。你俯身拂去剑鞘霜花，胸口最后一丝余念随之散尽。星河之下，旧缘已了，来日只问大道。',
        ],
        outcomeContinueLabel: '收剑回庐，待来日破境',
        bridgeNote: (s) =>
          hasCherishedTies(s)
            ? '雪夜了断旧怨，该放下的都已放下，锋芒直指九霄。'
            : '雪夜断尽旧缘，你心中再无半分牵绊，唯余锋芒直指九霄。',
        next: 'act5_hub',
      },
      {
        id: 'eve_vow_solo',
        label: (s) =>
          getPhysicalLoyalAllies(s).length > 0
            ? '送别炉边故人后独坐拭剑至天明，决意孤舟探星海、独担罡风之险'
            : '独对孤灯拭剑至天明，立誓纵使举世无伴亦凭一剑渡沧溟',
        subtext: '孤勇问道，修为与心境双增，来日天门之前只凭自己这一剑。',
        insightTags: ['孤舟问道', '修为与心境双涨'],
        effect: {
          might: 12,
          mind: 12,
          beatDelta: 1,
          completeThreads: ['thread_act5_eve'],
          setFlags: { act5_eve_done: true, act5_final_vow: 'solo' },
          logSummary: '星夜前夕独坐拭剑至晓，立誓以一己孤锋独渡九霄罡风。',
        },
        outcome: [
          (s) => {
            const allyIds = getPhysicalLoyalAllies(s);
            const allies = allyIds.map(companionDisplayName);
            const partner = allyIds.find((id) => isActiveDaoPartner(s, id));
            if (partner) {
              const lead = allyIds.length > 1 ? '夜深酒尽，旁人都散了，只有' : '夜深酒尽，';
              return `${lead}道侣${companionDisplayName(partner)}迟迟没有起身。你把话说得很慢：单骑校准九霄归航古阵，要直面域外罡风，最险的这一程，你只想留给自己去扛。灯花爆了两回，才等来一声“好”。你送到柴扉外，雪地里那行脚印走得极慢，中途停了一次，终究没有回头。`;
            }
            return allies.length > 0
              ? `夜深酒尽，你笑着送走${formatNameList(allies)}，轻轻掩上柴扉。单骑校准九霄归航古阵、直面域外罡风凶险异常，既已同行至此，最险的一程你便只留给自己去扛。`
              : s.tags.includes('origin_orphan')
              ? '你用白布沾着冷酒，一寸寸擦净剑脊。自十六岁在青岚南市檐下听雨那日起，从炼气一路熬到元婴，哪一重关口不是拿血汗和孤夜换出来的？'
              : '你用白布沾着冷酒，一寸寸擦净剑脊。自十六岁踏进青岚城门那日起，从炼气一路熬到元婴，哪一重关口不是拿血汗和孤夜换出来的？';
          },
          (s) => {
            const foes = getSnowFoes(s);
            if (foes.length > 1) {
              return '油灯燃尽最后一滴灯油，东方云缝里透出清亮晨光。你合上剑鞘起身推门，竹篱外那几道在风雪里枯立半夜的冷冽身影只与你隔空对望了一息，便默契各自转身没入晨雾，来日天门下再见高下。';
            }
            if (foes.length === 1) {
              return '油灯燃尽最后一滴灯油，东方云缝里透出清亮晨光。你合上剑鞘起身推门，竹篱外那道在风雪里枯立半夜的冷冽身影只与你隔空对望了一息，便转身没入晨雾，来日天门下再见高下。';
            }
            return '油灯燃尽最后一滴灯油，东方云缝里透出清亮晨光。你合上剑鞘起身推门，漫天瑞雪竟在离你三尺处自行分开。无论身畔有无同行者，来日这一剑皆足可问鼎星海。';
          },
        ],
        outcomeContinueLabel: '推门迎雪，归返观星台',
        bridgeNote: '孤夜拭剑至晓，你的元婴剑意已蓄至巅峰。',
        next: 'act5_hub',
      },
    ],
  },

  // ==================== 卷五自主谋划：元婴闭关 ====================
  act5_action_cultivate: {
    id: 'act5_action_cultivate',
    act: 'act5',
    title: '元婴温养',
    subtitle: '终局谋划 · 闭关潜修',
    location: '观星静室 · 聚元石台',
    paragraphs: [
      {
        when: () => true,
        text: (s) =>
          `元婴法身已可直接吞吐高空星辉与天地清气，每一重小境的打磨动辄以数十载计。你合目坐于石台，内视紫府中流光澄澈的【${nascentRealmLabel(s.realm)}】法身，盘算着在叩响化神天堑之前，再把这一身底蕴磨厚几分。`,
        again: '你合目坐于石台，内视紫府中那具流光澄澈的法身，盘算这番闭关如何打磨。',
      },
    ],
    choices: [
      {
        id: 'a5_cult_sky_watch',
        label: '静坐三十载观摩九霄星河，以无上心境锤炼元婴法身并进阶',
        subtext: '零花费，耗时三十年，稳步提升修为心境并推进元婴小阶。',
        insightTags: ['零花费', '耗时三十载', '心境大进与进阶'],
        effect: (s) => ({
          timeMonths: 360,
          might: 10,
          mind: 12,
          setRealm: nextNascentRealm(s),
          beatDelta: 1,
          trackActionKey: 'cultivate',
        }),
        outcome: [
          '三十载寒暑静坐不动，你仰承九霄垂落的星辉清气反复温养法身，心湖波澜不兴。出关时，紫府元婴已凝实得如真玉雕就，境界悄然更上一层。',
        ],
        outcomeContinueLabel: '收功出室，重回观星台',
        bridgeNote: '观星河苦修三十载出关，元婴法身浑圆如一，境界再进一阶。',
        next: 'act5_hub',
      },
      {
        id: 'a5_cult_burn_stones',
        label: '燃耗三百灵石催动聚元古阵，苦修二十载强提元婴修为并进阶',
        requirement: { minSpiritStones: 300, lockReason: '需灵石 300' },
        insightTags: ['耗灵石 300', '耗时廿载', '修为暴涨与进阶'],
        effect: (s) => ({
          timeMonths: 240,
          spiritStones: -300,
          might: 22,
          mind: 10,
          setRealm: nextNascentRealm(s),
          beatDelta: 1,
          trackActionKey: 'cultivate',
        }),
        outcome: [
          '折合三百灵石的纯净灵晶在阵眼中同时化作白灰，磅礴灵潮如江河倒灌入你的紫府。二十载潜修过后，元婴周身灵环光华大盛，距离破境化神更近一步。',
        ],
        outcomeContinueLabel: '散去阵灰，起身视事',
        bridgeNote: '豪掷三百灵石强修二十载，元婴修为暴涨，境界再进一阶。',
        next: 'act5_hub',
      },
      {
        id: 'a5_cult_relic_drill',
        label: '以【长明古剑胚】或【天门星枢残印】为引，闭关廿五载推演归航古阵并进阶',
        visible: (s) =>
          s.relics.includes('severing_sword_embryo') ||
          s.relics.includes('broken_sky_seal'),
        insightTags: ['秘宝专属', '耗时廿五载', '修为心境双暴涨'],
        effect: (s) => ({
          timeMonths: 300,
          might: 16,
          mind: 15,
          setRealm: nextNascentRealm(s),
          beatDelta: 1,
          trackActionKey: 'cultivate',
        }),
        outcome: [
          (s) =>
            s.truthClues.includes('clue_gate_weakness')
              ? '重宝悬空。二十五载孤坐里你反复推演九座归航古阵的星标共鸣，待双目重睁，指尖一缕剑意合着星阵清辉无声流转，竟在静室虚空中映出半幅璀璨沧溟星图。'
              : '重宝悬空。二十五载孤坐里你反复推演劈开域外罡风的剑阵古法，待双目重睁，指尖一缕剑意合着阵纹无声流转，静室梁间星辉如水荡漾。锋芒已就。',
        ],
        outcomeContinueLabel: '收宝归鞘，重回局中',
        bridgeNote: '借秘宝静修二十五载推演古阵，元婴境更上一阶，终局底气大增。',
        next: 'act5_hub',
      },
      {
        id: 'a5_cult_back',
        label: '暂不闭关，先处理外界要事',
        next: 'act5_hub',
      },
    ],
  },

  // ==================== 卷五动态易物会 ====================
  act5_market: {
    id: 'act5_market',
    act: 'act5',
    title: '群雄易物会',
    subtitle: '卷五 · 终局易宝',
    location: '中州古城 · 地下易宝阁',
    market: {
      venueName: '群雄易物会 · 镇宗重宝流拍',
      venueDesc:
        '星潮将启，成批纯净灵石仍是驱动护山大阵与筹建星港的硬通货。各大宗与避世老祖纷纷拿出珍藏秘宝及高阶灵材互通有无，此刻正是化神前查缺补漏的最后机会。',
      goodsIds: [
        'golden_vein_sand',
        'soul_amber',
        'spirit_marrow_oil',
        'ancient_rubbing',
      ],
      relicOffers: [
        {
          relicId: 'broken_sky_seal',
          basePrice: 720,
          category: 'curio',
          when: (s) => !s.relics.includes('broken_sky_seal'),
        },
        {
          relicId: 'severing_sword_embryo',
          basePrice: 560,
          category: 'artifact',
          when: (s) => !s.relics.includes('severing_sword_embryo'),
        },
        {
          relicId: 'nascent_lotus',
          basePrice: 620,
          category: 'elixir',
          when: (s) => !s.relics.includes('nascent_lotus'),
        },
      ],
    },
    paragraphs: [
      {
        when: () => true,
        text: '地底点着数百盏澄明灵灯。数十名黑袍元婴与金丹沉默穿行木台间，昔日秘藏宗门的重宝如今就摊在锦缎案上，无人喧哗。一颔首，一易主。',
        again: '地底灵灯澄明依旧，黑袍修士默然穿行，一颔首便是一桩易主。',
      },
      {
        when: (s) => !s.relics.includes('severing_sword_embryo'),
        text: '最偏僻的石案后，一名自云岭远游归来的老剑修正低声暗拍一件私藏孤品——竟是一口尚无铭文的古剑胚，刃身隐隐共鸣着长明元年的星海剑意。',
        again: '最偏僻的石案后，老剑修那口无铭古剑胚还未寻到买主。',
      },
      {
        when: (s) => s.relics.includes('baibao_token'),
        text: (s) =>
          isHostileCompanion(s, 'xie_wujiu')
            ? '你亮出【百宝斋玄铁令】，灰衣老掌柜只扫了一眼便冷冷摇头：“谢东家早传下死令，你这块铁令已废，易宝照原价算。”'
            : '你出示【百宝斋玄铁令】，坐镇高台的灰衣老掌柜立刻起身拱手。即便星潮将至，谢无咎定下的折让一成半规矩在这里依旧作数。',
        again: (s) =>
          isHostileCompanion(s, 'xie_wujiu')
            ? '灰衣老掌柜冷冷推回你的【百宝斋玄铁令】：“谢东家有令，此令已废，照原价算。”'
            : '灰衣老掌柜认得你的【百宝斋玄铁令】，起身拱手，依例折让一成半。',
      },
      {
        when: (s) => s.spiritStones >= 800,
        text: '你袖中成批聚拢的纯净灵石正是筹备渡劫与重启古阵的硬货。几位正筹措星港阵材的商盟管事频频向你投来敬畏目光。',
        again: '你袖中灵石丰厚，几位筹措星港阵材的商盟管事频频望来。',
      },
    ],
    choices: [
      {
        id: 'a5_market_stele_rubbing',
        label: (s) =>
          isLoyalCompanion(s, 'shen_qingshuang')
            ? '取走沈清霜暗托旧摊转交的半张青云飞升碑残拓，补全无归旧记'
            : '自云岭旧藏暗摊购得半张青云飞升碑残拓，查验背碑先贤手迹',
        subtext: (s) =>
          isLoyalCompanion(s, 'shen_qingshuang')
            ? '沈清霜早年自剑匣留存的青云飞升碑背拓影，可补齐遗漏的【飞升碑三千年无归记】。'
            : '耗费 80 灵石向云岭藏书老修暗购孤本残拓，可补齐遗漏的【飞升碑三千年无归记】。',
        visible: (s) => !s.truthClues.includes('clue_stele_gap'),
        requirement: {
          custom: (s) =>
            isLoyalCompanion(s, 'shen_qingshuang') || s.spiritStones >= 80
              ? { ok: true }
              : { ok: false, reason: '需灵石 80 向云岭旧修暗购残拓' },
        },
        insightTags: (s) => [
          '补全【飞升碑三千年无归记】',
          isLoyalCompanion(s, 'shen_qingshuang') ? '沈清霜暗托 · 零花费' : '耗灵石 80',
        ],
        effect: (s) => {
          const fromShen = isLoyalCompanion(s, 'shen_qingshuang');
          const hadRubbing = s.relics.includes('ancient_stele_rubbing');
          return {
            timeMonths: 1,
            spiritStones: fromShen ? 0 : -80,
            mind: 8,
            beatDelta: 1,
            addTruthClues: ['clue_stele_gap'],
            addRelics: hadRubbing ? undefined : ['ancient_stele_rubbing'],
            setFlags: { a5_stele_from_shen: fromShen },
            logSummary: fromShen
              ? '于群雄易物会取回沈清霜转交的青云飞升碑残拓，补全【飞升碑三千年无归记】。'
              : '于群雄易物会自云岭藏书老修处购得青云飞升碑残拓，补全【飞升碑三千年无归记】。',
          };
        },
        outcome: [
          (s) =>
            s.flags.a5_stele_from_shen
              ? '高台老掌柜递来一只贴着霜梅暗印的旧竹筒，低声道是沈清霜赴中州前特意留下的。你在明灯下展开那半张飞升碑残拓，碑背那行前代掌门刻下的苍劲细字历历在目——“长明以来，七度登门，竟无一纸归音；非彼岸绝情，实乃九州灵潮渐退，单程易去而逆航难返。”'
              : '角落里一名满脸风霜的云岭老修接过灵石后递来半卷泛黄拓纸。你在明灯下细辨碑背那行前代掌门手迹，顿觉豁然开朗——三千年无归音并非凶兆，而是灵潮低谷令单程远赴难返故土。',
        ],
        outcomeContinueLabel: '收好碑拓，续览易物会',
        bridgeNote: '得见青云飞升碑背先贤手迹，三千年星海旧案再无缺环。',
        next: 'act5_market',
      },
      {
        id: 'a5_market_fund_refugees',
        label: '散出两百灵石托商盟购粮修驿，安顿灵潮低谷中迁徙的散修与凡民',
        visible: (s) => !s.flags.act5_funded_refugees,
        requirement: { minSpiritStones: 200, lockReason: '需灵石 200' },
        insightTags: ['散财聚心', '声望与入世大增', '限1回'],
        effect: {
          timeMonths: 2,
          spiritStones: -200,
          renown: 14,
          righteous: 10,
          worldly: 10,
          beatDelta: 1,
          setFlags: { act5_funded_refugees: true },
          logSummary: '于群雄易物会散财两百灵石，托九州商盟修驿安顿迁徙散修与凡俗。',
        },
        outcome: [
          '折合两百灵石的成箱灵晶落在木案上，连冷面管事都动容拱手。不出半日，安民车队便挂起了你的名号，十余名金丹散修主动赶来护送，高声称天门重开那日愿替你守住山下古阵阵脚。',
        ],
        outcomeContinueLabel: '离开易宝阁，返回观星台',
        bridgeNote: '易物会散财安民，九州上下又多了几分向你靠拢的人心。',
        next: 'act5_hub',
      },
      {
        id: 'a5_market_leave',
        label: '清点妥当手中宝物，起身离开易物会',
        bridgeNote: '自群雄易物会归来，行囊里的重宝与灵石已各就其位。',
        next: 'act5_hub',
      },
    ],
  },

  // ==================== 卷五故人传讯筹备 ====================
  act5_companion_parley: {
    id: 'act5_companion_parley',
    act: 'act5',
    title: '星海传讯',
    subtitle: '故人筹备 · 终局传讯',
    location: '观星台 · 传讯香案',
    paragraphs: [
      '星潮奔涌之际，万里传音符多半为高空星光干扰，唯有刻了私人灵印的旧信物或凡俗驿路尚能稳稳通达。你点起一炷凝神香，决定趁化神闭关前再向一位故人发出最后一道讯息。',
    ],
    choices: [
      {
        id: 'parley_shen',
        label: (s) =>
          isShenLeftSect(s)
            ? '借旧日剑印传讯沈清霜，合演星海御风双剑式'
            : '以青云剑意传讯沈清霜，借寒锋合演星海御风双剑式',
        subtext: '双剑合演、磨砺剑气，耗时六载。',
        visible: (s) => isLoyalCompanion(s, 'shen_qingshuang'),
        insightTags: (s) => [
          '沈清霜专属',
          '修为与心境大涨',
          ...(!s.truthClues.includes('clue_stele_gap') ? ['附赠【飞升碑三千年无归记】'] : []),
        ],
        effect: (s) => {
          const grantStele = !s.truthClues.includes('clue_stele_gap');
          const hadRubbing = s.relics.includes('ancient_stele_rubbing');
          return {
            timeMonths: 72,
            might: 12,
            mind: 10,
            beatDelta: 1,
            trackActionKey: 'companion_parley',
            addTruthClues: grantStele ? ['clue_stele_gap'] : undefined,
            addRelics: grantStele && !hadRubbing ? ['ancient_stele_rubbing'] : undefined,
            setFlags: grantStele ? { parley_shen_gave_stele: true } : undefined,
            companionUpdates: {
              shen_qingshuang: {
                affectionDelta: 8,
                markSeen: true,
                chronicle: grantStele
                  ? '化神前隔空传剑三百里，与你合演御风剑式，并附寄剑匣珍藏的半张青云飞升碑残拓。'
                  : '化神前隔空传剑三百里，与你合演御风剑式。',
              },
            },
          };
        },
        outcome: [
          (s) => {
            const steleNote = s.flags.parley_shen_gave_stele
              ? '莲心深处还叠着半张她随身藏在剑匣里的青云飞升碑背残拓，先贤手迹赫然在目，彻底补齐了三千年无归之谜的最后一块铁证。'
              : '';
            return `三日后，一道素白剑光破开星雾落在你案前，化作三寸冰莲缓缓绽开。沈清霜将青云历代秘传的护阵剑意与她自己悟出的寒锋合二为一，封入莲心送到了你手里。${steleNote}你依式练剑六载，胸中剑气愈发清冽无匹。`;
          },
        ],
        outcomeContinueLabel: '收剑入鞘，重回观星台',
        bridgeNote: '得沈清霜万里传剑印证，你的护阵剑势已成。',
        next: 'act5_hub',
      },
      {
        id: 'parley_xie',
        label: (s) =>
          s.relics.includes('baibao_token')
            ? '以玄铁令印信联络谢无咎，结清九州商路最后一批红利与阵材'
            : '托百宝斋旧识传讯谢无咎，结清九州商路最后一批红利与阵材',
        visible: (s) => isLoyalCompanion(s, 'xie_wujiu'),
        subtext: '九州商路逐处清账、调集阵材，耗时六载。',
        insightTags: ['谢无咎专属', '大额灵石与声望'],
        effect: {
          timeMonths: 72,
          spiritStones: 320,
          renown: 8,
          beatDelta: 1,
          trackActionKey: 'companion_parley',
          companionUpdates: {
            xie_wujiu: {
              affectionDelta: 8,
              markSeen: true,
              chronicle: '于星潮前夕替你折出九州商路余利，送来三百二十灵石星港筹资。',
            },
          },
        },
        outcome: [
          (s) =>
            isDaoPartner(s, 'xie_wujiu')
              ? '不过七日，三辆玄铁马车趁夜驶到山下，赶头一辆的竟是谢无咎本人。他卸下折合三百二十灵石的两箱灵晶，又把一叠写着你们两人名字的契纸压在箱底，说自家的本钱，用不着打借条。'
              : '不过七日，百宝斋三辆玄铁马车趁夜驶到山下，卸下折合三百二十灵石的两箱纯净灵晶，另附谢无咎亲笔字条：“留着布阵渡劫，别替我省灵石。两界星港若能建成，日后沧溟航线我分你一半干股。”',
          (s) =>
            isDaoPartner(s, 'xie_wujiu')
              ? '此后六载，他在总号与观星台之间两头跑，白日替你清点各路送来的阵材，夜里就着星光拨算珠，把破关要用的每一枚灵石都核了三遍。问他累不累，他只说：“亏了旁人的，我不心疼。亏了你，我睡不着。”'
              : '此后六载，九州各路阵材循着百宝商路陆续送上山来。你逐一清点布设，观星台四周的护阵一层层厚实起来。',
        ],
        outcomeContinueLabel: '收妥筹资，重回观星台',
        bridgeNote: (s) =>
          isDaoPartner(s, 'xie_wujiu')
            ? '谢无咎亲自押来三百二十灵石，又陪你打理了六载阵材。'
            : '谢无咎送来三百二十灵石商路余利，六载布设，护阵已成。',
        next: 'act5_hub',
      },
      {
        id: 'parley_cang',
        label: '请教苍溟长明元年九剑星阵古式，淬炼横渡罡风之锋',
        visible: (s) => isLoyalCompanion(s, 'cang_ming'),
        subtext: '九剑古式非朝夕可成，须苦练六载。',
        insightTags: ['苍溟专属', '修为暴涨'],
        effect: {
          timeMonths: 72,
          might: 15,
          mind: 8,
          beatDelta: 1,
          trackActionKey: 'companion_parley',
          companionUpdates: {
            cang_ming: {
              affectionDelta: 8,
              markSeen: true,
              chronicle: '倾囊相授长明元年初代先贤共创的星海御风古式。',
            },
          },
        },
        outcome: [
          (s) =>
            isCangMingReborn(s)
              ? '苍溟一改往日漫不经心的腔调，亲手在青石地上划出九道深深剑沟，将长明元年诸位初代剑尊横渡域外罡风时悟出的御风古式一字不漏拆解给你。六载苦练后，你随手一划便能引动周天星光护身。'
              : '断玉悬于半空，青光在石壁上刻出九道凌厉剑痕。苍溟收起往日嗤笑，将长明元年诸位初代剑尊横渡域外罡风时悟出的御风古式逐一拆解给你。六载苦练后，你随手一划便能引动周天星光护身。',
        ],
        outcomeContinueLabel: (s) =>
          isCangMingReborn(s) ? '收剑拱手，返回观星台' : '谢过古剑前辈，返回观星台',
        bridgeNote: '习得长明元年星海御风古式，元婴神通大进。',
        next: 'act5_hub',
      },
      {
        id: 'parley_su',
        label: (s) => {
          if (isSuImmortal(s)) {
            return '与青囊证道的苏知微共研《青囊医典》养脉古方，推演唤醒九州灵潮之理';
          }
          const knowsRecord = Boolean(
            s.flags.act4_mortal_truth_found ||
              s.completedThreads.includes('thread_qingzhou_plague') ||
              s.completedThreads.includes('thread_act3_hearth') ||
              s.truthClues.includes('clue_mortal_blindspot') ||
              s.truthClues.includes('clue_mortal_bloodline') ||
              s.flags.act5_eve_done
          );
          if (isSuZhiweiAliveInAct5(s)) {
            return knowsRecord
              ? '致信青州杏林问安苏知微，重读《青囊医典》体悟草木温脉之理'
              : '致信青州杏林问安苏知微，探问城外凡尘近况与药庐旧札';
          }
          const aged = getAgeYears(s.ageMonths) >= 120;
          if (s.flags.act5_eve_done) {
            return aged
              ? '回信青州杏林阿芸一脉传人，补问南岭草木温脉的医案细目'
              : '回信青州杏林阿芸，补问南岭草木温脉的医案细目';
          }
          if (!knowsRecord) {
            return '致信青州杏林旧址，探问故人药庐近况与遗留医札';
          }
          if (s.flags.act4_mortal_truth_found) {
            return aged
              ? '致信青州杏林，请阿芸一脉传人寄来续写的《青囊医典》细读'
              : '致信青州杏林，请苏知微徒弟阿芸寄来续写的《青囊医典》细读';
          }
          return '致信青州杏林药庐，请守灯后人寄来续写的《青囊医典》细读';
        },
        subtext: '医理草木须静心参悟，前后耗时六载。',
        visible: (s) => isSuWarm(s),
        insightTags: (s) => [
          isSuImmortal(s) ? '苏知微青囊同行' : '青州杏林传灯',
          s.truthClues.includes('clue_mortal_bloodline')
            ? '印证太古灵潮生息'
            : '得秘闻【太古灵潮盛衰碑】',
          '心境与入世大涨',
        ],
        effect: (s) => {
          const hadClue = s.truthClues.includes('clue_mortal_bloodline');
          const aged = getAgeYears(s.ageMonths) >= 120;
          const heirLabel = aged ? '青州杏林阿芸一脉传人' : '青州杏林阿芸';
          return {
            timeMonths: 72,
            mind: 16,
            worldly: 10,
            beatDelta: 1,
            trackActionKey: 'companion_parley',
            addTruthClues: ['clue_mortal_bloodline'],
            companionUpdates: isSuZhiweiAliveInAct5(s)
              ? {
                  su_zhiwei: {
                    affectionDelta: 8,
                    markSeen: true,
                    chronicle: isSuImmortal(s)
                      ? '与你在观星台并肩推演六载《青囊医典》温脉古方，将草木生息与九州灵潮融会贯通。'
                      : '星潮前夕托驿卒捎来近札与干杏花瓣，以半生凡尘脉案稳你道心。',
                  },
                }
              : undefined,
            logSummary: isSuImmortal(s)
              ? '与青囊证道的苏知微共研《青囊医典》六载，彻底悟通草木温润九州灵潮之理。'
              : isSuZhiweiAliveInAct5(s)
              ? hadClue
                ? '星潮前夕致信青州杏林问安苏知微，重温医案印证【太古灵潮盛衰碑】之理。'
                : '星潮前夕致信青州杏林问安苏知微，重读医案悟得【太古灵潮盛衰碑】之理。'
              : hadClue
              ? `星潮前夕得${heirLabel}寄来续写《青囊医典》，重温印证【太古灵潮盛衰碑】生息之理。`
              : `星潮前夕得${heirLabel}寄来续写《青囊医典》，补悟【太古灵潮盛衰碑】生息之理。`,
          };
        },
        outcome: [
          (s) => {
            if (isSuImmortal(s)) {
              return '观星台石案铺满手绘药图与山河脉络。你与苏知微对坐六载，以元婴神识合她青囊生息之理细细校验百草温润地脉之法。合卷抬头时，窗外星辉洒在二人袖口，你胸中已多出一份足令九州山河提前回春的从容底气。';
            }
            const aged = getAgeYears(s.ageMonths) >= 120;
            const knowsRecord = Boolean(
              s.flags.act4_mortal_truth_found ||
                s.completedThreads.includes('thread_qingzhou_plague') ||
                s.completedThreads.includes('thread_act3_hearth') ||
                s.truthClues.includes('clue_mortal_blindspot')
            );
            if (isSuZhiweiAliveInAct5(s)) {
              if (!knowsRecord) {
                return '油灯下，你展开苏知微托驿卒捎来的近札与两卷夹着干杏花瓣的手抄医案。原来这些年她一直记着青州草木与凡人脉象的生息之理，读罢字里行间那股温润清明，你竟初次悟透了太古灵潮盛衰的真意。';
              }
              return `油灯下，你展开苏知微托驿卒捎来的近札，又一页页重读那些夹着干杏花瓣的《青囊医典》。从青州山瘴到${s.flags.act4_mortal_truth_found ? '槐阴古碑' : '数十载凡人医卷'}，她用半生心血记下的生息脉理，此刻全化作你心海里最安稳的基石。`;
            }
            if (s.flags.act5_eve_done) {
              const sender = aged ? '承继阿芸一脉的杏林传人' : '阿芸';
              return `月余后青州驿马辗转送回一卷油布封好的南岭脉案补注。${sender}遣杏林义诊游医沿山路踏勘，在纸尾细细标出了七处草木丰茂、生机暗涌的暖脉谷口，并附言青州药舍薪火已蓄满，静候春回。油灯下读罢，你胸口多了一分脚踏实地的沉静。`;
            }
            const senderQuote = aged
              ? '承继阿芸一脉的青州杏林传人在扉页用端正小楷写着：“先师与阿芸师祖生前未竟的南岭草木脉案，后学已代为续完，并托游医沿山路绘齐七处暖脉谷口。谨奉前辈一阅，青州杏林灯火不绝，望君珍重。”'
              : '苏知微的徒弟阿芸在扉页用端正小楷写着：“师父生前未竟的南岭草木脉案，弟子已替她续完，并托游医沿山路绘齐七处暖脉谷口。谨奉前辈一阅，青州杏林灯火不绝，望君珍重。”';
            return `月余后，青州驿马辗转送来一卷油布包得严实的书册与一小包新焙秋桂花。${senderQuote}油灯下细读每一页字迹，人间代代相传的温热护住了你的灵台清明。`;
          },
        ],
        outcomeContinueLabel: '合上医典，返回观星台',
        bridgeNote: '细读《青囊医典》养脉古方，人间薪火在心底澄明不灭。',
        next: 'act5_hub',
      },
      {
        id: 'parley_back',
        label: '暂不发讯，起身返回观星台',
        next: 'act5_hub',
      },
    ],
  },

  // ==================== 卷五随机奇遇（3则星潮见闻） ====================
  rand_act5_dying_sect: {
    id: 'rand_act5_dying_sect',
    act: 'act5',
    isRandomEvent: true,
    title: '封山孤钟',
    subtitle: '星潮见闻 · 封山余音',
    location: '云岭东麓 · 浅脉古宗',
    paragraphs: [
      '你御剑掠过云岭东麓，忽然听见群山间响起七声绵长的铜钟。一座传承八百年的中等剑派因灵潮低谷暂歇外山，护山大阵徐徐敛去光华。',
      '青石阶上留守着一位白发老道。几口樟木箱大敞，里头是宗门积存的典籍拓片与灵砂，正分装赠予过路散修与山民。见你气息深沉，他拱手淡笑：“小宗难扛三千年低潮，弟子们先散入人间谋生，待来日灵潮回春再重开山门。前辈用得上，拿去便是。”',
    ],
    choices: [
      {
        id: 'r5_sect_preserve',
        label: '郑重行晚辈礼，收存半卷上古地脉残图并助老道封好祖师祠堂',
        insightTags: ['心境与声望', '正道仁心'],
        effect: {
          mind: 10,
          renown: 10,
          righteous: 8,
        },
        outcome: [
          '你落步石阶，亲自以元婴真元在祖师祠堂外刻下百年避尘禁制，只取走那半卷记载九州支脉流向的残图。白发老道眼眶微红，冲你深深一揖。走出山门数里，那口孤钟才彻底停了余音。',
        ],
        outcomeContinueLabel: '收好残图 · 归返观星台',
        bridgeNote: '云岭古宗暂封山门待春归，令你更明重唤灵潮之重。',
        next: '__RETURN__',
      },
      {
        id: 'r5_sect_buy_cache',
        label: '留下一百二十灵石作山门凡俗安家费，收走宗门最后一批金脉灵砂与凝神琥珀',
        requirement: { minSpiritStones: 120, lockReason: '需灵石 120' },
        insightTags: ['公道易货', '获金脉灵砂与凝神琥珀'],
        effect: {
          spiritStones: -120,
          mind: 6,
          righteous: 4,
          grantMarketGoods: [
            { goodId: 'golden_vein_sand', qty: 1, unitCost: 60 },
            { goodId: 'soul_amber', qty: 1, unitCost: 60 },
          ],
        },
        outcome: [
          '老道本不肯收，听你说这笔钱拿去替山下杂役和老人置办安家田产，这才颤抖着双手接过灵石。你拎走那两箱珍稀灵材，身后的古老山门稳稳合上了朱漆木门。',
        ],
        outcomeContinueLabel: '收入行囊 · 归返观星台',
        bridgeNote: '以灵石换得云岭古宗珍藏灵材，也算替山脚凡人留了安稳生计。',
        next: '__RETURN__',
      },
      {
        id: 'r5_sect_silent',
        label: '只默默伫立片刻，观古阵敛息砺剑意后转身离去',
        insightTags: ['冷眼出世', '修为与心境大涨'],
        effect: { mind: 12, might: 6, worldly: -8 },
        outcome: [
          '世间万宗皆有枯荣盛衰，潮起潮落本是天道常态。你凝视护山大阵收敛前的最后一缕灵流走势，心底剑意反添三分通透，对着山门微微颔首，旋即化虹离去。',
        ],
        outcomeContinueLabel: '化虹而去 · 返回观星台',
        next: '__RETURN__',
      },
    ],
  },

  rand_act5_false_prophet: {
    id: 'rand_act5_false_prophet',
    act: 'act5',
    isRandomEvent: true,
    title: '惑众妖坛',
    subtitle: '星潮见闻 · 江湖妖言',
    location: '西泽荒原 · 骗财土坛',
    paragraphs: [
      '西泽荒原聚着三百余心神惶惑的散修。土坛上，一名装神弄鬼的赤袍金丹挥旗嘶吼，指着天上那道星河霓光大放妖言，谎称天象降灾，唯有献出全部灵石与法器替他修坛，方能换一张「避劫仙籍」。',
      '已有不少轻信谣言的炼气散修含泪交出毕生积蓄，坛脚堆满灵石与粗糙假符。',
    ],
    choices: [
      {
        id: 'r5_prophet_truth',
        label: '以元婴清音压全场，道破三千年星潮与沧溟星海真相唤醒众修',
        visible: (s) => s.truthClues.length >= 4,
        insightTags: (s) => [
          '真相专属',
          '声望大增',
          !s.tags.includes('demonic_sovereign') && s.alignment.righteous >= -30
            ? '问星同盟'
            : '震散骗徒',
        ],
        effect: (s) => {
          const canRally =
            !s.tags.includes('demonic_sovereign') &&
            (s.tags.includes('sky_slayer_ally') || s.alignment.righteous >= -30);
          return {
            mind: 10,
            renown: 14,
            righteous: 8,
            addTags:
              !s.tags.includes('demonic_sovereign') && s.alignment.righteous >= -30
                ? ['sky_slayer_ally']
                : undefined,
            setFlags: { r5_prophet_joined_ally: canRally },
          };
        },
        outcome: [
          (s) =>
            s.flags.r5_prophet_joined_ally
              ? '荒原骤静。你凌空落定土坛前，将三千年灵潮潮汐与古天门星海真相朗声道破，又挥袖震碎骗徒手里的劣质假符。几十名尚存志气的筑基散修如梦初醒，拱手愿随问星同盟共迎星海重开。'
              : '荒原骤静。你凌空落定土坛前，将三千年灵潮潮汐与古天门星海真相朗声道破，又挥袖震碎骗徒手里的劣质假符。台下众修虽忌惮你周身霸气不敢近身，仍如梦初醒般夺回灵石各自散去。',
        ],
        outcomeContinueLabel: '散去人群 · 归返观星台',
        bridgeNote: (s) =>
          s.flags.r5_prophet_joined_ally
            ? '你在西泽荒原拆穿妖言唤醒数百散修，问星同盟声势又盛一分。'
            : '你在西泽荒原当众拆穿骗局，数百散修纷纷散去。',
        next: '__RETURN__',
      },
      {
        id: 'r5_prophet_smash',
        label: '一掌震碎惑众土坛，拿下疯癫金丹将灵石发还众修',
        insightTags: ['雷霆出手', '修为与声望'],
        effect: {
          might: 8,
          renown: 10,
          righteous: 6,
        },
        outcome: [
          '懒得废话。元婴掌风横扫过去，土坛连同装神弄鬼的骗徒一齐掀翻，散落坛脚的灵石袋各自飞回失主手中，众修千恩万谢作鸟兽散。',
        ],
        outcomeContinueLabel: '拂袖离去 · 归返观星台',
        bridgeNote: '顺手拍散荒原惑众妖坛，免得星潮前夕再添流言。',
        next: '__RETURN__',
      },
      {
        id: 'r5_prophet_loot',
        label: '冷眼驱散闹剧，顺手收走骗徒暗藏的二百二十块私囊灵石',
        insightTags: ['得灵石 220', '冷峻行事'],
        effect: {
          spiritStones: 220,
          righteous: -8,
        },
        outcome: [
          '你一袖将装神弄鬼的赤袍金丹扫出十丈，在众人惊愕的目光里收起他暗袋里二百二十块灵石。这笔横财留在骗子手里纯属糟蹋，正好拿去填你渡劫布阵的筹码。',
        ],
        outcomeContinueLabel: '收好灵石 · 归返观星台',
        bridgeNote: '在西泽荒原顺手收了一笔骗徒私囊灵石。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act5_mortal_harvest: {
    id: 'rand_act5_mortal_harvest',
    act: 'act5',
    isRandomEvent: true,
    title: '麦田春和',
    subtitle: '星潮见闻 · 人间沃土',
    location: '南岭深谷 · 无名农庄',
    paragraphs: [
      (s) => {
        const fieldScene =
          s.seasonIndex === 0
            ? '百亩青翠麦苗豁然铺开。土坯农舍炊烟袅袅，犬吠鸡鸣清亮安稳。抬头看，九霄星河霓光正静静映照谷口，几缕温润星露悄无声息融入田垄泥土，天生没有灵根的农人弯腰锄草引水，神色平和从容。'
            : s.seasonIndex === 1
            ? '百亩麦浪豁然铺开。土坯农舍炊烟袅袅，犬吠鸡鸣清亮安稳。抬头看，九霄星河霓光正静静映照谷口，几缕温润星露悄无声息融入田垄泥土，天生没有灵根的农人挥镰抢收夏麦，满脸丰收笑意。'
            : s.seasonIndex === 2
            ? '百亩沉甸甸的秋禾豁然铺开。土坯农舍炊烟袅袅，犬吠鸡鸣清亮安稳。抬头看，九霄星河霓光正静静映照谷口，几缕温润星露悄无声息融入田垄泥土，天生没有灵根的农人挥镰抢收秋粮，神色平和安乐。'
            : '一片覆着薄霜的冬麦静田豁然铺开。土坯农舍炊烟袅袅，犬吠鸡鸣清亮安稳。抬头看，九霄星河霓光正静静映照谷口，几缕温润星露悄无声息融入田垄泥土，天生没有灵根的农人在场院翻晒干粮，安稳度冬。';
        return `穿过灵气稀疏的黑石谷，${fieldScene}`;
      },
      (s) => {
        const rainAsk =
          s.seasonIndex === 0
            ? '看这天色，入夏抽穗前准能下场好透雨吧'
            : s.seasonIndex === 1
            ? '看这天色，秋播前准能下场好透雨吧'
            : s.seasonIndex === 2
            ? '看这天色，冬麦下种前准能下场好透雨吧'
            : '看这天色，开春返青前准能下场好瑞雨吧';
        const actionDesc =
          s.seasonIndex === 3
            ? '呵了口白气笑道'
            : '顺手抹了把汗笑道';
        return `一名晒得黝黑的老农见你衣袂染尘，热情地舀了半碗热腾腾的小米粥递来，${actionDesc}：“客官从北边来？天上那道彩河挂了这么些年，地里庄稼倒一年比一年壮实，${rainAsk}？”`;
      },
    ],
    choices: [
      {
        id: 'r5_wheat_protect',
        label: '喝尽热粥，暗中替山谷布下一道聚露护禾的温润小阵',
        insightTags: (s) => [
          '红尘入世',
          '心境大涨',
          s.truthClues.includes('clue_mortal_bloodline')
            ? '印证太古灵潮生息'
            : '得秘闻【太古灵潮盛衰碑】',
        ],
        effect: (s) => ({
          mind: 12,
          worldly: 10,
          righteous: 6,
          addTruthClues: ['clue_mortal_bloodline'],
          setFlags: {
            r5_wheat_had_clue: s.truthClues.includes('clue_mortal_bloodline'),
          },
          logSummary: '南岭农庄布温润小阵护禾，观人间沃土生机悟得【太古灵潮盛衰碑】真意。',
        }),
        outcome: [
          (s) =>
            `米粥滚烫朴素，带着久违的谷物香。你放回粗瓷碗，转身出谷时指尖逼出数缕温和土元灵息埋入山石，化作顺应四时的挡风聚露之阵。回头再望，农舍灯火与天际星辉交相映照，${
              s.flags.r5_wheat_had_clue
                ? '你对太古灵潮藏于人间草木的真意又悟透了三分'
                : '你初次悟透了太古灵潮藏于人间草木的真意'
            }。`,
        ],
        outcomeContinueLabel: '辞别农庄 · 归返观星台',
        bridgeNote: '南岭麦田一碗热粥，让你深切体会到生机藏于人间沃土的真意。',
        next: '__RETURN__',
      },
      {
        id: 'r5_wheat_ponder',
        label: (s) =>
          s.seasonIndex === 3
            ? '道谢辞过，立于谷口静看冬田炊烟半晌'
            : '道谢辞过，立于谷口静看田野翻涌半晌',
        insightTags: ['心境圆满', '出世清观'],
        effect: {
          mind: 14,
          worldly: -4,
        },
        outcome: [
          (s) =>
            s.seasonIndex === 3
              ? '你没有打破山谷的宁静。寒风掠过冬田沙沙作响，高天星河澄澈无声。星海万里固然辽阔，这山坳里安稳升起的炊烟，同样藏着天地间最绵长的生机。'
              : '你没有打破山谷的宁静。风吹禾浪沙沙作响，高天星河澄澈无声。星海万里固然辽阔，这山坳里安稳升起的炊烟，同样藏着天地间最绵长的生机。',
        ],
        outcomeContinueLabel: '默然离谷 · 归返观星台',
        bridgeNote: '南岭深谷一瞥，你对天地潮汐与仙凡自在多了几分透彻。',
        next: '__RETURN__',
      },
    ],
  },

  // ==================== 卷五终关：化神问道（三阶互动渡劫 / 逍遥隐世分岔） ====================
  act5_deity_breakthrough: {
    id: 'act5_deity_breakthrough',
    act: 'act5',
    title: '化神问道',
    subtitle: '卷五终关 · 星河交感',
    location: '星河正下 · 问道绝巅',
    checkpoint: true,
    checkpointLabel: '卷五 · 化神问道关口',
    tribulationStage: {
      gate: 'deity_transform',
      step: 1,
      totalSteps: 3,
      stageLabel: '一阶 · 引动星潮',
    },
    paragraphs: [
      {
        when: () => true,
        text: '问道绝巅云海翻涌，九霄星辉如瀑倾泻在青石岩壁上。你盘膝落座，紫府内的元婴已丰满至极，只差一步便可神游太虚，令神魂与山河星辰相合，踏入寿逾两千载的【化神问道】之境。',
        again: '你再登问道绝巅，在九霄星辉下盘膝落座。',
      },
      {
        when: () => true,
        text: '踏入化神之后，你的神识便能直抵古天门星阵，成为三千年间唯一足以点亮归航星路或决定九州去向之人。此关雷火极烈，须经数十载稳境方成大道。',
        again: '',
      },
      {
        when: (s) => !s.truthClues.includes('clue_gate_weakness'),
        text: '心头隐隐闪过一丝警意：你尚未亲赴中州群雄会探明【天门归航古阵】的九座星标，此刻若径直破境叩门，待古天门重开之时，只怕难以借古阵重通两界。',
      },
      {
        when: (s) =>
          s.alignment.righteous >= -20 &&
          s.flags.act5_final_vow !== 'bonded' &&
          ((s.truthClues.length >= 4 && s.mind >= 300) ||
            (s.relics.includes('mortal_hearth_talisman') && s.mind >= 220)),
        text: (s) => {
          const concealWay = knowsEarthTideLore(s)
            ? '借藏息古法敛去锋芒、携千载逍遥寿数归隐青山'
            : '借枯石龟息秘术敛尽元婴神芒、携千载寿数归隐青山';
          return `你指尖忽然停顿半寸。化神虽能叩问沧溟星海，却也意味着要背负九州三千年星路重担。若在合道前最后一瞬淡然收锋，${concealWay}，这万里河山与人间烟火，不也同样自在逍遥？`;
        },
      },
    ],
    choices: [
      {
        id: 'deity_with_lotus',
        label: '服下【太阴育婴莲】，护持元婴引动星潮起势渡化神大劫',
        subtext: '正统丹宝途径：消耗【太阴育婴莲】且须心境 ≥ 180，稳健开启三阶化神大劫。',
        blindSubtext: '正统丹宝途径：消耗【太阴育婴莲】且须心境足够沉稳，稳健开启三阶化神大劫。',
        visible: (s) => s.relics.includes('nascent_lotus'),
        requirement: {
          minMind: 180,
          lockReason: '借霜莲合道化神须心境 ≥ 180',
        },
        insightTags: ['正统丹宝', '消耗【太阴育婴莲】', '启三阶化神大劫'],
        effect: {
          timeMonths: 0,
          removeRelics: ['nascent_lotus'],
          might: 8,
          mind: 8,
          setFlags: {
            deity_method: 'lotus',
            deity_guardian_ready: false,
            deity_pure_injured: false,
            deity_retreat_months: 360,
          },
          tribulationUpdate: {
            start: {
              gate: 'deity_transform',
              totalSteps: 3,
              initialStability: 60,
              approach: 'lotus',
              note: '太阴霜莲护住紫府元婴引动星潮',
            },
          },
          logSummary: '服太阴育婴莲引动九霄星潮起势，步入化神大劫九霄罡雷之关。',
        },
        outcome: [
          '霜莲入口即化，清冽太阴真气裹住紫府元婴。九霄星辉骤然垂落绝巅，云海深处紫金罡雷应声汇聚——第二重九霄罡雷大劫正轰然压顶！',
        ],
        outcomeContinueLabel: '寒华护魂 · 迎九霄罡雷',
        next: 'act5_deity_trib_2',
      },
      {
        id: 'deity_with_companion',
        label: '邀结契道侣或生死挚交护法共抗化神雷劫，稳步引动星潮合道',
        subtext: '唯有结契道侣、生死挚交或情谊≥70的至交，方愿冒化神雷劫之险替你护法。',
        blindSubtext: '唯有结契道侣、生死挚交或情谊极深的至交，方愿冒化神雷劫之险替你护法。',
        visible: (s) =>
          getAllActiveCompanionIds(s).some(
            (id) =>
              isLoyalCompanion(s, id) &&
              (hasDeepBond(s, id) || s.companions[id].affection >= 70)
          ),
        insightTags: ['道侣/挚交护法', '大幅增稳度', '启三阶化神大劫'],
        effect: (s): ChoiceEffect => {
          const updates: NonNullable<ChoiceEffect['companionUpdates']> = {};
          let guardCount = 0;
          for (const id of getAllActiveCompanionIds(s)) {
            if (
              isLoyalCompanion(s, id) &&
              (hasDeepBond(s, id) || s.companions[id].affection >= 70)
            ) {
              guardCount += 1;
              updates[id] = {
                affectionDelta: 6,
                markSeen: true,
                chronicle: '于问道绝巅替你护法抵挡化神雷劫，共迎古天门重开。',
              };
            }
          }
          return {
            timeMonths: 0,
            might: 8,
            mind: 8,
            setFlags: {
              deity_method: 'companion',
              deity_guardian_ready: true,
              deity_pure_injured: false,
              deity_retreat_months: 360,
            },
            tribulationUpdate: {
              start: {
                gate: 'deity_transform',
                totalSteps: 3,
                initialStability: 58 + Math.min(8, guardCount * 3),
                approach: 'companion',
                note: '道侣挚交分镇绝巅护法引星潮',
              },
            },
            companionUpdates: updates,
            logSummary: '得道侣挚交护法于问道绝巅引动星潮，迎向九霄罡雷之劫。',
          };
        },
        outcome: [
          (s) => {
            const physicalIds = getAllActiveCompanionIds(s).filter((id) => {
              if (
                !isLoyalCompanion(s, id) ||
                (!hasDeepBond(s, id) && s.companions[id].affection < 70)
              ) {
                return false;
              }
              if (id === 'cang_ming') return isCangMingReborn(s);
              return true;
            });
            const physical = physicalIds.map(companionDisplayName);
            const hasJadeCangMing =
              !isCangMingReborn(s) &&
              isLoyalCompanion(s, 'cang_ming') &&
              (hasDeepBond(s, 'cang_ming') || s.companions.cang_ming.affection >= 70);

            if (physical.length === 0 && hasJadeCangMing) {
              return '劫云压顶之际，焦黑断玉自行悬于你头顶三尺，苍溟燃起三千年积蓄的青色剑意，硬生生替你引偏了最狂烈的初重紫金天雷。';
            }
            if (physical.length === 0) {
              return '劫云压顶之际，挚友早先留下的护道灵光与阵盘应劫而起，替你削去了第一重最狂烈的天雷余波。';
            }
            if (physical.length === 1) {
              const singleMethod =
                physicalIds[0] === 'xie_wujiu'
                  ? '玄铁避雷阵与灵盾华光直迎雷幕'
                  : physicalIds[0] === 'su_zhiwei'
                  ? '青囊草木生息大阵化作温润碧幕护住绝巅'
                  : '剑气与灵光直迎雷幕';
              const base = `劫云压顶之际，${physical[0]}孤身立于绝巅外缘，${singleMethod}，硬生生替你拦下了第一重劫雷余波。`;
              return hasJadeCangMing
                ? `${base}头顶三尺处，焦黑断玉亦嗡鸣绽放青芒，苍溟以剑识替你引偏了一道斜刺而来的紫雷。`
                : base;
            }
            const posPhrase = physical.length === 2 ? '分守绝巅两侧' : '分立绝巅四方';
            const multiMethod = physicalIds.includes('su_zhiwei')
              ? '剑气、阵光与青囊生息清辉'
              : physicalIds.includes('xie_wujiu')
              ? '剑气与阵光'
              : '双剑寒芒与灵光';
            const base = `劫云压顶之际，${formatNameList(physical)}${posPhrase}，${multiMethod}织成一片不透风的穹盖，硬生生替你削去了三成天雷余波。`;
            return hasJadeCangMing
              ? `${base}你头顶三尺处，焦黑断玉亦绽出澄澈青光，苍溟以三千年剑识替你护住灵台。`
              : base;
          },
          '初潮既引，九霄云海深处更浩瀚的紫金罡雷轰鸣滚落——化神第二劫已至！',
        ],
        outcomeContinueLabel: '并肩定心 · 迎九霄罡雷',
        next: 'act5_deity_trib_2',
      },
      {
        id: 'deity_with_stones_array',
        label: '凭商道阵理豪掷五百二十灵石布设九霄引雷大阵，硬卸化神紫雷',
        subtext: '商道/阵道专属：须持【九州灵脉契】或具青岚商名/心境≥200 阵理且备足 520 灵石。',
        blindSubtext: '商道/阵道专属：须持【九州灵脉契】，或具青岚商名、或以沉稳心境通晓阵理，且备足 520 灵石。',
        visible: (s) =>
          s.relics.includes('spirit_vein_deed') ||
          s.tags.includes('merchant_fame') ||
          s.mind >= 200,
        requirement: {
          minSpiritStones: 520,
          lockReason: '布设九霄引雷大阵须灵石 520',
        },
        insightTags: ['商道/阵道专属', '耗灵石 520', '启三阶化神大劫'],
        effect: {
          timeMonths: 0,
          spiritStones: -520,
          might: 8,
          mind: 6,
          setFlags: {
            deity_method: 'stones_array',
            deity_guardian_ready: false,
            deity_pure_injured: false,
            deity_retreat_months: 396,
          },
          tribulationUpdate: {
            start: {
              gate: 'deity_transform',
              totalSteps: 3,
              initialStability: 56,
              approach: 'stones_array',
              note: '九霄引雷大阵导去初重紫雷',
            },
          },
          logSummary: '于问道绝巅布下九霄引雷大阵引动星潮，迎向九霄罡雷之劫。',
        },
        outcome: [
          '折合五百二十灵石的上品灵晶嵌入问道台九座雷柱，撑起一重金碧交辉的引雷大阵。初重紫雷七成雷威被导入山腹消解，阵心之上第二重紫金罡雷旋即轰鸣降临！',
        ],
        outcomeContinueLabel: '催动阵柱 · 迎九霄罡雷',
        next: 'act5_deity_trib_2',
      },
      {
        id: 'deity_pure_will',
        label: (s) => `不借外物丹药，凭${journeySpanZai(s)}磨砺出的修为与道心硬渡化神天劫`,
        subtext: (s) =>
          `无丹无阵孤身迎雷：修为+心境≥620 起手不受伤，320 至 619 且心境≥110 带伤强起，不足则雷劫道消（当前修为+心境 ${s.might + s.mind}，心境 ${s.mind}）。次劫压势，稳度先折 ${TRIBULATION_SHOCK.deity_transform}。`,
        blindSubtext: (s) => {
          const total = s.might + s.mind;
          return `无丹无阵孤身迎雷：${
            total >= 620
              ? hintBareStart(s, 'deity_transform', getDeityBareStart(true))
              : total >= 320 && s.mind >= 110
              ? '你眼下底蕴只够带伤强起，凶险未卜。'
              : '你眼下底蕴尚浅，贸然迎雷必致雷劫道消。'
          }`;
        },
        insightTags: (s) => [
          '孤身强渡',
          `无伤≥620 / 320~619且心境≥110险起（当前${s.might + s.mind}，心境${s.mind}）`,
        ],
        effect: (s): ChoiceEffect => {
          const strong = s.might + s.mind >= 620;
          const collapse = !strong && (s.might + s.mind < 320 || s.mind < 110);
          if (collapse) {
            return {
              timeMonths: 0,
              setFlags: { deity_pure_failed: true, deity_pure_injured: false },
              tribulationUpdate: null,
              logSummary: '无宝无阵强扛化神紫金雷劫，底蕴与心境双双失守，魂散道消于绝巅。',
            };
          }
          return {
            timeMonths: 0,
            might: strong ? 8 : -4,
            mind: strong ? 8 : -2,
            setFlags: {
              deity_method: strong ? 'pure_will' : 'pure_will_injured',
              deity_pure_failed: false,
              deity_pure_injured: !strong,
              deity_guardian_ready: false,
              deity_retreat_months: 432,
            },
            tribulationUpdate: {
              start: {
                gate: 'deity_transform',
                totalSteps: 3,
                initialStability: getDeityBareStart(strong),
                approach: strong ? 'pure_will' : 'pure_will_injured',
                note: strong ? '孤身硬撼星潮起势' : '带伤硬撼初雷，灵光微颤',
              },
            },
            logSummary: strong
              ? '于问道绝巅孤身硬接星潮初雷，昂首迎向九霄罡雷大劫。'
              : '孤身硬扛初重化神紫雷虽受震荡，仍死守灵台步入第二重罡雷。',
          };
        },
        outcome: [
          (s) =>
            s.flags.deity_pure_failed
              ? '无丹无阵之下，九道紫金雷柱如天河倾泻砸碎你的护体灵光。心境防线在雷音轰鸣里崩解，未及合道的元婴瞬间被天火吞没，只余一缕余灰飘向星河。'
              : !s.flags.deity_pure_injured
              ? `初重紫金雷柱接连灌顶，你凭着${journeySpanZai(s)}修出的深厚底蕴屹立不退，昂首望向云海深处更为炽烈的第二重九霄罡雷！`
              : `初重紫金雷柱震裂护体灵光，血沫漫出唇角！你咬碎牙关寸步未退，顶着焦烟迎向第二重九霄罡雷！`,
        ],
        outcomeContinueLabel: (s) =>
          s.flags.deity_pure_failed
            ? '雷劫道消 · 展卷终局'
            : '孤勇仰天 · 迎九霄罡雷',
        next: (s) => (s.flags.deity_pure_failed ? 'ending_fallen_path' : 'act5_deity_trib_2'),
      },
      {
        id: 'deity_seal_earth_immortal',
        label: (s) => {
          const concealText = knowsEarthTideLore(s)
            ? '以藏息古法敛锋入山'
            : '以枯石龟息秘术敛尽神芒';
          return `【红尘逍遥】不恋星海纷争，于合道前一息收剑自适、${concealText}`;
        },
        subtext:
          '放下星海重担，携千载清静寿元游历九州青山酒肆（未立同行死誓方可自适归隐），收束此世仙途归于终局【红尘逍遥仙】。',
        visible: (s) =>
          s.alignment.righteous >= -20 &&
          s.flags.act5_final_vow !== 'bonded' &&
          ((s.truthClues.length >= 4 && s.mind >= 300) ||
            (s.relics.includes('mortal_hearth_talisman') && s.mind >= 220)),
        insightTags: ['红尘逍遥仙', '青山自在'],
        effect: () => ({
          timeMonths: 12,
          mind: 12,
          worldly: 10,
          logSummary: '于问道绝巅淡然收剑，不恋星海高名，携千载清静寿数隐入九州青山与人间酒肆。',
        }),
        outcome: [
          (s) =>
            s.relics.includes('mortal_hearth_talisman')
              ? `元婴将要破壳化神的刹那，你却唇角微扬，反手落下九道敛息灵印。沸腾冲天的神魂气息柔顺沉回丹田，连一丝锋芒都隐没在【藏息古印】与${journeySpanZai(s)}澄澈心境之下。`
              : `元婴将要破壳化神的刹那，你却唇角微扬，反手落下九道敛息灵印，将满身元婴神芒温润敛入骨髓，在${journeySpanZai(s)}澄澈道心遮掩下寂然如清风拂山。`,
          '高天之上的星河霓光依旧温柔流转，古天门自有后人前去叩响，九州山河亦自会顺应潮汐迎来下一个春天。你望着云海深处轻笑一声，转身离去。',
          '你起身抖落{{robe}}石屑，把佩剑裹进青布长囊，迎着初升的淡白晨光走下山去。从今往后，这千载逍遥寿元只属于青山白云与人间酒肆。',
        ],
        outcomeContinueLabel: '步入终局 · 红尘逍遥仙',
        next: 'ending_earth_immortal',
      },
      {
        id: 'deity_back',
        label: '暂缓破境，先退回观星台再作筹备',
        next: 'act5_hub',
      },
    ],
  },

  act5_deity_trib_2: {
    id: 'act5_deity_trib_2',
    act: 'act5',
    title: '九霄罡雷',
    subtitle: '卷五 · 化神第二劫',
    location: '星河正下 · 紫金雷海',
    tribulationStage: {
      gate: 'deity_transform',
      step: 2,
      totalSteps: 3,
      stageLabel: '二阶 · 九霄罡雷',
    },
    paragraphs: [
      '星河倒垂，九道裹挟域外罡风的紫金罡雷在绝巅之上合为一股，威压令千里山岳同时低鸣。这是九州三千年间寥寥数人方能直面的化神罡雷——元婴唯有扛过此劫，方能神魂出窍与天地星辉共鸣。',
      (s) => describeTribulationOmen(s, 'deity_transform'),
      '数百载修行走到这里，你早已明白：天威再盛，也要先看清它究竟落在自己哪一处。',
    ],
    choices: [
      {
        id: 'deity_trib2_method',
        label: (s) => {
          const def = getCultivationMethodDef(s);
          return def
            ? `施展本命功法《${def.name}》${
                getMethodStage(s) >= 4 ? '至境' : ''
              }解招【${def.tribulationMoveName}】，正面迎击九霄罡雷`
            : '催动平生修为迎击九霄罡雷';
        },
        subtext: (s) => {
          const def = getCultivationMethodDef(s);
          return def
            ? `本命功法解招：${def.tribulationMoveDesc}${describeMethodAnswer(s)}`
            : '稳步抵御罡雷。';
        },
        visible: (s) => Boolean(getCultivationMethodDef(s)),
        insightTags: (s) => [getMethodStage(s) >= 4 ? '本命功法至境破劫' : '本命功法破劫', getAnswerTag(s, 'deity_transform', getMethodAnswer(s))],
        effect: (s): ChoiceEffect => {
          const gain = 34 + getMethodTribulationBonus(s);
          const def = getCultivationMethodDef(s);
          return {
            mind: 6,
            tribulationUpdate: answerTribulation(
              s,
              'deity_transform',
              getMethodAnswer(s),
              gain,
              def ? `以本命解招【${def.tribulationMoveName}】破散九霄罡雷` : '稳接九霄罡雷'
            ),
          };
        },
        outcome: [
          (s) => {
            const def = getCultivationMethodDef(s);
            const lead =
              getMethodStage(s) >= 3
                ? '数百载参悟尽数倾注这一瞬！'
                : '这部功法你参悟未深，此刻只能把平生修为一并压上！';
            return def
              ? `${lead}《${def.name}》化作璀璨道光冲霄而起，一式【${def.tribulationMoveName}】正面迎上紫金罡雷，漫天流萤星雨随之炸开！`
              : '你全力迎击九霄罡雷，将漫天雷威化作流萤星雨！';
          },
          (s) => describeAnswerEcho(s, 'deity_transform', getMethodAnswer(s)),
          '罡风渐静，星海宏钟已在云端隐隐作响，只剩最后一重问道长明之劫！',
        ],
        outcomeContinueLabel: '星雨披身 · 迎问道长明',
        next: 'act5_deity_trib_3',
      },
      {
        id: 'deity_trib2_relic',
        label: '祭起洞府百年温养的随身重宝悬于绝巅，以满韵器灵护养元婴根基',
        subtext: '养隙之法：洞府温养专属，温养阶次愈高，护持愈稳。',
        visible: (s) => getMaxNurturedRelicLevel(s).level >= 1,
        insightTags: (s) => ['温养重宝镇劫', getAnswerTag(s, 'deity_transform', 'crack')],
        effect: (s): ChoiceEffect => {
          const { level } = getMaxNurturedRelicLevel(s);
          return {
            mind: 4,
            tribulationUpdate: answerTribulation(
              s,
              'deity_transform',
              'crack',
              34 + level * 5,
              '百年温养奇物护养元婴根基'
            ),
          };
        },
        outcome: [
          '经年温养的奇物发出龙吟般清啸，悬于绝巅丈许高处织出层层光环。器灵温润的气息穿过罡雷落下，缓缓没入元婴。',
          (s) => describeAnswerEcho(s, 'deity_transform', 'crack'),
        ],
        outcomeContinueLabel: '收宝定神 · 迎问道长明',
        next: 'act5_deity_trib_3',
      },
      {
        id: 'deity_trib2_allies',
        label: '循着绝巅外围道侣与挚友的灵阵呼应，借故人心意唤定神魂',
        subtext: '守心之法：护法故人在场专属，有人替你唤住将散的神魂。',
        visible: (s) => Boolean(s.flags.deity_guardian_ready),
        insightTags: (s) => ['故人护法', getAnswerTag(s, 'deity_transform', 'echo')],
        effect: (s): ChoiceEffect => ({
          mind: 5,
          tribulationUpdate: answerTribulation(
            s,
            'deity_transform',
            'echo',
            46,
            '循护道故人呼应定住神魂'
          ),
        }),
        outcome: [
          '绝巅外缘剑光、阵旗与清辉齐齐升腾，与你遥相呼应。隔着漫天罡雷，你仍听得出那是谁在唤你。',
          (s) => describeAnswerEcho(s, 'deity_transform', 'echo'),
        ],
        outcomeContinueLabel: '灵犀相合 · 迎问道长明',
        next: 'act5_deity_trib_3',
      },
      {
        id: 'deity_trib2_vent',
        label: '散开护体真元，引罡雷贯体而过，尽数泄向东海云端',
        subtext: '泄势之法：不假外物，全凭肉身承受灼痛。',
        insightTags: (s) => ['独自承受灼痛', getAnswerTag(s, 'deity_transform', 'blaze')],
        effect: (s): ChoiceEffect => ({
          tribulationUpdate: answerTribulation(
            s,
            'deity_transform',
            'blaze',
            42,
            '引罡雷贯体泄向东海'
          ),
        }),
        outcome: [
          '你散去护体真元，任罡雷自天灵贯入、自掌心推出。一道紫金长虹掠过绝巅，落向东海深处，海天之间久久轰鸣。',
          (s) => describeAnswerEcho(s, 'deity_transform', 'blaze'),
        ],
        outcomeContinueLabel: '收掌定息 · 迎问道长明',
        next: 'act5_deity_trib_3',
      },
      {
        id: 'deity_trib2_mend',
        label: '止住元婴腾跃之势，以数百载真元徐徐温养本源',
        subtext: '养隙之法：耗去少许修为，慢慢弥合。',
        insightTags: (s) => ['略耗修为', getAnswerTag(s, 'deity_transform', 'crack')],
        effect: (s): ChoiceEffect => ({
          might: -4,
          tribulationUpdate: answerTribulation(
            s,
            'deity_transform',
            'crack',
            44,
            '以数百载真元温养本源'
          ),
        }),
        outcome: [
          '你按住元婴将要腾跃的势头，把数百载真元化作细雨，一遍遍落下去。这样的水磨功夫，你已许多年没有做过了。',
          (s) => describeAnswerEcho(s, 'deity_transform', 'crack'),
        ],
        outcomeContinueLabel: '敛元归窍 · 迎问道长明',
        next: 'act5_deity_trib_3',
      },
      {
        id: 'deity_trib2_endure',
        label: '屏息凝神独对九霄罡雷，任雷火淬身，只守神魂一点澄明',
        subtext: '守心之法：零消耗，心境愈深则稳度愈高。',
        insightTags: (s) => ['零消耗守心', getAnswerTag(s, 'deity_transform', 'echo')],
        effect: (s): ChoiceEffect => ({
          tribulationUpdate: answerTribulation(
            s,
            'deity_transform',
            'echo',
            30 + Math.min(14, Math.floor(s.mind / 16)),
            '守住神魂硬淬九霄罡雷'
          ),
        }),
        outcome: [
          '紫金罡雷贯顶而下，烧裂焦岩十丈！你稳坐雷海正中寸步未摇，任由天火一遍遍炼过元婴。',
          (s) => describeAnswerEcho(s, 'deity_transform', 'echo'),
        ],
        outcomeContinueLabel: '浴雷起身 · 迎问道长明',
        next: 'act5_deity_trib_3',
      },
    ],
  },

  act5_deity_trib_3: {
    id: 'act5_deity_trib_3',
    act: 'act5',
    title: '问道长明',
    subtitle: '卷五 · 化神末劫',
    location: '星河正下 · 合道绝巅',
    tribulationStage: {
      gate: 'deity_transform',
      step: 3,
      totalSteps: 3,
      stageLabel: '三阶 · 问道长明',
    },
    paragraphs: [
      '紫金罡雷散尽，万里星空澄澈如洗。你的神魂缓缓透出紫府，与山川灵脉、九霄星辉同时震颤——这一步踏出，便是寿逾两千载的【化神问道】之境，三千年一开的古天门亦将为你洞开。',
      '再往前一步或许无瑕，也或许前功尽弃；就此落定，则要安稳得多。',
    ],
    choices: [
      {
        id: 'deity_trib3_star_bridge',
        label: '以所证三千年星海秘闻合道九霄，争一个澄明无瑕的【化神问道】',
        subtext: (s) =>
          `集齐七卷秘闻方可启用。${forecastTribulationFinale(s, 'deity_transform', 'strive', 20)}`,
        blindSubtext: (s) => `有秘闻印证，把握更大。${hintStriveFinale(s, 'deity_transform', 20)}`,
        visible: (s) => s.truthClues.length >= 7,
        insightTags: ['争上品 · 秘闻相助', '启卷六《叩天门》'],
        effect: (s) => resolveDeityFinale(s, 'strive', 20),
        outcome: [
          (s) => {
            const out = s.flags.deity_trib_outcome;
            if (out === 'fatal') {
              return '合道刹那神魂失衡，元婴被九霄星潮震散，只余一缕余灰飘入夜空。';
            }
            if (out === 'retreated') {
              return '察觉神魂与星潮契合尚差一线，你毅然敛回元婴退下问道台。八载静修疗伤后性命无虞，蓄足底气便可再度登巅。';
            }
            if (out === 'flawless') {
              return '九州九脉与沧溟星图在神识深处豁然贯通！神魂无瑕合道，千里山河草木齐齐生辉，九霄云端应声奏响三千年来第一声宏阔天门钟鸣！数十载静修稳境过后，你以无瑕之姿步入寿逾两千载的【化神问道】之境。';
            }
            if (out === 'scarred') {
              return '秘闻为你指明了路，星潮余火却还是灼伤了紫府经脉。你带伤合道，数十载稳境过后踏入【化神问道】，头顶古天门轮廓已缓缓浮现云海。';
            }
            return '神魂与星河安稳相合，数十载稳境过后长啸震动孤峰！你正式踏入【化神问道】之境，头顶古天门轮廓已缓缓浮现云海。';
          },
        ],
        outcomeContinueLabel: (s) => {
          const out = s.flags.deity_trib_outcome;
          if (out === 'fatal') return '雷劫道消 · 展卷终局';
          if (out === 'retreated') return '带伤退关 · 返回观星台重整';
          return '化神圆满 · 启卷六《叩天门》';
        },
        bridgeNote: (s) => describeForcedRetreat(s, 'deity_transform'),
        next: (s) => {
          const out = s.flags.deity_trib_outcome;
          if (out === 'fatal') return 'ending_fallen_path';
          if (out === 'retreated') return 'act5_hub';
          return 'act6_sky_gate';
        },
      },
      {
        id: 'deity_trib3_hearth',
        label: '心怀数百载山河灯火，不求无瑕，从容散去元婴桎梏合道化神',
        subtext: (s) => forecastTribulationFinale(s, 'deity_transform', 'settle'),
        blindSubtext: hintSettleFinale('deity_transform'),
        insightTags: ['求稳 · 至多平稳成境', '启卷六《叩天门》'],
        effect: (s) => resolveDeityFinale(s, 'settle'),
        outcome: [
          (s) => {
            const out = s.flags.deity_trib_outcome;
            if (out === 'retreated') {
              return '察觉神魂震荡过剧，你果断撤去合道之势退下绝巅。八载静养后经脉安稳，待再淬火候便可重登问道台。';
            }
            if (out === 'scarred') {
              return '末道余火灼伤紫府经脉，你拭去唇边血渍寸步不退，硬生生定住合道神魂！数十载调息后踏入【化神问道】，抬眼望向缓缓现形的古天门。';
            }
            return '神魂与山河星辉缓缓融为一体。数十载静修稳境过后，长啸声穿云破雾，你已成寿逾两千载的【化神问道】大能，三千年一开的古天门正徐徐显现。';
          },
        ],
        outcomeContinueLabel: (s) => {
          const out = s.flags.deity_trib_outcome;
          if (out === 'retreated') return '带伤退关 · 返回观星台重整';
          return '踏入化神 · 启卷六《叩天门》';
        },
        bridgeNote: (s) => describeForcedRetreat(s, 'deity_transform'),
        next: (s) => {
          const out = s.flags.deity_trib_outcome;
          if (out === 'retreated') return 'act5_hub';
          return 'act6_sky_gate';
        },
      },
      {
        id: 'deity_trib3_strive',
        label: '趁星潮最盛之际再踏一步，以全副神魂叩问无瑕化神',
        subtext: (s) =>
          forecastTribulationFinale(s, 'deity_transform', 'strive', getHeartSupport(s, 'deity_transform')),
        blindSubtext: (s) => hintStriveFinale(s, 'deity_transform', getHeartSupport(s, 'deity_transform')),
        insightTags: ['争上品 · 依稳度定成败', '启卷六《叩天门》'],
        effect: (s) => resolveDeityFinale(s, 'strive', getHeartSupport(s, 'deity_transform')),
        outcome: [
          (s) => {
            const out = s.flags.deity_trib_outcome;
            if (out === 'fatal') {
              return '合道一瞬星潮倒卷，元婴未稳便被天火吞没，这一世仙途终究折戟绝巅。';
            }
            if (out === 'retreated') {
              return '你才踏出半步，神魂便被星潮扯得几乎离体。你当机立断收回元婴，跌坐在焦岩上许久起不了身。八载静养后经脉安稳，再登问道台时，你会记得这一步该落在哪里。';
            }
            if (out === 'flawless') {
              return '山河万里皆在心湖映照！元婴桎梏无声消融，神魂无瑕合道天地。星河奏响宏阔钟鸣，数十载静修稳境过后，你以寿逾两千载的【化神问道】之身，从容望向云端古天门！';
            }
            if (out === 'scarred') {
              return '这一步踏得太急，星潮余火顺着神魂烧进紫府经脉。你拭去唇边血渍，硬把合道之势稳了下来。数十载调息后踏入【化神问道】，旧伤仍在，古天门也已在云端缓缓现形。';
            }
            return '星潮在你踏出那一步时已开始回落，无瑕之境终究差了一线。神魂仍与山河星辉融为一体，数十载静修稳境过后，你已成寿逾两千载的【化神问道】大能，古天门正徐徐显现。';
          },
        ],
        outcomeContinueLabel: (s) => {
          const out = s.flags.deity_trib_outcome;
          if (out === 'fatal') return '雷劫道消 · 展卷终局';
          if (out === 'retreated') return '带伤退关 · 返回观星台重整';
          return '踏入化神 · 启卷六《叩天门》';
        },
        bridgeNote: (s) => describeForcedRetreat(s, 'deity_transform'),
        next: (s) => {
          const out = s.flags.deity_trib_outcome;
          if (out === 'fatal') return 'ending_fallen_path';
          if (out === 'retreated') return 'act5_hub';
          return 'act6_sky_gate';
        },
      },
      {
        id: 'deity_trib3_retreat',
        label: '察觉星潮威压难驯，主动敛魂带伤退关、蛰伏再备化神合道',
        subtext: '【留一线生机】耗八载疗伤并略折修为，安稳退回观星台重整筹备。',
        visible: (s) => Boolean(s.tribulation && s.tribulation.stability < 50),
        insightTags: ['带伤退关 · 留一线生机', '耗时八载疗伤', '返回观星台重整'],
        effect: {
          timeMonths: 96,
          might: -10,
          mind: 5,
          setFlags: { deity_trib_outcome: 'retreated' },
          tribulationUpdate: {
            recordGrade: { gate: 'deity_transform', grade: 'retreated' },
            clearAfterRecord: true,
          },
          logSummary: '化神末劫察觉势微，主动敛魂带伤退关，静养八载返归观星台。',
        },
        outcome: [
          '纵距化神只差半步，你仍保有一份清醒从容。逆收元婴退下问道台，八载静养平复暗伤后，对九霄罡雷的脉动反倒胸有成竹。',
        ],
        outcomeContinueLabel: '敛伤下巅 · 返回观星台重整',
        bridgeNote: '化神大劫未竟而带伤退关，八载调息后元婴渐复，待补足丹宝或心法便可再登绝巅。',
        next: 'act5_hub',
      },
    ],
  },

  // ==================== 卷六开篇：天门洞开 ====================
  act6_sky_gate: {
    id: 'act6_sky_gate',
    act: 'act6',
    title: '天门洞开',
    subtitle: '卷六 · 叩天门（长明三千年星潮）',
    location: '九霄星河之下 · 问道台',
    paragraphs: [
      '化神根基既稳，你出关不过半月，九霄云海便缓缓分开了。万里苍穹无声无息向东西退开，露出一扇白玉清金铸就的万丈古天门，静静悬于星河正中。门扉轻启一线，清亮浩瀚的星辉如银瀑垂落万里，照亮了九州沉寂三千年的山河，令万物草木同时轻颤生辉。',
      '一阵穿越域外罡风、遥远却温厚沧桑的清越回声，同时在九州化神与元婴修士识海中响起，宛如阔别三千年的故人隔海高呼：“长明三千载，下界同道可安？门外乃沧溟星海，初代与历代登门先贤皆安然立城问道于彼岸！唯惜九州灵潮久退，门扉仅余单向远航之力——今星潮回转，若下界有化神大能点亮九座归航古阵，两界星路便可复通，天门终有归人！”',
      '千里之外，几座名山古宗峰顶霞光冲霄。几位隐世百年的化神宿老听得先贤清音热泪盈眶，纷纷仰天长啸。你放开化神千里神识望进门缝深处：那里绝非什么冰冷死地，而是星辰如海、灵岛浮空、广厦仙城林立的浩瀚「沧溟星海」；一艘艘流光星槎正停泊在彼岸港湾，而那些飘落九州三千年的灰白「长生烬」，正是一封封历代前辈隔海寄来报平安的家书与星图，只因横渡域外罡风才燃作漫天余烬。',
      {
        when: (s) => Boolean(s.flags.ev_old_daoist_talisman),
        text: '耳畔忽然响起年少雨夜破庙里那名老道士的笑叹：“小子，若真走到天门前，莫忘了看清彼岸星路，再替老道看看旧友们过得好不好！”',
      },
      {
        when: (s) => Boolean(s.flags.ev_spirit_eyes),
        text: '你天生异瞳清亮如星。幼年暮色里见过无数次的那缕淡青游丝，此刻正与九州九大古脉的归航星标连成一片璀璨天网。',
      },
      {
        when: (s) => s.truthClues.includes('clue_gate_weakness'),
        text: '你的目光越过漫天星辉，牢牢锁住门框内侧那九点沉眠的暗青星标。正如群雄会上所推演，古天门本有出入双枢——只要合化神大道之力与【天门星枢残印】同时点亮九州九座接引古阵，就能在星海与九州之间架起稳固的双向归航星路。',
      },
      {
        when: (s) => getBondedCompanions(s).length > 0,
        text: (s) => {
          const bondedIds = getBondedCompanions(s);
          const physicalIds = bondedIds.filter(
            (id) => id !== 'cang_ming' || isCangMingReborn(s)
          );
          const physical = physicalIds.map(companionDisplayName);
          const hasJadeCangMing =
            bondedIds.includes('cang_ming') && !isCangMingReborn(s);
          if (physical.length === 0 && hasJadeCangMing) {
            return '袖中早已温热震颤的【焦黑断玉】借着古天门洒下的沧溟星辉自行腾空，绽出万丈青芒。苍溟三千年的古剑意化作一道璀璨星桥虚影，朗声长笑：“老朋友们，三千年没白等！小辈，随我一起点亮归航古阵！”';
          }
          const hasSwordAlly =
            physicalIds.includes('shen_qingshuang') ||
            physicalIds.includes('cang_ming');
          const soundPhrase = hasSwordAlly
            ? '清越剑吟与星阵光华'
            : physicalIds.includes('su_zhiwei')
            ? '青囊清辉与阵光轰鸣'
            : '玄铁阵火与星灯清辉';
          const spotWord = s.truthClues.includes('clue_gate_weakness')
            ? '外围归航星标'
            : '外围峰崖阵眼';
          const vowPhrase =
            s.flags.act5_final_vow === 'bonded'
              ? `果然如雪夜所誓，已抢先占住${spotWord}`
              : s.flags.act5_final_vow === 'solo'
              ? `终究不肯让你独赴罡风，已抢先占住${spotWord}`
              : `已抢先占住${spotWord}`;
          const base = `东侧绝壁传来${soundPhrase}。${titledNames(s, physicalIds)}${vowPhrase}，替你稳住了漫天域外罡风的第一重冲击，正远远朝你颔首含笑。`;
          return hasJadeCangMing
            ? `${base}你袖中温热的焦黑断玉亦嗡鸣绽放青芒，苍溟的星海剑意顺着阵光汇入你掌锋。`
            : base;
        },
      },
      {
        when: (s) => getSnowFoes(s).length > 0,
        text: (s) => {
          const foes = getSnowFoes(s);
          const parts: string[] = [];
          if (foes.includes('shen_qingshuang')) {
            parts.push(
              '北侧断崖孤松之上，沈清霜一袭寒衣凌风而立，霜剑未向你递出半寸，却反手一记清冷剑虹稳住了北麓外围摇晃的星标阵台'
            );
          }
          if (foes.includes('xie_wujiu')) {
            parts.push(
              '西麓乱石阵间，谢无咎执扇冷面催动九口玄铁灵炮，轰散扑落山腰的一阵狂暴域外罡风'
            );
          }
          if (foes.includes('cang_ming')) {
            parts.push(
              '西北孤峰巅头，重塑真身的苍溟嗤笑一声，太古剑气横扫山壑，替整座九州挡下了斜刺而来的星尘乱流'
            );
          }
          return `远处群峰忽起冷厉锋芒。${parts.join('；')}。昔日分道扬镳的故敌终究不肯与你并肩，却在星门重开之际兑现了雪夜之言——先顾九州大局，再论私怨。`;
        },
      },
      {
        when: (s) => Boolean(s.flags.deity_pure_injured),
        text: '硬扛化神紫雷留下的经脉旧伤仍在隐隐作痛，迎着高空域外罡风如履刀锋，可你按在剑柄上的手背却稳得未颤半分。',
      },
      {
        when: (s) =>
          s.relics.includes('mortal_hearth_talisman') || s.tags.includes('mortal_keeper'),
        text: (s) => {
          const suMet = s.companions.su_zhiwei.met;
          const sawStele = Boolean(s.flags.act4_mortal_truth_found);
          if (s.relics.includes('mortal_hearth_talisman')) {
            return suMet
              ? '贴身收藏的【藏息古印】在漫天星辉里温润微亮，隐隐与九州大地深处沉睡的灵潮共鸣。苏知微穷尽心血写就的《青囊医典》与温脉古理，此刻正稳稳压在你掌心。'
              : '贴身收藏的【藏息古印】在漫天星辉里温润微亮，隐隐与九州大地深处沉睡的灵潮共鸣。槐阴青州古碑留下的生息古理，此刻正稳稳压在你掌心。';
          }
          if (sawStele) {
            return suMet
              ? '青州古碑上的太古石篆与青州杏林的旧愿在心湖静静亮起，在这漫天星辉之下，替你牵起了九霄星海与人间烟火之间的桥梁。'
              : '槐阴青州古碑上的太古石篆在心湖静静亮起，在这漫天星辉之下，替你牵起了九霄星海与人间沃土之间的桥梁。';
          }
          return suMet
            ? '青州杏林的旧愿与《青囊医典》养脉之理在心湖静静亮起，在这漫天星辉之下格外温润清明。'
            : '南岭深谷所悟的草木沃土生息之理在心湖静静亮起，在这漫天星辉之下格外温润清明。';
        },
      },
    ],
    choices: [
      {
        id: 'act6_step_to_climax',
        label: '迎着漫天沧溟星辉踏上孤峰绝顶，替这三千年给出你的回答',
        insightTags: ['步入最终抉择', '收束全篇命盘'],
        effect: (s) => {
          const bonded = getBondedCompanions(s);
          const hasPhysicalBonded = bonded.some(
            (id) => id !== 'cang_ming' || isCangMingReborn(s)
          );
          const hasJadeBonded = bonded.includes('cang_ming') && !isCangMingReborn(s);
          const partner = getPhysicalPartner(s);
          return {
            mind: 6,
            logSummary: hasPhysicalBonded
              ? `古天门洞开、星辉倾泻之际，与${
                  partner ? `道侣${companionDisplayName(partner)}` : '挚友'
                }并肩登临问道绝顶直面沧溟星海。`
              : hasJadeBonded
              ? '古天门洞开、星辉倾泻之际，携断玉剑意登临问道绝顶直面沧溟星海。'
              : '古天门洞开、星辉倾泻之际，孤身登临问道绝顶直面沧溟星海。',
          };
        },
        outcome: [
          (s) => {
            const originAnchor = s.tags.includes('origin_orphan')
              ? '十六岁那年青岚南市檐下的旧雨'
              : s.tags.includes('origin_scout')
              ? '十六岁那年北境界碑下的风沙与铁牌'
              : s.tags.includes('origin_fallen_clan')
              ? '十六岁那年破败旧祠里的春雨与家印'
              : '十六岁那年翠微崖上的湿冷松雾';
            const memories: string[] = [originAnchor];
            if (s.companions.su_zhiwei.met && !isHostileCompanion(s, 'su_zhiwei')) {
              memories.push('青州杏林的桂花药香');
            }
            if (
              s.companions.cang_ming.met &&
              !isCangMingSealed(s) &&
              !isHostileCompanion(s, 'cang_ming')
            ) {
              memories.push('断玉里三千年前的剑鸣');
            }
            if (s.companions.xie_wujiu.met && !isHostileCompanion(s, 'xie_wujiu')) {
              memories.push('百宝斋翻飞的算珠');
            }
            if (s.truthClues.includes('clue_stele_gap')) {
              memories.push('飞升碑背面那行三千年无归的苍劲细字');
            } else if (
              s.companions.shen_qingshuang.met &&
              !isHostileCompanion(s, 'shen_qingshuang')
            ) {
              memories.push('那抹清冷如雪的霜剑寒光');
            }
            const spanZai = journeySpanZai(s);
            if (memories.length === 1) {
              memories.push(`${spanZai}问道间踏过的青山古脉与孤灯长夜`);
            }
            const dh = s.flags.dao_heart;
            const heartEcho =
              dh === 'seek_longevity'
                ? '初入仙途时立下“唯我身久存”的那份初心，此刻已被岁月淬炼得透彻从容。'
                : dh === 'seek_truth'
                ? '当年那句“三千年天门无归音，我偏要看个明白”，终于走到了揭晓答案的这一刻。'
                : dh === 'seek_fortune'
                ? `昔年想掌财结缘、快意人间的心气，兜转${spanZai}竟已望见连通两界星海的万世商港。`
                : dh === 'protect_one'
                ? `当年立誓“人间总该留一盏灯”的微末初愿，${spanZai}风霜过后仍在胸口暖暖亮着。`
                : '';
            return `你一步步踏着漫天星辉走上问道台最高处。风把衣袍吹得笔直，${spanZai}修仙记忆在识海里一闪而过：${memories.join('，')}。${heartEcho}`;
          },
          (s) =>
            s.truthClues.includes('clue_gate_weakness')
              ? '一道浩瀚澄明的星海光柱缓缓罩落问道台。九霄之上，古天门归航古阵的九座星标正静待你一指点亮。'
              : '一道浩瀚澄明的星海光柱缓缓罩落问道台。九霄之上，白玉古天门后无垠的沧溟星海正静静铺展在你眼前。',
        ],
        outcomeContinueLabel: '直面天门 · 落子终局',
        next: 'act6_final_choice',
      },
    ],
  },

  // ==================== 卷六最终抉择（七大终局总汇） ====================
  act6_final_choice: {
    id: 'act6_final_choice',
    act: 'act6',
    title: '叩问天门',
    subtitle: '卷六终章 · 终极抉择',
    location: '九霄古天门正下 · 星辉之中',
    checkpoint: true,
    checkpointLabel: '卷六终局 · 叩天门最终抉择',
    paragraphs: [
      (s) =>
        s.truthClues.includes('clue_gate_weakness')
          ? '星辉如瀑。域外沧溟星海的浩瀚清气顺着门扉扑面而来，脚下九州九大古脉齐鸣呼应，头顶九道归航星标明灭待燃。天地澄明。只剩你的呼吸。'
          : '星辉如瀑。域外沧溟星海的浩瀚清气顺着门扉扑面而来，脚下山河轻鸣呼应，头顶白玉古天门星光流转如海。天地澄明。只剩你的呼吸。',
      '这一步迈向何方，便决定了九州往后三千年的气象，也决定了{{name}}此生究为开路先驱、人间护脉之人，还是独游星海的远行客。',
    ],
    choices: [
      {
        id: 'final_sever_sky_bonded',
        label: (s) =>
          `【双星通长明】与${titledNames(s, getBondedCompanions(s))}并肩点亮九座归航古阵，重开两界星路`,
        subtext: '唯查明六卷以上秘闻且探得【天门归航古阵】、立下同行道誓并有道侣或生死挚交同行者可启此途。',
        visible: (s) =>
          s.truthClues.length >= 6 &&
          s.truthClues.includes('clue_gate_weakness') &&
          getBondedCompanions(s).length > 0 &&
          (s.flags.act5_final_vow === 'bonded' ||
            !s.flags.act5_final_vow ||
            Boolean(s.daoPartnerId && getBondedCompanions(s).includes(s.daoPartnerId))),
        insightTags: ['双星通长明', '道侣挚交共启归航星路'],
        effect: {
          logSummary: '携道侣挚交齐燃九州九座归航古阵，重通两界星路，迎长明三千年远行先贤归家。',
        },
        outcome: [
          (s) => {
            const physical = getBondedCompanions(s)
              .filter((id) => id !== 'cang_ming' || isCangMingReborn(s))
              .map(companionDisplayName);
            const hasJadeCangMing =
              getBondedCompanions(s).includes('cang_ming') && !isCangMingReborn(s);
            if (physical.length === 0 && hasJadeCangMing) {
              return '你反手抽出长剑，将袖中温热震颤的【焦黑断玉】托向九霄！断玉绽放出三千年积蓄的浩瀚青芒，苍溟的古剑意与你的化神星光在半空交汇成一道贯通天地的璀璨星虹，径直点向门框九座星标！';
            }
            const base = `你反手抽出长剑，冲着东麓放声长啸！下一瞬，${formatNameList(physical)}化作清亮长虹迎风跃起，与你的化神灵光在半空交汇成一道横贯千里的璀璨星虹。`;
            return hasJadeCangMing
              ? `${base}袖中焦黑断玉亦应声腾空，苍溟三千年的星阵剑意随之融入这记惊世星光。`
              : base;
          },
          (s) => {
            const multi = getBondedCompanions(s).length >= 2;
            const helpPhrase = multi
              ? '数道熟悉的灵光与阵韵自左右合流托住你的神识'
              : '那股熟悉而温热的力量稳稳托住你的腕骨';
            return s.relics.includes('broken_sky_seal')
              ? `你们并肩迎着浩瀚域外罡风御虹直上。九州大地之上，九座沉睡三千年的接引古阵接连冲起青金光柱；千钧一发之际，你高举【天门星枢残印】嵌入门框主枢，${helpPhrase}，合力点亮第九座归航星标！`
              : `你们并肩迎着浩瀚域外罡风御虹直上。九州大地之上，九座沉睡三千年的接引古阵接连冲起青金光柱；千钧一发之际，你以化神道果强引星流贯通门框主枢，${helpPhrase}，合力点亮第九座归航星标！`;
          },
          (s) => {
            const physical = getBondedCompanions(s).filter(
              (id) => id !== 'cang_ming' || isCangMingReborn(s)
            );
            const hasJadeCangMing =
              getBondedCompanions(s).includes('cang_ming') && !isCangMingReborn(s);
            const partner = physical.find((id) => isActiveDaoPartner(s, id));
            return physical.length === 0 && hasJadeCangMing
              ? '万丈白玉古天门骤然绽放出比朝阳更温柔的清辉！域外罡风退散，一条稳固宽阔的双向星海航道自九霄垂落九州大地。彼岸港湾仙乐齐鸣，三艘悬着长明旧旗的星槎徐徐驶出天门——长明三千年，天门终有归人！苍溟在断玉青辉中大笑着与故友遥遥相迎，你独立星桥之畔，衣袂飞扬。'
              : `万丈白玉古天门骤然绽放出比朝阳更温柔的清辉！域外罡风退散，一条稳固宽阔的双向星海航道自九霄垂落九州大地。彼岸港湾仙乐齐鸣，三艘悬着长明旧旗的星槎徐徐驶出天门——长明三千年，天门终有归人！你与${
                  !partner
                    ? '身侧知己'
                    : physical.length > 1
                    ? `身侧知己、道侣${companionDisplayName(partner)}`
                    : `道侣${companionDisplayName(partner)}`
                }相视而笑，人间与星海，自此皆可并肩同游。`;
          },
        ],
        outcomeContinueLabel: '展卷终局 · 双星通长明',
        next: 'ending_sever_sky_bonded',
      },
      {
        id: 'final_sever_sky_solo',
        label: '【孤舟渡沧溟】独身御剑直入域外罡风，以一己之力重铸归航古阵并孤舟远航',
        subtext:
          '孤锋问道：须查明 ≥ 6 卷秘闻且探得【天门归航古阵】、立孤舟道誓（或身无结契同行者），凭古剑胚/星枢残印或绝世修为独开星路。',
        blindSubtext:
          '孤锋问道：须查明至少六卷秘闻且探得【天门归航古阵】、立孤舟道誓（或身无结契同行者），凭古剑胚/星枢残印或绝世修为独开星路。',
        visible: (s) =>
          s.truthClues.length >= 6 &&
          s.truthClues.includes('clue_gate_weakness') &&
          (s.flags.act5_final_vow === 'solo' ||
            s.flags.act5_final_vow === 'severed' ||
            getBondedCompanions(s).length === 0) &&
          (s.relics.includes('severing_sword_embryo') ||
            s.relics.includes('broken_sky_seal') ||
            s.might >= 220),
        insightTags: ['孤舟渡沧溟', '独开星路 · 剑指星海'],
        effect: {
          logSummary: '孤身御剑迎击域外罡风，独力点亮天门归航古阵后一舟远渡沧溟星海。',
        },
        outcome: [
          (s) => {
            const hasPhysicalBonded = getBondedCompanions(s).some(
              (id) => id !== 'cang_ming' || isCangMingReborn(s)
            );
            const partner = getPhysicalPartner(s);
            const lead = partner
              ? `你回首望向东麓，道侣${companionDisplayName(partner)}正立在风里望着你，两人谁也没有开口。你反手挥出一道温和剑障护住东麓众人免受罡风波及，旋即收拢一身化神修为，化作孤绝长虹直上九霄。`
              : hasPhysicalBonded
              ? '你回首朝东麓故人遥遥一揖，反手挥出一道温和剑障护住他们免受罡风波及，旋即收拢一身化神修为，化作孤绝长虹直上九霄。'
              : '你不退反进，收拢一身化神修为，化作一道孤绝清冽的长虹直上九霄。';
            return `${lead}狂暴的域外罡风刮碎了护体灵甲，你却越战越清朗，将${journeySpanZai(s)}修出的全部剑意与星图一并灌注九座归航星标。`;
          },
          '清越钟鸣震彻九州万里。剑锋准确落入第九座归航星标，沉寂三千年的古阵应声大亮！宽阔平静的双向星路在罡风中稳稳成型，彼岸沧溟星海的璀璨星槎已遥遥启航归乡。',
          '你立在星路尽头回望了一眼灯火渐亮的九州山河，唇角微扬，收剑步入无垠星海深处。九州留名，沧溟问剑，这一叶孤舟终将驶向比古天门更远的星辰。',
        ],
        outcomeContinueLabel: '展卷终局 · 孤舟渡沧溟',
        next: 'ending_sever_sky_solo',
      },
      {
        id: 'final_mortal_new_era',
        label: (s) =>
          s.relics.includes('mortal_hearth_talisman')
            ? '【灵潮归人间】借【藏息古印】引星潮反哺九州大地，提前唤醒丰沛新灵潮'
            : s.flags.act4_mortal_truth_found
            ? '【灵潮归人间】借青州古碑生息玄理引星潮反哺九州，提前唤醒丰沛新灵潮'
            : '【灵潮归人间】借草木沃土生息玄理引星潮反哺九州，提前唤醒丰沛新灵潮',
        subtext: '人间守灯之道：须心存仁念、承继红尘守灯之志并立守灯道誓（或持藏息古印且未立他途死誓）。',
        visible: (s) =>
          s.alignment.righteous >= 0 &&
          (s.flags.act5_final_vow === 'mortal' ||
            (!s.flags.act5_final_vow && s.relics.includes('mortal_hearth_talisman'))) &&
          (s.relics.includes('mortal_hearth_talisman') ||
            s.tags.includes('mortal_keeper') ||
            s.truthClues.includes('clue_mortal_bloodline')),
        insightTags: ['灵潮归人间', '引星潮反哺九州春和'],
        effect: {
          logSummary: '以化神道果合藏息古印引九霄星潮反哺九州地脉，提前唤醒丰沛灵潮，仙凡同享春和。',
        },
        outcome: [
          (s) => {
            const baseCast = s.relics.includes('mortal_hearth_talisman')
              ? '你收剑入鞘，将【藏息古印】温润按向脚下大地，把一身化神道果化作清渠，将古天门垂落的浩瀚星海灵潮稳稳引入沉睡的九州地脉。'
              : s.flags.act4_mortal_truth_found
              ? '你收剑入鞘，依着青州古碑的太古生息古法将双掌按向大地，把一身化神道果化作清渠，将天门垂落的星海灵潮稳稳引入沉睡的九州地脉。'
              : '你收剑入鞘，依着所悟草木生息玄理将双掌按向大地，把一身化神道果化作清渠，将天门垂落的星海灵潮稳稳引入沉睡的九州地脉。';
            const medicalNote = hasSuMedicalCodex(s)
              ? '幸得苏知微所著《青囊医典》养脉古方为底，狂涌而下的星海灵气被草木调息之理化作绵绵春雨，丝毫不伤凡人经脉，反教百病消弭、山川焕春。'
              : '你竭尽化神心神梳理奔涌星流，将九霄清气化作绵绵灵雨遍洒九州，温柔滋养山河草木与凡俗百业。';
            return `${baseCast}${medicalNote}`;
          },
          '一道温润清光掠过九州千里山川。干涸百年的浅脉相继涌出甘泉灵气，枯木抽芽，药田回春；更奇妙的是，连天生没有灵根的普通凡人吸进这缕清和灵露后，亦觉筋骨康健、百岁安康。古天门在温和星潮中徐徐稳固，三千年低谷提前告终！',
          '倾注了大半化神元气的你发丝微染一缕霜白，却仍保有一身清润道基与数百载安然寿元。你立在青州山巅俯瞰山下早市炊烟与学堂书声，此后千秋万代，九州风调雨顺、仙凡相安，人间灯火长明不熄。',
        ],
        outcomeContinueLabel: '展卷终局 · 灵潮归人间',
        next: 'ending_mortal_new_era',
      },
      {
        id: 'final_gilded_realm',
        label: (s) => {
          const useBaibaoNet =
            s.companions.xie_wujiu.met &&
            !isHostileCompanion(s, 'xie_wujiu') &&
            s.companions.xie_wujiu.affection >= 30;
          return s.relics.includes('spirit_vein_deed')
            ? '【万金通万界】以【九州灵脉契】合商盟公仓筹建两界星港，开启九州沧溟大商路'
            : useBaibaoNet
            ? '【万金通万界】调动百宝商盟公仓与千二灵石筹建两界星港，开启九州沧溟大商路'
            : '【万金通万界】调动七十二城商网与千二灵石筹建两界星港，开启九州沧溟大商路';
        },
        subtext:
          '商道终局：须深耕商脉且未入玄渊霸道或人间守灯之道；持【九州灵脉契】须留至少 100 灵石作自身启动底仓（至多投入 500 灵石合商盟公仓建港），无契则须投入 1200 灵石。',
        visible: (s) =>
          s.flags.act5_final_vow !== 'mortal' &&
          !s.tags.includes('demonic_sovereign') &&
          ((s.relics.includes('spirit_vein_deed') &&
            (s.tags.includes('merchant_fame') ||
              s.spiritStones >= 500 ||
              Number(s.flags.total_trade_profit ?? 0) >= 260)) ||
            (s.spiritStones >= 1200 && s.tags.includes('merchant_fame'))),
        requirement: {
          custom: (s) => {
            const minNeed = s.relics.includes('spirit_vein_deed') ? 100 : 1200;
            return s.spiritStones >= minNeed
              ? { ok: true }
              : {
                  ok: false,
                  reason: s.relics.includes('spirit_vein_deed')
                    ? '筹建两界星港须自身备足至少 100 灵石底仓，方能联动商盟公仓启动'
                    : '未持九州灵脉契坐镇，独力启建两界星港须备足 1200 灵石',
                };
          },
        },
        insightTags: (s) => [
          '万金通万界',
          s.relics.includes('spirit_vein_deed') ? '投自身库存合商盟公仓' : '耗灵石 1200',
          '两界星港通商',
        ],
        effect: (s) => {
          const cost = s.relics.includes('spirit_vein_deed')
            ? Math.min(s.spiritStones, 500)
            : Math.min(s.spiritStones, 1200);
          return {
            spiritStones: -cost,
            setFlags: { gilded_stones_burned: cost },
            logSummary: '投入灵石底仓并调动九州商盟公仓筹建两界星港，缔结九州与沧溟星海的首份万界通商公契。',
          };
        },
        outcome: [
          (s) => {
            const useBaibaoNet =
              s.companions.xie_wujiu.met &&
              !isHostileCompanion(s, 'xie_wujiu') &&
              s.companions.xie_wujiu.affection >= 30;
            return s.relics.includes('spirit_vein_deed')
              ? useBaibaoNet
                ? '你从袖中抽出【九州灵脉契】高举过顶，同时倾尽随身灵石底仓、捏碎百宝商盟九枚赤金传令符！三十六座大城公仓同时启阵供灵，九道炽盛灵柱冲霄而起，在古天门下铸成一座恢宏的白玉星港。'
                : '你从袖中抽出【九州灵脉契】高举过顶，同时倾尽随身灵石底仓、捏碎九枚自铸的赤金传令符！三十六座大城公仓同时启阵供灵，九道炽盛灵柱冲霄而起，在古天门下铸成一座恢宏的白玉星港。'
              : useBaibaoNet
              ? '袖中令符与千二灵石尽出！你甩出百宝商盟总帖与九枚千金公契，撬动三十六城商库灵石同时供能，在古天门正下铸成一座恢宏的白玉星港。'
              : '袖中令符与千二灵石尽出！你甩出七十二城商网总帖与九枚千金公契，撬动三十六城商库灵石同时供能，在古天门正下铸成一座恢宏的白玉星港。';
          },
          '你将一卷盖满九州三十六大城公印的《九州沧溟通商公契》随星光送入门扉，朗声笑道：“三千年单程苦旅费时费力，不如立港设驿、互通有无！九州灵草古玉换沧溟星海奇珍，往后仙槎往来，公契为凭，互利长久！”门后沧溟星海的诸位先贤先是一怔，旋即爆发出一阵痛快爽朗的大笑！',
          '星港灯火彻夜长明，第一艘满载沧溟星晶与家书的商槎稳稳停靠在天柱峰云台之上。你拂袖遥望山下熙攘灯火轻笑出声：修仙问道固然求长生，可把两界烟火做成万古第一大买卖，同样风流绝代。',
        ],
        outcomeContinueLabel: '展卷终局 · 万金通万界',
        next: 'ending_gilded_realm',
      },
      {
        id: 'final_demonic_devour',
        label: '【玄渊独尊】以铁腕霸道强聚九霄星潮与九州九脉权柄，号令山河独尊天下',
        subtext:
          '玄渊霸道专属终局：须负【玄渊霸主】之名、正气 ≤ -20，且修为 ≥ 220、心境 ≥ 190（持【天门星枢残印】心境门槛可降至 150），方能镇住狂暴星潮。',
        blindSubtext:
          '玄渊霸道专属终局：须负【玄渊霸主】之名、行事孤峭，且修为心境俱臻极深之境（持【天门星枢残印】可稍宽心境之限），方能镇住狂暴星潮。',
        visible: (s) =>
          s.tags.includes('demonic_sovereign') && s.alignment.righteous <= -20,
        requirement: {
          custom: (s) => {
            const mindOk =
              s.mind >= 190 ||
              (s.relics.includes('broken_sky_seal') && s.mind >= 150);
            const mightOk = s.might >= 220;
            if (mindOk && mightOk) return { ok: true };
            const missing: string[] = [];
            if (!mightOk) missing.push('修为须达 220');
            if (!mindOk) {
              missing.push('心境须达 190（或持【天门星枢残印】且心境 ≥ 150）');
            }
            return {
              ok: false,
              reason: `以霸道强御九霄星潮极易遭星力反噬，${missing.join('，')}`,
            };
          },
        },
        insightTags: ['玄渊独尊', '强御星潮 · 独断九州', '需修为≥220且高心境'],
        effect: {
          logSummary: '于古天门下以无上霸威独掌九座星阵与九州灵脉权柄，自定星门出入法度，号令天下。',
        },
        outcome: [
          (s) => {
            const sealPart = s.relics.includes('broken_sky_seal')
              ? '你反手以【天门星枢残印】强镇天门主枢，'
              : '你张开双臂迎向浩瀚星瀑，';
            return `旁人盼着彼岸垂怜或商盟分润，你却只信掌中绝对的权柄！${sealPart}以玄渊霸气强行收束古天门倾泻而下的磅礴星潮，反手炼化入九州九大灵脉，铸就属于你一人的无上神座！`;
          },
          '滚滚紫黑星威直冲云霄，连彼岸星海的先贤投影见了这股铁血霸气也不得不肃然止步。你长笑一声，立下铁律：古天门往后出入与星海往来，尽归玄渊一脉节制，凡踏足九州者皆须守你所定新序！',
          '星门清辉之下，唯有你玄袍猎猎的法相横绝天地。从这一日起，旧盟退场，九州山河换了唯一的主宰。',
        ],
        outcomeContinueLabel: '展卷终局 · 玄渊独尊',
        next: 'ending_demonic_devour',
      },
      {
        id: 'final_earth_immortal',
        label: '【红尘逍遥仙】于星门洞开之际淡然收剑，携两千载清静寿元隐入九州青山',
        subtext:
          '逍遥隐世之道：须持【藏息古印】或查明【太古灵潮盛衰碑】，心境超然且未立并肩死约；留名星海不如自在人间。',
        visible: (s) =>
          s.alignment.righteous >= -15 &&
          s.flags.act5_final_vow !== 'bonded' &&
          (s.relics.includes('mortal_hearth_talisman') ||
            s.truthClues.includes('clue_mortal_bloodline')) &&
          (s.mind >= 300 ||
            (s.relics.includes('mortal_hearth_talisman') && s.mind >= 220)),
        insightTags: ['红尘逍遥仙', '两千载青山自在'],
        effect: () => ({
          logSummary: '于古天门洞开之际淡然收剑退隐，不恋星海功名，携化神逍遥寿元漫游九州青山酒肆。',
        }),
        outcome: [
          (s) =>
            s.relics.includes('mortal_hearth_talisman')
              ? '古天门星辉洒满问道台的刹那，你却含笑收剑，轻按腰间【藏息古印】将漫天化神威压温润敛尽。星海再辽阔，哪及得上青州春雨与山脚下一盏新茶？'
              : '古天门星辉洒满问道台的刹那，你却含笑收剑，循着太古生息古法将漫天化神威压温润敛尽。星海再辽阔，哪及得上青州春雨与山脚下一盏新茶？',
          (s) =>
            `你朝门后沧溟星海的诸位先贤遥遥拱手致意，旋即转身踏入松林云雾。九州史册多了一段化神高人见门不入的奇谈，却没人留意十里外山道上，一名身背竹笠的{{robe}}旅人正踩着${
              s.seasonIndex === 3 ? '残雪' : '松针薄雾'
            }缓步南行。`,
          '两千载化神寿元从容在握，天门星海自有后辈乘风去闯。往后岁月，你只做人间最自在的红尘逍遥仙，把每一季花开花落都过成自己的好日子。',
        ],
        outcomeContinueLabel: '展卷终局 · 红尘逍遥仙',
        next: 'ending_earth_immortal',
      },
      {
        id: 'final_false_ascension',
        label: '【云海远行客】收剑拱手告别九州山河，循历代先辈旧路孤身踏入古天门远赴星海',
        subtext: '踏上历代飞升先贤走过的星海单程路，去门外沧溟星海开启全新修行篇章。',
        insightTags: ['云海远行客', '踏入古天门 · 远赴沧溟'],
        effect: {
          logSummary: '于古天门洞开之日告别九州山河，循历代先贤旧路独身飞升，远赴沧溟星海问道。',
        },
        outcome: [
          (s) =>
            `你收剑入鞘，呼出一口沉淀${journeySpanZai(s)}的清气。望着门后那片繁星如海、未知而壮阔的沧溟星海，你朝脚下九州山河深深一揖，像历代化神先辈一样，迈步踏进了温润璀璨的星辉光柱。`,
          '罡风拂过衣袂，门外浩瀚灵气如江海般扑面而来。穿过最后一层云雾，一座悬于星河之间的白玉仙城赫然映入眼帘，数位白发含笑的飞升前辈正立在港台拱手相迎：“又一位来自九州的后来人！一路辛苦了！”你回首望去，故土已化作漫天星辰间一颗微弱温亮的青点。',
          '山下九州史官提笔蘸墨，在长明仙纪里添上一行璀璨飞升佳话。而你在沧溟星海的漫漫新途，才刚刚落笔第一页——某夜临风，你亦提笔写下一封报平安的家书，托星风寄向故土。',
        ],
        outcomeContinueLabel: '展卷终局 · 云海远行客',
        next: 'ending_false_ascension',
      },
    ],
  },
};

export const ACT5_RANDOM_EVENTS: RandomEventDefinition[] = [
  {
    sceneId: 'rand_act5_dying_sect',
    act: 'act5',
    weight: 10,
    once: true,
  },
  {
    sceneId: 'rand_act5_false_prophet',
    act: 'act5',
    weight: 10,
    once: true,
  },
  {
    sceneId: 'rand_act5_mortal_harvest',
    act: 'act5',
    weight: 10,
    once: true,
  },
];
