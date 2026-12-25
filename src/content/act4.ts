import {
  ChoiceEffect,
  GameState,
  MarketSceneConfig,
  RandomEventDefinition,
  RealmId,
  SceneDefinition,
} from '../engine/types';
import { getAgeYears, toChineseYearNumber } from '../engine/time';
import { RELICS } from './world';
import {
  canCommitMajorArc,
  getRemainingMajorArcSlots,
  hasDeepBond,
  isActiveDaoPartner,
  isGoldenCoreRealm,
  isMajorArcMissed,
  isSuZhiweiDeceased,
} from '../engine/systems';
import {
  getCultivationMethodDef,
  getMaxNurturedRelicLevel,
  getMethodTribulationBonus,
  hasCultivationMethod,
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

/** 黑市秘宝：集市货架与枢纽小注共用一份，避免小注写着已买过或买不到的东西 */
const ACT4_MARKET_RELICS: MarketSceneConfig['relicOffers'] = [
  {
    relicId: 'nascent_lotus',
    basePrice: 600,
    category: 'elixir',
    when: (s) => !s.relics.includes('nascent_lotus'),
  },
  {
    relicId: 'broken_sky_seal',
    basePrice: 660,
    category: 'curio',
    when: (s) => !s.relics.includes('broken_sky_seal'),
  },
  {
    relicId: 'soul_nourishing_wood',
    basePrice: 540,
    category: 'curio',
    when: (s) =>
      !s.relics.includes('soul_nourishing_wood') && !s.flags.act4_cangming_reborn,
  },
  {
    relicId: 'longevity_dew',
    basePrice: 340,
    category: 'elixir',
    when: (s) =>
      !s.relics.includes('longevity_dew') &&
      !s.flags.su_zhiwei_saved_longlife &&
      !s.flags.longevity_dew_self_used,
  },
];

type NascentGuardianId = 'cang_ming' | 'shen_qingshuang' | 'xie_wujiu' | 'su_zhiwei';

function goldenCoreRealmLabel(realm: RealmId): string {
  if (realm === 'golden_core_peak') return '金丹圆满';
  if (realm === 'golden_core_late') return '金丹后期';
  if (realm === 'golden_core_mid') return '金丹中期';
  return '金丹初期';
}

function nextGoldenCoreRealm(state: GameState): RealmId {
  if (state.realm === 'golden_core_early') return 'golden_core_mid';
  if (state.realm === 'golden_core_mid') return 'golden_core_late';
  return 'golden_core_peak';
}

function getAct4CompletedThreadCount(state: GameState): number {
  return state.completedThreads.filter((id) => id.startsWith('thread_act4_')).length;
}

function isCangMingBlocked(state: GameState): boolean {
  return Boolean(
    state.flags.cangming_sealed ||
      state.flags.act4_cangming_sealed ||
      state.companions.cang_ming.stance === 'estranged' ||
      state.companions.cang_ming.stance === 'rival'
  );
}

function isShenHostile(state: GameState): boolean {
  const st = state.companions.shen_qingshuang.stance;
  return st === 'estranged' || st === 'rival';
}

function hasShenLeftSect(state: GameState): boolean {
  return Boolean(
    state.flags.shen_left_sect ||
      state.flags.shen_freed_from_sect ||
      state.flags.shen_saved_from_sect
  );
}

function isShenBetrayedPrisonBreak(state: GameState): boolean {
  return Boolean(
    state.flags.betrayed_shen_at_stele &&
      (isMajorArcMissed(state, 'act3', 'thread_act3_sect') ||
        !state.completedThreads.includes('thread_act3_sect'))
  );
}

function isXieHostile(state: GameState): boolean {
  const st = state.companions.xie_wujiu.stance;
  return st === 'estranged' || st === 'rival';
}

function isSuHostileOrCold(state: GameState): boolean {
  const st = state.companions.su_zhiwei.stance;
  return (
    st === 'estranged' ||
    st === 'rival' ||
    Boolean(state.flags.left_qingzhou_coldly && state.companions.su_zhiwei.affection < 10)
  );
}

function isSuImmortalInAct4(state: GameState): boolean {
  return Boolean(
    state.companions.su_zhiwei.met &&
      Boolean(state.flags.su_zhiwei_immortal_dao) &&
      !isSuHostileOrCold(state) &&
      !isSuZhiweiDeceased(state) &&
      !state.flags.su_zhiwei_passed &&
      !state.companions.su_zhiwei.deceased
  );
}

function isSuAliveAndHealthyInAct4(state: GameState): boolean {
  if (isSuImmortalInAct4(state)) return true;
  const age = getAgeYears(state.ageMonths);
  return Boolean(
    state.companions.su_zhiwei.met &&
      !isSuHostileOrCold(state) &&
      !isSuZhiweiDeceased(state) &&
      !state.flags.su_zhiwei_passed &&
      !state.companions.su_zhiwei.deceased &&
      (state.flags.su_zhiwei_saved_longlife ? age < 95 : age <= 78)
  );
}

function isSuFarewellInAct4(state: GameState): boolean {
  if (isSuImmortalInAct4(state)) return false;
  const age = getAgeYears(state.ageMonths);
  return Boolean(
    state.companions.su_zhiwei.met &&
      !isSuHostileOrCold(state) &&
      !isSuZhiweiDeceased(state) &&
      Boolean(state.flags.su_zhiwei_saved_longlife) &&
      !state.flags.su_zhiwei_passed &&
      !state.companions.su_zhiwei.deceased &&
      age >= 95 &&
      age <= 135
  );
}

function nascentRetreatMonths(minMonths: number): number {
  return minMonths;
}

function formatNascentSpan(state: GameState): string {
  const months = Number(state.flags.nascent_retreat_months ?? 300);
  if (months >= 360) return '三十载';
  if (months >= 240) return '二十余载';
  if (months >= 120) return '十余载';
  return '数载';
}

function getNascentGuardians(state: GameState): NascentGuardianId[] {
  const candidates: Array<{ id: NascentGuardianId; affection: number }> = [];

  if (
    state.tags.includes('cangming_reborn') &&
    !isCangMingBlocked(state) &&
    (hasDeepBond(state, 'cang_ming') || state.companions.cang_ming.affection >= 70)
  ) {
    candidates.push({
      id: 'cang_ming',
      affection: state.companions.cang_ming.affection,
    });
  }

  if (
    state.companions.shen_qingshuang.met &&
    !isShenHostile(state) &&
    (hasDeepBond(state, 'shen_qingshuang') ||
      state.companions.shen_qingshuang.affection >= 70)
  ) {
    candidates.push({
      id: 'shen_qingshuang',
      affection: state.companions.shen_qingshuang.affection,
    });
  }

  if (
    state.companions.xie_wujiu.met &&
    !isXieHostile(state) &&
    (hasDeepBond(state, 'xie_wujiu') || state.companions.xie_wujiu.affection >= 70)
  ) {
    candidates.push({
      id: 'xie_wujiu',
      affection: state.companions.xie_wujiu.affection,
    });
  }

  if (
    isSuImmortalInAct4(state) &&
    (hasDeepBond(state, 'su_zhiwei') || state.companions.su_zhiwei.affection >= 70)
  ) {
    candidates.push({
      id: 'su_zhiwei',
      affection: state.companions.su_zhiwei.affection,
    });
  }

  candidates.sort((a, b) => b.affection - a.affection);
  return candidates.map((c) => c.id);
}

function getGuardianDisplayName(id: NascentGuardianId): string {
  if (id === 'cang_ming') return '重塑真身的苍溟';
  if (id === 'shen_qingshuang') return '沈清霜';
  if (id === 'su_zhiwei') return '青囊证道的苏知微';
  return '谢无咎';
}

/** 无宝硬扛天雷的起手稳度：选项提示与实际结算共用一处 */
function getNascentBareStart(s: GameState, strong: boolean): number {
  return (strong ? 50 : 34) + (s.flags.read_thunder_notes ? 6 : 0);
}

/** 元婴末劫结算：品阶由末劫取舍与稳度而定 */
function resolveNascentFinale(s: GameState, stance: FinaleStance, support = 0): ChoiceEffect {
  const res = resolveTribulationFinale(s, 'nascent_soul', stance, support);
  if (res === 'fatal') {
    return {
      timeMonths: 24,
      setFlags: { nascent_trib_outcome: 'fatal' },
      tribulationUpdate: null,
      logSummary: '凝婴末关气海将溃仍强争上品，神魂溃散于绝巅雷火。',
    };
  }
  if (res === 'retreated') {
    return {
      timeMonths: 72,
      might: -8,
      mind: 4,
      setFlags: { nascent_trib_outcome: 'retreated' },
      tribulationUpdate: {
        recordGrade: { gate: 'nascent_soul', grade: 'retreated' },
        clearAfterRecord: true,
      },
      logSummary: '凝婴末关雷势难驯，果断散势带伤退关，静养六载返归别院。',
    };
  }
  return {
    timeMonths: Number(s.flags.nascent_retreat_months ?? 300),
    might: res === 'flawless' ? 18 : res === 'steady' ? 12 : -2,
    mind: res === 'flawless' ? 16 : res === 'steady' ? 10 : 4,
    renown: res === 'flawless' ? 22 : res === 'steady' ? 18 : 16,
    setRealm: 'nascent_soul_early',
    setAct: 'act5',
    addTags:
      s.flags.nascent_method === 'blood_demon'
        ? ['nascent_soul_dao', 'demonic_sovereign']
        : ['nascent_soul_dao'],
    setFlags: { nascent_trib_outcome: res },
    tribulationUpdate: {
      recordGrade: { gate: 'nascent_soul', grade: res },
      clearAfterRecord: true,
    },
    logSummary:
      res === 'flawless'
        ? '上品无瑕渡过三阶元婴天劫，终成【元婴初期】老祖！'
        : res === 'scarred'
        ? '带伤险渡三阶元婴天劫，虽损几分元气终证【元婴初期】。'
        : '平稳渡过三阶元婴天劫，闭关稳境踏入【元婴初期】！',
  };
}

export const ACT4_SCENES: Record<string, SceneDefinition> = {
  // ==================== 卷四开篇：金丹问九州 ====================
  act4_opening: {
    id: 'act4_opening',
    act: 'act4',
    title: '金丹问九州',
    subtitle: '卷四 · 沧海问星',
    location: '青中交界 · 云麓丹窟出关',
    checkpoint: true,
    checkpointLabel: '卷四初启 · 金丹问九州',
    paragraphs: [
      (s) => {
        const coreName =
          s.flags.core_grade === 'sword_core'
            ? '太古剑意金丹'
            : s.flags.core_grade === 'flawless'
            ? '九纹无瑕金丹'
            : s.flags.core_grade === 'vein_core'
            ? '地脉金丹'
            : s.flags.core_grade === 'blood_demon' || s.flags.golden_core_method === 'blood_demon'
            ? '玄渊霸丹'
            : s.flags.core_grade === 'bare_injured' ||
              s.flags.core_grade === 'bare_force_injured' ||
              s.flags.golden_core_method === 'bare_force_injured'
            ? '带伤强结之金丹'
            : '金丹';
        return `洞府石门缓缓推开，山风卷着微凉草木气迎面扑来。{{year}}，今岁{{age}}岁的{{name}}已凝就${coreName}，近五百载春秋落入掌中。距当年初入筑基已隔漫漫数十载风霜，昔日青岚城巷尾为几块碎灵石奔波的日子，远得像是前世旧梦。`;
      },
      '可站到金丹的高度再俯瞰九州，山河气色却令人凝眉。三千年一轮的灵潮低谷正逼近谷底，青州至中州沿途七条中型灵脉相继减产转浅，灵气较上古愈发清淡。大宗收紧外矿，商队佩刀，九州正像一张越拉越紧的长弓，旧序摇摇欲坠。',
      {
        when: (s) => s.tags.includes('sect_rebel'),
        text: '云岭仙盟守旧长老阁的警戒令仍贴在各州灵驿，只是如今你金丹威压笼罩十里，寻常巡山金丹亦不敢轻易发难。反倒有不少心向星海的散修与年轻宗门弟子暗暗递来拜帖，盼你领路。',
      },
      {
        when: (s) => s.tags.includes('alliance_envoy'),
        text: '客卿印很好用。沿途各宗灵矿执事见印无不躬身迎送，可翻开一卷卷矿脉月报，地脉潮退之余竟叠着不少囤积虚报的糊涂账，守旧与拓荒两派早已暗流激荡。',
      },
      {
        when: (s) => s.tags.includes('tianji_nemesis'),
        text: '当年在青州百宝总账堂掀翻天机商行激进执事囤矿截灰的黑账后，商行暗桩对你的暗花已翻到折合三千灵石的上品灵晶。只是你结丹出关那夜，三名在山外潜伏的探子隔着十里便被丹威震退，商行转而收紧了沿途丹药与矿材的暗路。',
      },
      {
        when: (s) => s.tags.includes('mortal_keeper'),
        text: '案头压着一卷沾着药香的青州旧札。山外修仙宗门为残存灵矿奔走争执，唯有青州深山里那些天生没有灵根的村落依旧日出而作、草木葱茏，仿佛另藏着一套滋养天地的生息之理。',
      },
      {
        when: (s) => isSuImmortalInAct4(s),
        text: '窗外廊下摆着一只温热的小药炉，青囊证道的苏知微正替你分拣新焙的秋桂。数十载岁月过去，她眼角竟未增半分老态，眉目间多了几分草木清灵之气，笑着说槐阴深山那通古碑正待你们同去细看。',
      },
      {
        when: (s) =>
          s.relics.includes('soul_nourishing_wood') &&
          s.companions.cang_ming.met &&
          !isCangMingBlocked(s),
        text: '储物囊中那截【千年养魂木】近日愈发温热，隔着衣襟与焦黑断玉遥遥呼应。苍溟沉默了整整一季，昨晚终于在识海里开口，说寒渊古潭六十年一轮的雷潮又要到了，重塑肉身的契机，就在这一轮里。',
      },
      {
        when: (s) => isActiveDaoPartner(s, 'xie_wujiu'),
        text: '石阶下停着一辆不挂商号旗的马车。谢无咎靠着车辕打盹，膝上摊着账本，扇子滑到了脚边。听见石门响，他睁眼看了你半晌，才笑着起身：“再不出来，我就要把这座山买下来等了。”',
      },
      {
        when: (s) => isActiveDaoPartner(s, 'shen_qingshuang'),
        text: '门缝里压着一封剑札，封蜡印着霜梅。你一拆开，纸上便漫出一缕霜意，在石门前凝成三尺寒痕。札中只有一行字：“闭关时不便扰你。往后这道剑意替我守门。”',
      },
      {
        when: (s) => isActiveDaoPartner(s, 'su_zhiwei') && !isSuImmortalInAct4(s),
        text: '窗边搁着一封徒弟阿芸代笔的信。苏知微眼睛花了，写不得小字，只在信尾亲手按了一枚杏花印。阿芸写道：“师父说您嘴上辟谷，其实最馋。桂花糕多蒸了两笼，等您回来。”',
      },
      {
        when: (s) => isActiveDaoPartner(s, 'cang_ming'),
        text: '闭关这些年，断玉一直贴着你的心口。石门推开时，苍溟先“啧”了一声：“瘦了。”隔了片刻又补上一句：“金丹成了便好。本座可不想再等一个三千年。”',
      },
      '石案摆着三封急报。北麓绝渊现出「问星会」遗窟，中州赤阳灵矿商战将起，青州旧药农更捎来口信，说槐阴深山冲出一通镌着太古石篆的青州古碑。九州风云已起。先落哪一子，全凭你定。',
    ],
    choices: [
      {
        id: 'act4_open_survey',
        label: '逐一拆阅案头密函，潜修五载稳固金丹境界后再稳步入局',
        subtext: '先谋后动，涵养金丹灵识，统揽九州四方风云。',
        insightTags: ['步入风云四起', '耗时五载', '心境与声望'],
        effect: (s) => ({
          timeMonths: 60,
          mind: 8,
          renown: 8,
          setAct: 'act4',
          setRealm: isGoldenCoreRealm(s.realm) ? s.realm : 'golden_core_early',
          addTags: ['golden_core_dao'],
          activateThreads: [
            'thread_act4_zhantian',
            'thread_act4_war',
            'thread_act4_mortal',
            ...(s.companions.cang_ming.met ? ['thread_act4_rebirth'] : []),
          ],
          logSummary: '金丹初成出关，潜修五载稳固丹元，正式踏入九州风云棋局。',
        }),
        outcome: [
          '朱笔落图。你在舆图上依次圈定问星遗窟、赤阳矿区与青州槐阴深山，窗外暮雨连绵，丹田那粒浑圆金丹悄然自转，一呼一吸间将数里清气尽数吸入气海。棋局展开了。',
          '五载静修调息，金丹境界彻底稳固。待山风转晴，你收起舆图推门步入风波正盛的九州。',
        ],
        outcomeContinueLabel: '执图入世 · 步入风云四起',
        bridgeNote: '金丹境界既稳，九州四方风云已尽数摊开在你案前。',
        next: 'act4_hub',
      },
      {
        id: 'act4_open_assert',
        label: '长啸出谷，以金丹丹威震退山外窥探眼线，再闭关五载固丹入场',
        subtext: '锋芒外露，立威九州，稳固境界后迎面踏入四方大势。',
        insightTags: ['步入风云四起', '耗时五载', '修为与威名'],
        effect: (s) => ({
          timeMonths: 60,
          might: 8,
          renown: 12,
          worldly: 5,
          setAct: 'act4',
          setRealm: isGoldenCoreRealm(s.realm) ? s.realm : 'golden_core_early',
          addTags: ['golden_core_dao'],
          activateThreads: [
            'thread_act4_zhantian',
            'thread_act4_war',
            'thread_act4_mortal',
            ...(s.companions.cang_ming.met ? ['thread_act4_rebirth'] : []),
          ],
          logSummary: '金丹出关立威中州，震退四方窥探并稳固丹境，正式踏入九州风云棋局。',
        }),
        outcome: [
          '一道清越丹鸣冲霄而起，震散了山腰终年不散的寒雾。藏在十里松林里的三拨探子脸色骤变，连传讯玉符都来不及捏碎便御器仓皇退走。',
          '五载固丹出关，「{{name}}金丹大成」的名号早已传遍中州与青州。往昔高高在上的大宗长老与商行管事，如今见了你的名帖也不得不备上厚礼以平等礼数相迎。',
        ],
        outcomeContinueLabel: '扬威出山 · 步入风云四起',
        bridgeNote: '出关一啸惊动中州各派，四方密信与商报如雪片般飞入别院。',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 卷四动态并发枢纽：风云四起 ====================
  act4_hub: {
    id: 'act4_hub',
    act: 'act4',
    title: '风云四起',
    subtitle: (s) =>
      s.actBeat >= 3 || getAct4CompletedThreadCount(s) >= 2
        ? '卷四 · 星潮渐起，元婴在望'
        : '卷四 · 金丹问九州，诸事并发',
    location: (s) => {
      if (s.tags.includes('demonic_sovereign')) return '玄渊孤峰 · 洞府';
      if (s.tags.includes('sect_rebel')) return '幽谷盟所 · 观星阁';
      if (s.tags.includes('alliance_envoy')) return '中州别苑 · 客卿府';
      return '青中交界 · 观云别院';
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
          `时光荏苒，转眼已是{{year}}，你今岁{{age}}岁，身怀【${goldenCoreRealmLabel(s.realm)}】修为。九州灵潮低谷正值转折，各方矿争与星海暗流已无处可避。`,
        again: '{{year}}，你今岁{{age}}岁。',
      },
      (s) => {
        const lines: string[] = [];
        const remSlots = getRemainingMajorArcSlots(s, 'act4');
        if (remSlots > 0) {
          const rebirthNote =
            s.activeThreads.includes('thread_act4_rebirth') &&
            s.companions.cang_ming.met &&
            !s.flags.cangming_sealed &&
            !s.flags.act4_cangming_sealed
              ? '；寒渊古潭苍溟塑骨属随身私约，不占本卷大局席位'
              : '';
          lines.push(
            `【本卷九州大局】九州三处要局同起，岁月匆匆，本卷至多亲身介入两处九州大局（尚余${remSlots === 1 ? '一' : '两'}席${rebirthNote}）。`
          );
        } else {
          const missed: string[] = [];
          if (isMajorArcMissed(s, 'act4', 'thread_act4_zhantian')) {
            missed.push('断魂绝渊问星残老终究耗尽余寿，四代星图遗窟随崖崩彻底掩埋');
          }
          if (isMajorArcMissed(s, 'act4', 'thread_act4_war')) {
            missed.push('中州赤阳灵矿商战落幕，百宝斋与天机商行在漫长拉锯中两败俱伤');
          }
          if (isMajorArcMissed(s, 'act4', 'thread_act4_mortal')) {
            missed.push('青州深山槐阴古村封谷避世，那通太古石碑终究隐没于群山雾霭');
          }
          if (missed.length > 0) {
            lines.push(`【分身乏术 · 世局余波】${missed.join('；')}。`);
          }
        }
        if (s.activeThreads.includes('thread_act4_zhantian')) {
          lines.push(
            '【绝渊秘窟】断魂绝渊深处传出问星会守窟人的暗号，三千年四代传薪测绘的星海航图与古阵遗藏尽在崖底。'
          );
        }
        if (
          s.activeThreads.includes('thread_act4_rebirth') &&
          s.companions.cang_ming.met &&
          !s.flags.cangming_sealed &&
          !s.flags.act4_cangming_sealed
        ) {
          lines.push(
            s.relics.includes('soul_nourishing_wood')
              ? '【古潭重塑】寒渊古潭雷云将聚，你怀中已有【千年养魂木】，随时可赴潭畔决断苍溟去留。'
              : '【古潭重塑】寒渊古潭雷期迫近，焦黑断玉裂纹渐深，若无养魂木，便须耗费重金与本源元气强行塑躯。'
          );
        }
        if (s.activeThreads.includes('thread_act4_war')) {
          lines.push(
            '【赤阳矿局】灵潮低谷引爆九州灵票危机，正道各宗与天机商行激进执事冲突不断，百宝斋暗账房发来了金丹密邀。'
          );
        }
        if (s.activeThreads.includes('thread_act4_mortal')) {
          lines.push(
            isSuImmortalInAct4(s)
              ? '【青州古碑】苏知微近日往槐阴深山采药校典时，于村祠后发现一通镌着太古石篆的灵潮古碑，正邀你同去细读。'
              : isSuAliveAndHealthyInAct4(s)
              ? '【青州古碑】青州老药农传来口信，苏知微近日往槐阴深山采药校典时，于村祠后发现一通镌着太古石篆的青州古碑，正候你一见。'
              : isSuFarewellInAct4(s)
              ? '【青州古碑】青州老药农传来口信，苏知微晚年迁居槐阴深山，在祠后发现了镌着太古石篆的青州古碑，正候你一见。'
              : '【青州古碑】青州深山槐阴村草木葱茏、凡人安居，村后出土的青州古碑或藏着九州灵潮盛衰的真正来历。'
          );
        }
        return lines.length > 0
          ? lines
          : '九州四方要局已尽数经你之手尘埃落定，丹田金丹圆融欲裂，碎丹成婴、直面元婴天雷的关口已然迫在眉睫。';
      },
      (s) => `【黑市风声】${s.market.rumorText}`,
    ],
    choices: [
      // ---- 阶段大势（story） ----
      {
        id: 'hub4_zhantian_1',
        category: 'story',
        label: '深入断魂绝渊秘窟，探寻「问星会」四代星图录与古阵遗藏',
        subtext: '北麓断魂绝渊藏着三千年四代观星者的星海航图与古印（耗时约廿五载，须占本卷一席大局）。',
        visible: (s) =>
          s.activeThreads.includes('thread_act4_zhantian') &&
          canCommitMajorArc(s, 'act4', 'thread_act4_zhantian'),
        insightTags: ['断魂绝渊', '星海秘闻', '占本卷一席大局'],
        effect: {
          timeMonths: 300,
          beatDelta: 1,
          commitMajorArc: { act: 'act4', threadId: 'thread_act4_zhantian' },
        },
        next: 'act4_arc_zhantian_1',
      },
      {
        id: 'hub4_rebirth',
        category: 'story',
        label: '雷雨之夜赴寒渊古潭，主持苍溟重塑肉身大仪',
        subtext: (s) =>
          s.relics.includes('soul_nourishing_wood')
            ? '已备【千年养魂木】，可助三千年前剑尊复生，或趁机将其封印（耗时约十载，随身私约不占席位）。'
            : '未备养魂木，届时须耗重金与金丹元气强塑，或将其封印（耗时约十载，随身私约不占席位）。',
        visible: (s) =>
          s.activeThreads.includes('thread_act4_rebirth') &&
          s.companions.cang_ming.met &&
          !s.flags.cangming_sealed &&
          !s.flags.act4_cangming_sealed,
        insightTags: ['古潭塑骨', '古剑重塑或永封', '不占本卷大局席位'],
        effect: { timeMonths: 120, beatDelta: 1 },
        next: 'act4_arc_cangming_rebirth',
      },
      {
        id: 'hub4_war_1',
        category: 'story',
        label: '驰赴中州赤阳矿脉与百宝总号，直面九州灵票倾颓与商道新序',
        subtext: (s) =>
          s.companions.xie_wujiu.met
            ? '九州灵石旧制摇摇欲坠、天机激进执事趁乱囤矿放贷，谢无咎面临商道抉择（耗时约廿五载，须占本卷一席大局）。'
            : '九州灵石旧制摇摇欲坠、天机激进执事趁乱囤矿放贷，百宝总号正面临商道抉择（耗时约廿五载，须占本卷一席大局）。',
        visible: (s) =>
          s.activeThreads.includes('thread_act4_war') &&
          canCommitMajorArc(s, 'act4', 'thread_act4_war'),
        insightTags: ['赤阳矿局', '九州公契与星账总录', '占本卷一席大局'],
        effect: {
          timeMonths: 300,
          beatDelta: 1,
          commitMajorArc: { act: 'act4', threadId: 'thread_act4_war' },
        },
        next: 'act4_arc_world_war_1',
      },
      {
        id: 'hub4_mortal',
        category: 'story',
        label: (s) =>
          isSuImmortalInAct4(s)
            ? '携青囊证道的苏知微同赴青州槐阴古村，共读太古灵潮盛衰碑'
            : isSuAliveAndHealthyInAct4(s) || isSuFarewellInAct4(s)
            ? getAgeYears(s.ageMonths) >= 55
              ? '动身前往青州槐阴古村，拜读青州古碑并见银发故人苏知微'
              : '动身前往青州槐阴古村，拜读青州古碑并重见故人苏知微'
            : '探访青州槐阴古村，查验镌有太古石篆的青州古碑',
        subtext: '青州南端群峰褶皱里，藏着一通记载太古灵潮盛衰之理的古碑（须占本卷一席大局）。',
        visible: (s) =>
          s.activeThreads.includes('thread_act4_mortal') &&
          canCommitMajorArc(s, 'act4', 'thread_act4_mortal'),
        insightTags: ['槐阴古村', '星海秘闻【太古灵潮盛衰碑】', '占本卷一席大局'],
        effect: {
          timeMonths: 24,
          beatDelta: 1,
          commitMajorArc: { act: 'act4', threadId: 'thread_act4_mortal' },
        },
        next: 'act4_arc_mortal_truth',
      },

      // ---- 自主谋划（plan） ----
      {
        id: 'hub4_cultivate',
        category: 'plan',
        label: '闭关淬炼金丹大道（水磨温丹 / 燃晶速修 / 借宝磨元）',
        subtext: '金丹境至多闭关三回，每次历十二至二十载，逐阶磨进金丹中期、后期直至圆满。',
        requirement: {
          maxUsesInAct: {
            key: 'cultivate',
            max: 3,
            reason: '金丹已磨至圆满瓶口，再闭门苦坐难破天雷，须历大局或直叩元婴',
          },
        },
        insightTags: ['金丹潜修', '步步登阶', '本卷限三回'],
        next: 'act4_action_cultivate',
      },
      {
        id: 'hub4_commission',
        category: 'plan',
        label: '九州行迹：金丹暗金悬红与九州巡游',
        subtext: '揭中州暗金悬榜赚取重金（限二回），或御剑巡游九州体察世态（限三回）。',
        insightTags: ['不耗光阴', '悬赏与九州巡游'],
        next: 'act4_action_commission',
      },

      // ---- 九州黑市秘拍（market） ----
      {
        id: 'hub4_market',
        category: 'market',
        label: '踏入九州黑市秘拍，查验牌价、倒卖灵砂琥珀或竞购结婴重宝',
        subtext: (s) => {
          const wares = ACT4_MARKET_RELICS.filter((offer) => !offer.when || offer.when(s)).map(
            (offer) => `【${RELICS[offer.relicId].name}】`
          );
          return wares.length > 0
            ? `可购${wares.join('')}，随时可入殿查价。`
            : '殿中重宝你已无所缺，仍可倒卖灵砂琥珀，随时可入殿查价。';
        },
        insightTags: ['九州黑市', '自由入殿不耗光阴'],
        next: 'act4_market',
      },

      // ---- 故人相会整合入口（companion） ----
      {
        id: 'hub4_companion_visit',
        category: 'companion',
        label: '抽身寻访故人旧交，赴约论剑、议商局或探望杏林',
        subtext: '可拜访尚在人世且未反目绝交的同道故人。',
        visible: (s) =>
          (s.companions.shen_qingshuang.met &&
            s.companions.shen_qingshuang.stance !== 'estranged' &&
            s.companions.shen_qingshuang.stance !== 'rival') ||
          (s.companions.xie_wujiu.met &&
            s.companions.xie_wujiu.stance !== 'estranged' &&
            s.companions.xie_wujiu.stance !== 'rival') ||
          (s.companions.cang_ming.met && !isCangMingBlocked(s)) ||
          isSuAliveAndHealthyInAct4(s),
        insightTags: ['不耗光阴择访', '深化故人情谊'],
        next: 'act4_companion_visit',
      },

      // ---- 破境高潮（breakthrough） ----
      {
        id: 'hub4_nascent_gate',
        category: 'breakthrough',
        label: '【碎丹成婴】登绝巅雷台直面元婴天雷，冲击元婴老祖之境',
        subtext: (s) => {
          const hints: string[] = [];
          if (s.relics.includes('nascent_lotus')) hints.push('已备太阴育婴莲');
          const guards = getNascentGuardians(s);
          if (guards.length > 0) {
            hints.push(`${guards.map(getGuardianDisplayName).join('、')}可结阵护法`);
          }
          const hasArrayPrereq =
            s.tags.includes('merchant_fame') ||
            s.tags.includes('dark_market_broker') ||
            s.tags.includes('alliance_envoy') ||
            s.mind >= 145;
          if (
            (s.relics.includes('spirit_vein_deed') && s.spiritStones >= 350) ||
            (hasArrayPrereq && s.spiritStones >= 520)
          ) {
            hints.push('财力阵势充裕');
          }
          if (s.alignment.righteous <= -15 || s.tags.includes('demonic_sovereign')) {
            hints.push('可引玄渊煞雷');
          }
          return hints.length > 0
            ? `眼下依仗：${hints.join(' · ')}。破境成婴则寿近千载，足以俯瞰星潮转折。`
            : '元婴天雷凶险万分，若无育婴莲、知己护法或重金泄雷阵，唯凭极深厚修为心境方能硬渡。';
        },
        visible: (s) =>
          s.actBeat >= 3 ||
          getAct4CompletedThreadCount(s) >= 2 ||
          s.might >= 100,
        insightTags: (s) => {
          const req = s.flags.read_thunder_notes ? 325 : 340;
          return [
            '卷四破境高潮',
            '碎丹成婴',
            `当前修为+心境 ${s.might + s.mind}（硬冲≥${req} / 稳渡≥500）`,
          ];
        },
        next: 'act4_nascent_gate',
      },
    ],
  },

  act4_companion_visit: {
    id: 'act4_companion_visit',
    act: 'act4',
    title: '九州访旧',
    subtitle: '故人相会',
    location: '别院廊下 · 传讯香炉',
    paragraphs: [
      {
        when: () => true,
        text: '九州风云渐起，百载金丹岁月中难得偷出片刻清闲。你抚过案上几枚旧信物，思量先去见哪一位故人。',
        again: '你抚过案上几枚旧信物，思量先去见哪一位故人。',
      },
    ],
    choices: [
      {
        id: 'hub4_visit_shen',
        category: 'companion',
        label: (s) =>
          hasShenLeftSect(s)
            ? '按传讯剑符赴北麓松崖剑庐约见沈清霜，切磋剑道并互通近况'
            : '按传讯剑符赴松岭石亭约见沈清霜，切磋剑道并互通近况',
        visible: (s) =>
          s.companions.shen_qingshuang.met &&
          s.companions.shen_qingshuang.stance !== 'estranged' &&
          s.companions.shen_qingshuang.stance !== 'rival',
        requirement: {
          maxUsesInAct: {
            key: 'visit_shen',
            max: 2,
            reason: '沈清霜正奔走九州收拢散修剑修，金丹境已两度相会，不便再扰',
          },
          cooldownTurns: {
            key: 'visit_shen',
            turns: 1,
            reason: '刚与沈清霜拆招别过不久，稍隔些时日再会',
          },
        },
        insightTags: ['拜访沈清霜', '金丹境限2回'],
        next: 'visit_shen_qingshuang',
      },
      {
        id: 'hub4_visit_xie',
        category: 'companion',
        label: (s) =>
          s.flags.act4_chamber_collapsed
            ? '登九州百宝总号暗楼再会谢无咎，议行情并叙旧交'
            : '登百宝斋暗楼再会谢无咎，议行情并叙旧交',
        visible: (s) =>
          s.companions.xie_wujiu.met &&
          s.companions.xie_wujiu.stance !== 'estranged' &&
          s.companions.xie_wujiu.stance !== 'rival',
        requirement: {
          maxUsesInAct: {
            key: 'visit_xie',
            max: 2,
            reason: '谢无咎忙于调拨九州银票筹码，金丹境已两度深谈',
          },
          cooldownTurns: {
            key: 'visit_xie',
            turns: 1,
            reason: '方才与谢无咎拆完商账不久，隔一阵再访',
          },
        },
        insightTags: ['拜访谢无咎', '金丹境限2回'],
        next: 'visit_xie_wujiu',
      },
      {
        id: 'hub4_visit_cangming',
        category: 'companion',
        label: (s) =>
          s.tags.includes('cangming_reborn')
            ? '邀重塑真身的苍溟对坐论剑，讨教太古行气古诀'
            : '静室叩响焦黑断玉，向苍溟问计三千年前旧事',
        visible: (s) => s.companions.cang_ming.met && !isCangMingBlocked(s),
        requirement: {
          maxUsesInAct: {
            key: 'visit_cm',
            max: 2,
            reason: '苍溟须闭目调养神魂，金丹境已两度论剑不便再扰',
          },
          cooldownTurns: {
            key: 'visit_cm',
            turns: 1,
            reason: '苍溟方才指点过剑诀，稍隔一阵再请教',
          },
        },
        insightTags: ['拜访苍溟', '金丹境限2回'],
        next: 'visit_cang_ming',
      },
      {
        id: 'hub4_visit_su',
        category: 'companion',
        label: (s) => {
          const suDesc = isSuImmortalInAct4(s)
            ? '青囊证道的故人苏知微'
            : getAgeYears(s.ageMonths) >= 50
            ? '两鬓斑白的故人苏知微'
            : '杏林故人苏知微';
          return s.flags.act4_mortal_truth_found
            ? `抽身赴青州槐阴茅舍，探望${suDesc}`
            : `抽身南下青州杏林医馆，探望${suDesc}`;
        },
        visible: (s) => isSuAliveAndHealthyInAct4(s),
        requirement: {
          maxUsesInAct: {
            key: 'visit_su',
            max: 2,
            reason: '青州山路遥远，她叮嘱你莫因频频探望耽误大局',
          },
          cooldownTurns: {
            key: 'visit_su',
            turns: 1,
            reason: '刚自青州探望归来不久，莫因奔波误了正事',
          },
        },
        insightTags: ['探望苏知微', '金丹境限2回'],
        next: 'visit_su_zhiwei',
      },
      {
        id: 'hub4_su_immortal_tea',
        category: 'companion',
        label: '【青囊证道】赴青州百里新药坡，与苏知微共试星露茶方',
        subtext: '青囊证道专属百年相伴：看她以草木生息润泽百里沃土，共研星灰药理并得高卷尺素。',
        visible: (s) =>
          isSuImmortalInAct4(s) && !s.flags.act4_su_immortal_tea_done,
        insightTags: ['青囊证道专属', '心境与红尘', '得高卷尺素'],
        next: 'act4_arc_su_immortal_tea',
      },
      {
        id: 'hub4_visit_back',
        label: '收起信物，返回别院',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 青囊证道专属高卷同行：青州新苗 · 星露试方 ====================
  act4_arc_su_immortal_tea: {
    id: 'act4_arc_su_immortal_tea',
    act: 'act4',
    title: '青州新苗 · 星露试方',
    subtitle: '卷四 · 青囊证道同行',
    location: '青州南坡 · 百里青囊药田',
    paragraphs: [
      '山风掠过青州城外连绵数十里的青翠药坡，成片当归、清心草与新移栽的寒桂迎风摇曳。自从卷三服下【星海青囊丹】悟透草木生息之道后，苏知微虽仍不擅刀剑斗法，容颜却一直停在温润明朗的模样。',
      '竹亭之下，炭炉轻沸。她听见脚步声回眸一笑，将一盏碧澄澄的热茶推过石案：“{{name}}，你瞧这几年飘落山间的灰白星屑，凡人避之不及，我却试出它化进雨水里能养活百里荒坡。这盏星露杏林茶，正等你来替我尝尝火候。”',
      {
        when: (s) => hasCultivationMethod(s, 'qingnang_breath'),
        text: '你指尖轻触温热茶盏，体内《青囊养气经》灵气竟与药坡漫山草木同时轻轻一震。苏知微眼中亮起微光：“你主修的丹医心法，竟能听见漫山草叶舒展的声音。”',
      },
    ],
    choices: [
      {
        id: 'su_immortal_tea_refine',
        label: '留居药坡五载，陪她细记星露润土药案并调理经脉积郁',
        subtext: '共研草木星灰药理，心境与情谊大增，另得高卷尺素留念。',
        insightTags: ['耗时五载', '心境与红尘大增', '苏知微深情'],
        effect: (s): ChoiceEffect => ({
          timeMonths: 60,
          mind: hasCultivationMethod(s, 'qingnang_breath') ? 18 : 14,
          might: 6,
          worldly: 12,
          righteous: 6,
          setFlags: { act4_su_immortal_tea_done: true },
          companionUpdates: {
            su_zhiwei: {
              markSeen: true,
              affectionDelta: 16,
              chronicle: '于青州百里新药坡共居五载，试成星露杏林茶方，青囊生息之意愈发深厚。',
              addLetter: {
                id: 'letter_su_star_dew',
                title: '星露杏林尺素',
                body: '{{name}}如晤：你回中州后，南坡新栽的那片桂树又抽了半尺新芽。昔年总怕凡人百年仓促、赶不上你的长生脚步，如今我虽不执剑，却能守着这片越来越青的山川陪你看星潮起落。外头雷劫凶险，记得留几盏清茶的工夫歇一歇。',
              },
            },
          },
          logSummary: '于青州南坡陪青囊证道的苏知微试成星露茶方，同度五载静好岁华。',
        }),
        outcome: [
          '这五载里没有宗门纷争，也没有灵矿暗账。白日里你替她翻晒新采的星露草叶，夜里便在竹灯下共核《青囊医典》新续的星灰药卷。',
          '临别前夜，她将一封折得方正、夹着干桂花的尺素塞进你袖口，轻声笑道：“去中州渡你的元婴天雷吧，若累了，南坡的炉火随时为你温着茶。”',
        ],
        outcomeContinueLabel: '怀香辞坡 · 重返九州',
        bridgeNote: '在青州南坡同苏知微试成星露茶方、共度五载清静岁月，道心愈发温润笃定。',
        next: 'act4_hub',
      },
      {
        id: 'su_immortal_tea_stroll',
        label: '只饮两盏星露新茶、并肩走完十里药埂，约定元婴出关后再来赏桂',
        subtext: '耗一载清闲时光，轻快不误中州大局，同样可得高卷尺素。',
        insightTags: ['耗时一载', '心境与苏知微情谊', '不误中州大局'],
        effect: {
          timeMonths: 12,
          mind: 10,
          worldly: 8,
          setFlags: { act4_su_immortal_tea_done: true },
          companionUpdates: {
            su_zhiwei: {
              markSeen: true,
              affectionDelta: 12,
              chronicle: '清风里并肩走过青州十里药埂，约定了元婴出关后再同看山坡寒桂。',
              addLetter: {
                id: 'letter_su_star_dew',
                title: '星露杏林尺素',
                body: '{{name}}如晤：南坡新桂长势喜人，今年新焙的星露茶我替你封了三坛埋在老树下。你安心去闯元婴大关，我在这儿守着药田慢慢等你。',
              },
            },
          },
          logSummary: '赴青州南坡同青囊证道的苏知微饮茶漫步，相约元婴出关后再赏寒桂。',
        },
        outcome: [
          '天光斜照在翠绿药埂上，你们并肩慢慢走了十里，说起十六岁青岚雨夜的旧事，也聊起将来九州灵潮复涌后的光景。百年岁月在前，这一次谁也不必急着道别。',
        ],
        outcomeContinueLabel: '挥手道别 · 重返中州',
        bridgeNote: '与青囊证道的苏知微相约元婴出关后再赏南坡寒桂，心中轻快安稳。',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 自主修炼：金丹潜修 ====================
  act4_action_cultivate: {
    id: 'act4_action_cultivate',
    act: 'act4',
    title: '淬炼金丹',
    subtitle: '自主谋划 · 金丹静修',
    location: '别院深室 · 聚元蒲团',
    paragraphs: [
      {
        when: () => true,
        text: (s) =>
          `金丹修士每进一步都动辄以十数寒暑计。你将洞府外围的禁制全数开启，端坐蒲团之上，内视丹田那枚沉静旋转的【${goldenCoreRealmLabel(s.realm)}】金丹。`,
        again: '洞府禁制次第合拢，你内视那枚沉静旋转的金丹，盘算这番闭关的耗费。',
      },
      {
        when: () => true,
        text: '距离碎丹成婴尚缺漫长火候。你可以水磨枯坐省下灵石，也可以掷重金燃晶淬丹，或是借手头秘宝参悟更深一层的大道脉络。',
        again: '',
      },
    ],
    choices: [
      {
        id: 'a4_cult_steady',
        label: '闭死关水磨温丹二十载，不耗外物稳扎根基并推进小阶',
        subtext: '零花费，耗时二十年，修为与心境均衡大涨，稳步推升金丹小阶。',
        insightTags: ['零花费', '耗时廿载', '修为心境与进阶'],
        effect: (s) => ({
          timeMonths: 240,
          might: 14,
          mind: 12,
          setRealm: nextGoldenCoreRealm(s),
          beatDelta: 1,
          trackActionKey: 'cultivate',
        }),
        outcome: [
          '二十度寒暑在静室内悄无声息滑过。你借着山风星潮一点点提纯丹元，将金丹表面细微杂质尽数炼化，灵识外放已可覆及百里山川。',
          '收功出室，院外老梅已粗了一大圈，你的金丹道基却比二十年前沉厚得像一座铁山。',
        ],
        outcomeContinueLabel: '收功出关 · 回到局中',
        bridgeNote: '闭门温丹二十载归来，金丹圆融通透，境界又上一阶。',
        next: 'act4_hub',
      },
      {
        id: 'a4_cult_stones',
        label: '耗费一百八十灵石购入赤晶矿髓，燃晶淬丹十二载',
        requirement: { minSpiritStones: 180, lockReason: '需灵石 180' },
        subtext: '重金换速度，十二年便得惊人修为精进并推升金丹小阶。',
        insightTags: ['消耗 180 灵石', '耗时十二载', '修为暴涨与进阶'],
        effect: (s) => ({
          timeMonths: 144,
          spiritStones: -180,
          might: 22,
          mind: 8,
          setRealm: nextGoldenCoreRealm(s),
          beatDelta: 1,
          trackActionKey: 'cultivate',
        }),
        outcome: [
          '十二箱赤晶矿髓在阵盘里化作滚滚灵河，日夜不息涌入经脉。十二载静修过后，你的金丹丹晕紫中带金，道韵愈发凝练。',
          '熄阵起身，满地皆是抽干灵气的白灰。这一笔灵石花得肉痛，换来的却是一身沉甸甸的硬底蕴。',
        ],
        outcomeContinueLabel: '拂袖出室 · 审视世局',
        bridgeNote: '燃晶淬丹十二载，金丹威压倍增，囊中灵石也轻去一截。',
        next: 'act4_hub',
      },
      {
        id: 'a4_cult_relic',
        label: (s) => {
          const treasures = [
            s.relics.includes('severing_sword_embryo') ? '【长明古剑胚】' : '',
            s.relics.includes('soul_nourishing_wood') ? '【千年养魂木】' : '',
          ].filter(Boolean);
          return `借手头${treasures.join('或') || '秘宝'}引气磨元十五载`;
        },
        visible: (s) =>
          s.relics.includes('severing_sword_embryo') ||
          s.relics.includes('soul_nourishing_wood'),
        subtext: '以秘宝共鸣打磨丹元与神魂，十五载双项收益极高并推升金丹小阶。',
        insightTags: ['秘宝专属', '耗时十五载', '修为心境双丰收'],
        effect: (s) => ({
          timeMonths: 180,
          might: 18,
          mind: 18,
          setRealm: nextGoldenCoreRealm(s),
          beatDelta: 1,
          trackActionKey: 'cultivate',
        }),
        outcome: [
          '十五载光阴里，你日日将秘宝横于膝前，借其中残存的上古星海道韵反复洗炼金丹与识海。每一缕外泄的灵压都被你稳稳压回丹核，化作破劫时的锋芒与定力。',
          '睁眼时窗外雷云隐隐有感而聚，随即又被你眉心一道清光无声震散。',
        ],
        outcomeContinueLabel: '收好秘宝 · 推门问世',
        bridgeNote: '借秘宝静修十五载，丹元与灵台同时拔高一截。',
        next: 'act4_hub',
      },
      {
        id: 'a4_cult_back',
        label: '暂不闭关，先去处置九州急务',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 自主营生：金丹悬赏与九州巡游 ====================
  act4_action_commission: {
    id: 'act4_action_commission',
    act: 'act4',
    title: '九州悬红与山河巡游',
    subtitle: '自主谋划 · 金丹行迹',
    location: '中州灵盟玉榜 · 暗金悬单与九州风烟',
    paragraphs: [
      {
        when: () => true,
        text: '如今你已是九州屈指可数的金丹人物，寻常坊市杂活早已无人敢递到案前。玉榜最上层挂着几道暗金悬红，动辄折合数百灵石的上品灵晶。若无心接单，亦可御剑巡游九州山河，体察灵潮低谷中的世态百相。',
        again: '玉榜上的暗金悬红仍在等人来揭。若无心接单，亦可御剑巡游九州。',
      },
    ],
    choices: [
      {
        id: 'a4_comm_beast',
        label: '揭榜独闯黑水泽，斩杀盘踞灵眼的化形妖蛟',
        subtext: '耗时五载，稳获 420 灵石，修为逾 95 则独吞全额妖丹赏银（520 灵石）。',
        blindSubtext: '耗时五载，稳获 420 灵石；若修为足够深厚，更可独吞全额妖丹赏银（520 灵石）。',
        requirement: {
          maxUsesInAct: {
            key: 'commission',
            max: 2,
            reason: '九州灵潮低谷之下金丹大单已清，余下小活不值一哂',
          },
        },
        insightTags: ['420-520 灵石', '修为与威名', '悬赏限2回'],
        effect: (s) => {
          const dominant = s.might >= 95;
          return {
            timeMonths: 60,
            spiritStones: dominant ? 520 : 420,
            might: 8,
            renown: 10,
            beatDelta: 1,
            trackActionKey: 'commission',
            setFlags: { a4_beast_bonus: dominant },
          };
        },
        outcome: [
          (s) =>
            s.flags.a4_beast_bonus
              ? '剑断七寸。黑水泽瘴雾里那头半步元婴玄水蛟刚掀翻河岸便伏诛剑下，你取回悬赏玉符，又剖出完整蛟丹高价脱手，净入五百二十块灵石。'
              : '你在毒雾大泽里与妖蛟周旋了七昼夜，拼着袖袍碎裂将其重创斩于泽心。领赏管事验过蛟角，连声赞叹好手段，如数奉上四百二十块灵石。',
          '一战过后，中州北境再无敢轻视你名号的散修与世家。',
        ],
        outcomeContinueLabel: '收好赏银 · 折返别院',
        bridgeNote: '斩杀黑水妖蛟领回重赏，中州坊间对你的金丹威名更添三分敬畏。',
        next: 'act4_hub',
      },
      {
        id: 'a4_comm_escort',
        label: '受中州三大家族重聘，护送迁矿灵车穿越荒岭商道',
        subtext: '耗时四载，赚取 380 灵石，具仙盟客卿、青岚商名或守住旧族家印者加酬至 460 灵石。',
        requirement: {
          maxUsesInAct: {
            key: 'commission',
            max: 2,
            reason: '九州灵潮低谷之下金丹大单已清，余下小活不值一哂',
          },
        },
        insightTags: ['380-460 灵石', '正道声望', '悬赏限2回'],
        effect: (s) => {
          const bonus =
            s.tags.includes('alliance_envoy') ||
            s.tags.includes('merchant_fame') ||
            Boolean(s.flags.kept_clan_seal);
          return {
            timeMonths: 48,
            spiritStones: bonus ? 460 : 380,
            mind: 6,
            renown: 8,
            righteous: 5,
            beatDelta: 1,
            trackActionKey: 'commission',
            setFlags: { a4_escort_bonus: bonus },
          };
        },
        outcome: [
          (s) =>
            s.flags.a4_escort_bonus
              ? s.flags.kept_clan_seal &&
                !s.tags.includes('alliance_envoy') &&
                !s.tags.includes('merchant_fame')
                ? '车队总管认出你腰间完好无损的旧族赤铜家印，神色立时添了三分敬意，沿途旧识关卡皆畅行无阻。货抵中州主城，三家家主亲手奉上四百六十块灵石与一匣陈茶。'
                : '沿途三道关卡见了你的名帖与金丹旗号，皆识趣放行。车队无一损伤驶入中州主城，三家家主亲手捧上四百六十块灵石外加一匣陈茶。'
              : '一路行过两处劫匪出没的荒谷，你以金丹灵压镇退两拨劫道散修，安稳护着十二辆玄铁矿车抵达中州。雇主痛快结清三百八十块灵石。',
        ],
        outcomeContinueLabel: '辞别家主 · 返回居所',
        bridgeNote: '护送迁矿灵车平安落地，既攒足灵石，也在中州世家间留下好名声。',
        next: 'act4_hub',
      },
      {
        id: 'a4_comm_bounty',
        label: '接下黑市匿名玄令，伏击一名霸占矿道的激进金丹执事',
        subtext: '耗时五载，报酬高达 540 灵石，出手狠辣，行事偏向铁血霸道。',
        requirement: {
          maxUsesInAct: {
            key: 'commission',
            max: 2,
            reason: '九州灵潮低谷之下金丹大单已清，余下小活不值一哂',
          },
        },
        insightTags: ['540 灵石', '修为大涨', '偏霸道', '悬赏限2回'],
        effect: {
          timeMonths: 60,
          spiritStones: 540,
          might: 10,
          renown: 6,
          righteous: -8,
          beatDelta: 1,
          trackActionKey: 'commission',
        },
        outcome: [
          '未发一言。荒山客栈截住私吞矿税的激进金丹执事、封死四方退路，三百回合恶斗削平半座山头后，你提着乾坤袋与腰牌赴暗巷交差，换回五百四十块灵石。',
          '黑市牙人递来灵石时双手微抖，看你的眼神既怕又敬。',
        ],
        outcomeContinueLabel: '拭净剑锋 · 返归别院',
        bridgeNote: '接黑市玄令击溃私吞矿税的执事换回五百余块灵石，威名震动暗巷。',
        next: 'act4_hub',
      },
      {
        id: 'hub4_wander',
        category: 'plan',
        label: '御剑巡游九州山河，体察灵潮世态、撞碰金丹奇遇',
        subtext: '金丹境至多巡游三回，每次历时六载，体察九州百态。',
        visible: (s) =>
          s.seenRandomEvents.filter((id) => id.startsWith('rand_act4_')).length < 5,
        requirement: {
          maxUsesInAct: {
            key: 'wander',
            max: 3,
            reason: '九州山河已巡行三回，星潮将变，宜速了大局筹备结婴',
          },
        },
        insightTags: ['九州金丹奇遇', '巡游限3回'],
        effect: {
          timeMonths: 72,
          might: 5,
          mind: 4,
          beatDelta: 1,
          trackActionKey: 'wander',
          setReturnSceneId: 'act4_hub',
        },
        next: '__RANDOM_ACT4__',
      },
      {
        id: 'a4_comm_back',
        label: '收起玉榜，折返别院',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 九州黑市秘拍 ====================
  act4_market: {
    id: 'act4_market',
    act: 'act4',
    title: '九州黑市秘拍',
    subtitle: '卷四 · 低潮竞价',
    location: '中州地下 · 沉渊拍卖殿',
    market: {
      venueName: '九州黑市秘拍 · 高阶灵材与结婴重宝',
      venueDesc:
        '灵潮步入谷底，上品灵材与古阵残件愈发紧俏。沉渊殿只认金丹威名与实实在在的筹码，可趁行市波动低买高卖金脉灵砂与凝神琥珀，或拍下护持元婴雷劫的稀世重宝。',
      goodsIds: [
        'golden_vein_sand',
        'soul_amber',
        'spirit_marrow_oil',
        'ancient_rubbing',
      ],
      relicOffers: ACT4_MARKET_RELICS,
    },
    paragraphs: [
      {
        when: () => true,
        text: '沉渊拍卖殿开凿在中州一条废矿深处，十二盏幽蓝兽油灯照着黑铁高台。在座宾客皆以斗笠或阵雾遮面，气息最弱也是筑基圆满，更有数道毫不掩饰的金丹威压彼此试探。',
        again: '沉渊拍卖殿兽油灯幽蓝如故，黑铁高台上又一轮竞价方起。',
      },
      {
        when: (s) => s.relics.includes('baibao_token'),
        text: (s) =>
          isXieHostile(s)
            ? '你亮出【百宝斋玄铁令】，玄字厢管事脸色一冷将牌子推回：“谢东家早把阁下名讳从暗账里勾了，今日竞拍一律照原价算。”'
            : '你亮出【百宝斋玄铁令】，侍者立刻引你入二层玄字暗厢。管事低声禀报，凭此令牌场中一切秘宝皆享折让一成半暗账优待。',
        again: (s) =>
          isXieHostile(s)
            ? '玄字厢管事推回你的【百宝斋玄铁令】：“谢东家已勾了阁下名讳，照原价算。”'
            : '侍者认得你的【百宝斋玄铁令】，引你入玄字暗厢，秘宝依例折让一成半。',
      },
      {
        when: (s) => Boolean(s.flags.act4_chamber_collapsed),
        text: '天机商行囤矿分号解散后，大批昔日被独揽的高阶丹材涌入坊市，丹药行情略见回落，唯有涉及上古星阵与渡劫保命的秘宝被各大宗老祖竞抢至高价。',
        again: '天机商行囤矿分号散后，丹药行情略见回落，渡劫保命的秘宝却被竞抢至高价。',
      },
    ],
    choices: [
      {
        id: 'a4_market_leave',
        label: '清点手中灵石与奇珍，起身离开沉渊拍卖殿',
        outcome: [
          (s) =>
            s.completedThreads.includes('thread_act4_war') ||
            isMajorArcMissed(s, 'act4', 'thread_act4_war')
              ? '拍卖槌落定，殿内灯火渐暗。你收妥新入手的灵材与筹码，借暗道步出废矿，夜风里仍飘着中州商局过后的清寒。'
              : '拍卖槌落定，殿内灯火渐暗。你收妥新入手的灵材与筹码，借暗道步出废矿，山风里已夹着中州商战将起的紧绷气息。',
        ],
        outcomeContinueLabel: '离开黑市 · 回到局中',
        bridgeNote: '自九州黑市秘拍归来，你对低潮物价走势与自身底牌更加心明眼亮。',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 大势一：绝渊秘窟 · 问星会四代星图录 ====================
  act4_arc_zhantian_1: {
    id: 'act4_arc_zhantian_1',
    act: 'act4',
    title: '绝渊星壁',
    subtitle: '阶段大势 · 问星会四代星图录（上）',
    location: '北麓断魂绝渊 · 地下观星窟',
    paragraphs: [
      '顺着密函所指的古老星记，你御剑潜入断魂绝渊三百丈深处。石壁湿滑生苔，穿过一道以星辉隐匿阵掩护的水帘，豁然现出一座开凿于绝壁腹中的宽阔观星石窟。',
      '三丈石壁刻满历代星象与名姓，按三千年间四代传灯世系分作四纪。初代七名金丹自长明元年灵潮初退后结社「问星会」，耗尽毕生收集飘落山河的灰白余烬，试绘《沧溟星海航路图》；二代接续其志，测出三千年灵潮盛衰律；三代寻获九座接引古阵旧址，却因天机商行激进执事觊觎星灰残笺而遭暗算分散。及至近两百余载，四代传人退守绝渊，经师徒接力，如今只剩顾苍松、陆七娘等末辈老人苦守此窟六十余载。三千年，四代观星，唯求迎回远行之人。',
      {
        when: (s) =>
          s.companions.shen_qingshuang.met && !isShenHostile(s),
        text: (s) =>
          hasShenLeftSect(s)
            ? '石窟第三盏长明灯下，一袭素衣静立如雪。沈清霜按你先前飞鹤约定的时辰提前半日抵此，指尖拂过石壁上几位曾游历问星的青云前辈名姓，声音低沉：“昔年在青云藏经阁翻旧档时便拼出过这处方位。原来三千年里，始终有人替远行前辈守着归路。”'
            : '石窟第三盏长明灯下，一袭白衣静立如雪。沈清霜按你先前飞鹤约定的时辰提前半日抵此，指尖拂过石壁上几位曾游历问星的青云前辈名姓，声音低沉：“我翻遍青云藏经阁旧档才拼出这处方位。原来三千年里，始终有人替远行前辈守着归路。”',
      },
      {
        when: (s) =>
          s.companions.shen_qingshuang.met && isShenHostile(s),
        text: (s) =>
          isShenBetrayedPrisonBreak(s)
            ? '剑气骤劈水帘！一袭染尘素衣踏水而入，沈清霜腕间犹留旧年被云岭守旧派羁押时的寒痕——昔年飞升崖遭你出卖后，她被贬思过崖看押，近岁破禁脱身，一路循迹孤身截杀至此。霜锋遥指你眉心：“飞升崖的旧账未清，你竟敢再来染指问星会遗物？今日休想活着带走半件！”'
            : s.companions.shen_qingshuang.stance === 'estranged' &&
              !hasShenLeftSect(s) &&
              !s.flags.fought_shen_at_vault
            ? '剑气骤劈水帘！沈清霜一袭白袍踏水而入，身后跟着两名剑阁金丹执事，霜剑遥指你眉心：“果真是你。问星会星图与古印关乎九州安危，绝不能落入私心之手，交出来。”寒芒抵喉。“随我回山。”'
            : '你正读到第四代遗刻，窟口水帘忽被一道森冷剑气劈开。沈清霜独自提剑步入廊影，霜锋遥指你眉心：“旧账未清，你又盯上问星会遗物？今日别想轻易把内窟重宝带走。”',
      },
      {
        when: (s) => !s.companions.shen_qingshuang.met,
        text: '石柱后缓步转出两名鬓发如霜的老修士。断去两指的顾苍松手托裂纹阵盘，身旁老妇陆七娘袖藏寒针，二人齐齐将你锁在阵眼之中：“来者报上名号！你是天机商行派来抢星灰的探子，还是真懂三千年星海潮汐的明眼人？”',
      },
      {
        when: (s) => s.companions.shen_qingshuang.met,
        text: (s) =>
          isShenHostile(s)
            ? '石柱阴影里同时转出两名鬓发如霜的守窟残老——断去两指的顾苍松手托裂纹阵盘，身旁老妇陆七娘袖藏寒针，正冷眼审视闯入窟中的你们二人。'
            : '石柱阴影里随即缓步转出两名鬓发如霜的守窟残老。断去两指的顾苍松手托裂纹阵盘，身旁老妇陆七娘袖藏寒针，沉声审视着你与沈清霜：“既有青云剑意引路，便说说你们手里握着几分实据，莫要拿空话哄老朽。”',
      },
    ],
    choices: [
      {
        id: 'zt1_read_oath',
        label: '细读四代星刻，亮明你掌握的天门与星灰铁证以求坦诚相见',
        subtext: '以真诚与见识打动守窟老人，开启内窟观星铁坛。',
        insightTags: ['得秘闻【问星会四代星图录】', '心境与正道声望'],
        effect: (s) => {
          const hasDust = s.relics.includes('heaven_dust_shard');
          return {
            mind: hasDust ? 16 : 10,
            renown: hasDust ? 14 : 8,
            righteous: 6,
            addTruthClues: ['clue_zhantian_remnant'],
            setFlags: {
              act4_zhantian_step1: true,
              zt1_used_dust_shard: hasDust,
            },
            companionUpdates:
              s.companions.shen_qingshuang.met && !isShenHostile(s)
                ? {
                    shen_qingshuang: {
                      markSeen: true,
                      affectionDelta: 10,
                      chronicle: '与你同入断魂绝渊拜读四代问星遗录，彼此重开归航星路之心愈发坚定。',
                    },
                  }
                : undefined,
            logSummary: '深入断魂绝渊，亲眼得见【问星会四代星图录】。',
          };
        },
        outcome: [
          (s) => {
            const proofs: string[] = [];
            if (s.truthClues.includes('clue_stele_gap')) proofs.push('飞升碑三千年无归记');
            if (s.truthClues.includes('clue_vein_drain')) proofs.push('灵矿虚报总账');
            if (s.truthClues.includes('clue_blood_pill_dust')) proofs.push('速成丹里的星灰余韵');
            if (s.truthClues.includes('clue_tianji_portal')) proofs.push('青州暗港沾着星图残角的玉佩');
            if (s.flags.zt1_used_dust_shard) {
              return `你抬手亮出【九霄落灰玉片】，并将${proofs.length > 0 ? proofs.join('、') : '沿途目睹的灵潮异象'}一并摊开。断指老修顾苍松瞥见玉片上那几笔烧焦的古墨残韵，手中阵盘骤然一颤，失声叹道：“真是穿过高天罡风的星灰残笺！看来你并非道听途说之辈。”`;
            }
            if (proofs.length > 0) {
              return `你按次序道出${proofs.join('、')}等桩桩实据，声震石壁。守在暗处的断指老修顾苍松听罢，手中阵盘微微发颤，良久长叹一声收起戒备。`;
            }
            return '你把亲历的灵潮低谷与星灰异闻逐一摊开。不藏半句虚言。暗处那名断指老修顾苍松盯着你看了足足十息，终究缓缓放下手中阵盘，长叹一声收了满室戒备。';
          },
          (s) =>
            s.companions.shen_qingshuang.met && isShenHostile(s)
              ? '窟口的沈清霜听见你道出的桩桩铁证，剑锋停顿了一瞬。顾苍松趁机启动水帘隔阵将外廊暂阻，低声急催你速入内窟铁坛决断遗宝归属。'
              : '陆七娘抹去眼角浑浊泪意，亲手推开石墙后的暗门：“四代前辈退守绝渊，师徒数辈接力测绘星图近三百载，轮到老身与苍松也已苦守六十余载，总算等来一位金丹明眼人。请随我进内窟，看看历代前辈拼死护下的最后家底。”',
        ],
        outcomeContinueLabel: '踏入内窟 · 直面问星铁坛',
        next: 'act4_arc_zhantian_2',
      },
      {
        id: 'zt1_probe_array',
        label: '不动声色听完四代往事，暗中记清石窟禁制与秘宝藏位',
        subtext: '冷静审度局势，无论稍后结盟还是夺宝都占得先机。',
        insightTags: ['得秘闻【问星会四代星图录】', '修为与城府'],
        effect: {
          might: 8,
          mind: 6,
          renown: 4,
          addTruthClues: ['clue_zhantian_remnant'],
          setFlags: { act4_zhantian_step1: true, act4_zhantian_mapped: true },
          logSummary: '于断魂绝渊记下【问星会四代星图录】与石窟禁制薄弱处。',
        },
        outcome: [
          '你一面顺着守窟老人的问话展示金丹修为与星象见识，一面以灵识细细丈量整座地窟的灵流走向。三处阵眼的死穴与内窟锁机很快在你心底勾勒分明。',
          (s) =>
            s.companions.shen_qingshuang.met && isShenHostile(s)
              ? '窟外沈清霜剑气一闪欲要截拦，顾苍松却借水帘地脉禁制暂阻外廊，低声急催你穿过狭长甬道，走向封存遗宝的内窟铁坛。'
              : '顾苍松虽觉你神色过分冷静，终究架不住寿元将尽、后继无人，只得引你穿过狭长甬道，走向封存遗宝的内窟铁坛。',
        ],
        outcomeContinueLabel: '步入内窟 · 权衡筹码',
        next: 'act4_arc_zhantian_2',
      },
      {
        id: 'zt1_clash_shen',
        label: '正面硬撼沈清霜的霜寒剑气，逼退阻截后再入内窟',
        visible: (s) =>
          s.companions.shen_qingshuang.met && isShenHostile(s),
        subtext: '昔日陌路，今朝以金丹剑锋分高下。',
        insightTags: ['沈清霜敌对交锋', '得秘闻【问星会四代星图录】', '修为大涨'],
        effect: (s) => ({
          might: 12,
          renown: 10,
          righteous: -4,
          addTruthClues: ['clue_zhantian_remnant'],
          setFlags: { act4_zhantian_step1: true },
          companionUpdates: {
            shen_qingshuang: {
              markSeen: true,
              affectionDelta: -8,
              setStance:
                s.companions.shen_qingshuang.stance === 'estranged'
                  ? 'estranged'
                  : 'rival',
              chronicle: '断魂绝渊外廊与你金丹交锋，剑气崩碎水帘，旧怨愈深。',
            },
          },
          logSummary: '于断魂绝渊外击退沈清霜阻截，强入内窟并阅尽【问星会四代星图录】。',
        }),
        outcome: [
          (s) =>
            s.companions.shen_qingshuang.stance === 'estranged' &&
            !hasShenLeftSect(s) &&
            !isShenBetrayedPrisonBreak(s) &&
            !s.flags.fought_shen_at_vault
              ? '霜蓝与赤金两道金丹剑气在石廊轰然相撞，碎石如雨崩落。你横剑震开两名青云执事的合击阵势，又硬接沈清霜三记冰霜绝剑，借反震之力破入内窟石门。'
              : '霜蓝与赤金两道金丹剑气在石廊轰然相撞，碎石如雨崩落。你在狭廊中硬接沈清霜三记冰霜绝剑，剑脊擦出满廊寒火，趁势震退她半步破入内窟石门。',
          '沈清霜稳住身形，冷冷盯着合拢的玄铁重门，旋即掠进下一重暗道。内窟之中，顾苍松与陆七娘已紧张地守在铁坛前。',
        ],
        outcomeContinueLabel: '直抵内窟 · 决断遗宝',
        next: 'act4_arc_zhantian_2',
      },
    ],
  },

  act4_arc_zhantian_2: {
    id: 'act4_arc_zhantian_2',
    act: 'act4',
    title: '第五代之约',
    subtitle: '阶段大势 · 问星会四代星图录（终章）',
    location: '断魂绝渊 · 观星铁坛内窟',
    checkpoint: true,
    checkpointLabel: '卷四 · 问星铁坛抉择',
    paragraphs: [
      (s) => {
        const sealDesc = s.relics.includes('broken_sky_seal')
          ? '半枚可与你怀中【天门星枢残印】相合的青铜阵核'
          : '半方沉如山岳的【天门星枢残印】';
        const swordDesc = s.relics.includes('severing_sword_embryo')
          ? '一座足以共鸣淬炼你随身剑胚的太古星剑残阵'
          : '一柄尚未刻铭却清越寒冽的【长明古剑胚】';
        return `内窟中央立着一座玄铁观星坛，坛上静静陈列着三件用命守下来的遗物：${sealDesc}、${swordDesc}，还有一卷标出九州十七处观星暗驿及九座接引古阵的皮纸星图。`;
      },
      '星图边缘以朱砂密注着四代前辈推演出的星海潮汐律：古天门本连通浩瀚「沧溟星海」，九州灵潮以三千年为一盛衰周期；长明元年后灵潮步入漫长低谷，故门扉灵力只够单向远赴而无力维系逆航归程。如今低谷将尽，只要汇集九州九座接引古阵之力与化神道果，便有望重燃归航古阵、迎三千年远行前辈归来！',
      '顾苍松剧烈咳嗽了两声，指节发白地扶着坛沿：“前三代人或是寿尽于观星台，或是遭贪婪商徒暗算失散，轮到我们第四代末辈只剩残老枯守六十余载。如今你站在坛前，我只问一句，你打算拿这些东西做什么？”',
      {
        when: (s) => Boolean(s.flags.act4_zhantian_mapped),
        text: '你方才沿途默记下的三处阵眼死穴此刻尽收眼底，连铁坛底座暗藏的锁机位置也无所遁形，无论结盟还是强夺皆已占得先机。',
      },
      {
        when: (s) =>
          s.companions.shen_qingshuang.met &&
          s.companions.shen_qingshuang.stance !== 'estranged' &&
          s.companions.shen_qingshuang.stance !== 'rival',
        text: (s) =>
          hasShenLeftSect(s)
            ? '早已离宗自立的沈清霜按剑立于铁坛旁，素白衣袂沾着绝渊湿雾，神色前所未有地笃定：“仙盟守旧派仍执意封脉藏史，不敢直面星海潮汐。你若愿立第五代问星同盟，我的剑便为你守住后背。”'
            : '费尽周折避开守旧长老耳目赶来的沈清霜按住腰间剑柄，抬眸看你，神色前所未有地笃定：“云岭仙盟守旧派仍执意封锁天门旧档。今日我愿暂卸首座俗务——你若愿立第五代问星同盟，我的剑便为你守住后背。”',
      },
      {
        when: (s) =>
          s.companions.shen_qingshuang.met &&
          (s.companions.shen_qingshuang.stance === 'estranged' ||
            s.companions.shen_qingshuang.stance === 'rival'),
        text: '石门轰然洞开，沈清霜孤身步入内窟，霜剑滴着水珠。她扫过墙上四代观星先辈的名字，嗓音绷紧：“星枢残印与古剑胚关乎九州归航大计，若你拿它们去逐私欲、称霸主，九州只会再陷战乱。今日我绝不退让。”',
      },
    ],
    choices: [
      {
        id: 'zt2_rebuild_alliance',
        label: (s) =>
          s.tags.includes('alliance_envoy') && !s.tags.includes('sect_rebel')
            ? '当场交还【仙盟客卿】玄印以明立场，立誓重建第五代「问星同盟」'
            : '以金丹道心立誓，重建第五代「问星同盟」，堂堂正正承接星图与遗宝',
        subtext: (s) =>
          s.tags.includes('alliance_envoy') && !s.tags.includes('sect_rebel')
            ? '【立场嫌隙】你曾受封仙盟客卿，须携至少 4 卷星海秘闻并当场卸下客卿印，方能换取守窟老人信任！'
            : s.companions.shen_qingshuang.met &&
              s.companions.shen_qingshuang.stance !== 'estranged' &&
              s.companions.shen_qingshuang.stance !== 'rival'
            ? '继承四代观星遗志，凝聚九州拓荒同道，与沈清霜立下同盟重誓。'
            : '继承四代观星遗志，收拢九州十七处观星暗驿与坛上古阵遗宝。',
        requirement: {
          custom: (s) => {
            if (s.tags.includes('alliance_envoy') && !s.tags.includes('sect_rebel')) {
              if (s.truthClues.length < 4) {
                return {
                  ok: false,
                  reason: `身佩【仙盟客卿】印遭守窟老人顾忌，须至少手握 4 卷星海秘闻（当前 ${s.truthClues.length}）方可明志`,
                };
              }
            }
            if (s.tags.includes('demonic_sovereign') && s.alignment.righteous <= -30) {
              return {
                ok: false,
                reason: '行事过于霸道凌厉（正气≤-30），四代问星老人绝不肯将星图托付独夫',
              };
            }
            return { ok: true };
          },
        },
        insightTags: (s) => [
          '得命格【问星同盟】',
          ...(s.tags.includes('alliance_envoy') && !s.tags.includes('sect_rebel')
            ? ['须卸下【仙盟客卿】印']
            : []),
          '承接星枢残印与古剑胚',
        ],
        effect: (s) => {
          const hadSeal = s.relics.includes('broken_sky_seal');
          const hadSword = s.relics.includes('severing_sword_embryo');
          const relicsToAdd: string[] = [];
          if (!hadSeal) relicsToAdd.push('broken_sky_seal');
          if (!hadSword) relicsToAdd.push('severing_sword_embryo');
          const isShenAlly =
            s.companions.shen_qingshuang.met &&
            s.companions.shen_qingshuang.stance !== 'estranged' &&
            s.companions.shen_qingshuang.stance !== 'rival';
          const mappedBonus = s.flags.act4_zhantian_mapped ? 5 : 0;
          const brokeEnvoy =
            s.tags.includes('alliance_envoy') && !s.tags.includes('sect_rebel');
          return {
            might: (hadSword ? 8 : 0) + (hadSeal ? 12 : 0) + mappedBonus,
            mind: (hadSeal ? 26 : 14) + mappedBonus,
            renown: 18,
            righteous: 14,
            beatDelta: 1,
            addTags: brokeEnvoy ? ['sky_slayer_ally', 'sect_rebel'] : ['sky_slayer_ally'],
            removeTags: brokeEnvoy ? ['alliance_envoy'] : undefined,
            addRelics: relicsToAdd.length > 0 ? relicsToAdd : undefined,
            completeThreads: ['thread_act4_zhantian'],
            setFlags: {
              act4_zhantian_rebuilt: true,
              zt2_had_sword: hadSword,
              zt2_had_seal: hadSeal,
              zt2_shen_was_ally: isShenAlly,
              ...(isShenAlly ? { shen_left_sect: true } : {}),
            },
            companionUpdates: isShenAlly
              ? {
                  shen_qingshuang: {
                    markSeen: true,
                    affectionDelta: 16,
                    setStance:
                      s.companions.shen_qingshuang.affection + 16 >= 75
                        ? 'bonded'
                        : 'confidant',
                    setStage: 4,
                    chronicle:
                      s.tags.includes('sect_rebel') || hasShenLeftSect(s)
                        ? '断魂绝渊铁坛前与你共立第五代问星同盟，誓以霜剑共开归航星路。'
                        : '断魂绝渊铁坛前暂卸青云俗务，与你共立第五代问星同盟，以剑相托。',
                  },
                }
              : s.companions.shen_qingshuang.met
              ? {
                  shen_qingshuang: {
                    markSeen: true,
                    affectionDelta: 6,
                    chronicle: '见你立誓承接问星遗志而非逐私，霜剑终究慢了一寸，转身隐入绝渊雾色。',
                  },
                }
              : undefined,
            logSummary: brokeEnvoy
              ? '于断魂绝渊卸下仙盟客卿印，重建第五代问星同盟，承接星枢遗宝。'
              : '于断魂绝渊重建第五代问星同盟，承接古阵遗宝与四代观星暗驿。',
          };
        },
        outcome: [
          (s) => {
            const giftPhrase =
              s.flags.zt2_had_seal && s.flags.zt2_had_sword
                ? '那半枚相合的青铜阵核、古阵淬锋之法与九州九阵星图'
                : s.flags.zt2_had_seal
                ? '那半枚相合的青铜阵核、【长明古剑胚】与九州九阵星图'
                : s.flags.zt2_had_sword
                ? '【天门星枢残印】与九州九阵星图'
                : '【天门星枢残印】【长明古剑胚】与九州九阵星图';
            return s.flags.zt2_had_sword
              ? `你起誓落印，一缕淡金丹芒映亮铁坛。四代星壁如感旧志，坛上古阵与你佩携的【长明古剑胚】同声清鸣，积年寒锈寸寸剥落，剑芒越发凛冽。顾苍松与陆七娘相视而笑，双双敛衽郑重奉上${giftPhrase}。`
              : `你起誓落印，一缕淡金丹芒映亮铁坛。四代星壁如感旧志，整座幽窟骤起苍茫剑鸣，经久不绝。顾苍松与陆七娘相视而笑，双双敛衽郑重奉上${giftPhrase}。`;
          },
          (s) =>
            s.flags.zt2_shen_was_ally
              ? '沈清霜并肩立于坛侧，腰间霜剑自出鞘三寸，与古剑胚遥遥相和。她侧首望你，数十载清冷眸色忽融出一星极亮锋芒：“自此以往，漫漫星海归途，问星一脉犹有你我二剑同行。”'
              : s.companions.shen_qingshuang.met
              ? '挡于窟口的沈清霜凝视坛上星誓，握剑指节微微泛白，良久方缓步还剑入鞘：“且记今日之誓。他年你若负了九州苍生，我这柄霜剑，仍必拦你前路。”言罢拂袖掠出绝渊，没入苍雾。'
              : '陆七娘起身肃容道：“九州十七处观星暗驿已尽传密令，唯君马首是瞻。待你成婴入中州，天下志在星海的同道便不再如昔年萍散，自此可成合纵之势。”',
        ],
        outcomeContinueLabel: '怀揣同盟重托 · 离开绝渊',
        bridgeNote: '你重建第五代问星同盟，九州十七处观星暗驿已悄然归于麾下。',
        next: 'act4_hub',
      },
      {
        id: 'zt2_seize_hegemony',
        label: '以金丹威压震服守窟老人，强夺坛上星枢遗藏与暗驿账库，唯我独尊',
        subtext: (s) =>
          s.companions.shen_qingshuang.met
            ? s.companions.shen_qingshuang.stance === 'estranged'
              ? '以铁血霸道独揽全部遗产，此举必令正气大损，与沈清霜的仇怨也将更深。'
              : '以铁血霸道独揽全部遗产，此举必令正气大损，并与沈清霜彻底决裂。'
            : '不愿被四代旧规捆住手脚，以铁血霸道独揽全部遗产。',
        insightTags: (s) => [
          '得命格【玄渊霸主】',
          '得星枢残印与灵石',
          '修为暴涨',
          ...(s.companions.shen_qingshuang.met
            ? [
                s.companions.shen_qingshuang.stance === 'estranged'
                  ? '与沈清霜仇怨更深'
                  : '与沈清霜决裂',
              ]
            : []),
        ],
        effect: (s) => {
          const hadSeal = s.relics.includes('broken_sky_seal');
          const mappedBonus = s.flags.act4_zhantian_mapped ? 60 : 0;
          const alreadyEstranged = s.companions.shen_qingshuang.stance === 'estranged';
          return {
            might: hadSeal ? 28 : 20,
            spiritStones: (hadSeal ? 560 : 260) + mappedBonus,
            renown: 10,
            righteous: s.alignment.righteous > 10 ? -40 : -22,
            beatDelta: 1,
            addTags: ['demonic_sovereign'],
            addRelics: hadSeal ? undefined : ['broken_sky_seal'],
            completeThreads: ['thread_act4_zhantian'],
            setFlags: {
              act4_zhantian_seized: true,
              zt2_had_seal: hadSeal,
            },
            companionUpdates: s.companions.shen_qingshuang.met
              ? {
                  shen_qingshuang: {
                    markSeen: true,
                    affectionDelta: -28,
                    setStance: 'estranged',
                    chronicle: alreadyEstranged
                      ? '绝渊内窟再度狭路相逢，见你强夺问星遗宝、威逼残老，她拔剑相向后新仇更添旧恨。'
                      : '见你强夺问星遗宝、威逼残老，她拔剑相向后彻底与你割袍断义。',
                  },
                }
              : undefined,
            logSummary: '于绝渊内窟强夺星枢遗藏与历代暗库，立下铁腕霸业。',
          };
        },
        outcome: [
          (s) =>
            s.flags.zt2_had_seal
              ? `“四代人空守星图守了三千年，如今还想拿空话套住我？”你袖袍一卷，霸道金丹威压瞬间碾碎顾苍松的护身阵盘，将坛上残核嵌入怀中原有的星枢残印，顺手把暗格里折合${s.flags.act4_zhantian_mapped ? '六百二十' : '五百六十'}灵石的上品灵晶席卷一空。`
              : `“四代人空守星图守了三千年，如今还想拿空话套住我？”你袖袍一卷，霸道金丹威压瞬间碾碎顾苍松的护身阵盘，将【天门星枢残印】连同坛下暗格里折合${s.flags.act4_zhantian_mapped ? '三百二十' : '二百六十'}灵石的上品灵晶尽数收入囊中。`,
          (s) =>
            s.companions.shen_qingshuang.met
              ? '沈清霜怒极出剑，漫天霜华在你身前炸开，却被你借星枢残印余威生生震退三丈。她抹去唇角血迹，目光冷得像绝壁玄冰：“{{name}}，你与那些巧取豪夺之辈已无区别。他日再见，剑下见真章。”'
              : '顾苍松跌坐在冰冷石阶上，惨笑一声闭上了眼睛。你未再多留片刻，提着沉甸甸的古印与星图，大步踏出绝渊。',
        ],
        outcomeContinueLabel: '携霸业秘宝 · 扬长而去',
        bridgeNote: '你以铁腕夺走绝渊星枢遗藏与暗库，玄渊霸威自北麓一路传遍九州。',
        next: 'act4_hub',
      },
      {
        id: 'zt2_broker_xie',
        label: '与守窟老人签下秘契，将观星暗驿星图抄送谢无咎，以九州商网滋养问星火种',
        visible: (s) =>
          s.companions.xie_wujiu.met && !isXieHostile(s),
        subtext: '用百宝斋的财力盘活死局，兼收星枢遗藏与丰厚分红。',
        insightTags: (s) => [
          s.relics.includes('broken_sky_seal') ? '阵核易石六百' : '得星枢残印 · 300 灵石',
          '谢无咎大幅好感',
          '心境与入世',
        ],
        effect: (s) => {
          const hadSeal = s.relics.includes('broken_sky_seal');
          const payout = hadSeal ? 600 : 300;
          const isShenAlly = s.companions.shen_qingshuang.met && !isShenHostile(s);
          return {
            spiritStones: payout,
            mind: 14,
            worldly: 10,
            renown: 12,
            beatDelta: 1,
            addRelics: hadSeal ? undefined : ['broken_sky_seal'],
            completeThreads: ['thread_act4_zhantian'],
            setFlags: {
              act4_zhantian_brokered: true,
              zt2_broker_amount: payout,
              zt2_broker_with_shen: isShenAlly,
            },
            companionUpdates: {
              xie_wujiu: {
                meet: true,
                markSeen: true,
                affectionDelta: 16,
                chronicle: `你将问星会十七处观星暗驿与百宝商路对接，他拍案称绝，慨然分红${payout === 600 ? '六百' : '三百'}灵石。`,
              },
              ...(isShenAlly
                ? {
                    shen_qingshuang: {
                      markSeen: true,
                      affectionDelta: 6,
                      chronicle: '虽不喜商贾算计，却也承认借商路供养观星暗驿远比孤守绝渊高明。',
                    },
                  }
                : {}),
            },
            logSummary: '促成问星会暗驿与百宝商路合流，执掌天门星枢遗藏。',
          };
        },
        outcome: [
          '“前几代人缺灵石缺丹药，连条稳妥的补给线都留不下来。”你摊开账理，提议把十七处观星暗驿并入百宝斋的商贸转运网，由谢无咎供药供石，问星残部握紧星图与线报。顾苍松思索良久，终究点头签下盟契。',
          (s) => {
            const payout = s.flags.zt2_broker_amount === 600 ? '六百' : '三百';
            if (s.flags.zt2_broker_with_shen) {
              return `三日后暗驿验契，同来的沈清霜按着剑柄眉峰微蹙：“把问星暗驿交给商贾，靠得住吗？”谢无咎合起抄本，拨出折合${payout}灵石的上品灵晶推到案前，摇扇笑答：“沈姑娘放心，这笔星港远账我谢无咎比谁都怕赔本。往后问星会再不会困死在山沟里。”沈清霜默然片刻，终究微微颔首。`;
            }
            const shenHostileNote =
              s.companions.shen_qingshuang.met && isShenHostile(s)
                ? '离开绝渊前，挡在窟口的沈清霜听清你签下的是供养观星残部之契而非独吞霸约，冷眸微动，终未出剑便转身没入苍雾。'
                : '';
            return `${shenHostileNote}三日后，谢无咎亲自在暗驿验过抄本，摇着折扇笑得眉眼舒展，当场拨出折合${payout}灵石的上品灵晶作你的暗股红利：“这笔买卖做得太漂亮。往后问星会再不会困死在山沟里了。”`;
          },
        ],
        outcomeContinueLabel: '收妥暗契 · 返回别院',
        bridgeNote: '问星会暗驿已接上百宝商路，你手握星枢遗藏，筹码陡增。',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 大势二：古潭重塑 · 苍溟复生 ====================
  act4_arc_cangming_rebirth: {
    id: 'act4_arc_cangming_rebirth',
    act: 'act4',
    title: '古潭塑骨',
    subtitle: '阶段大势 · 苍溟复生',
    location: '寒渊古潭 · 紫雷雨夜',
    paragraphs: [
      '豆大的冷雨砸在寒渊古潭黑沉沉的水面上，激起千层白雾。穹顶雷云压得极低，紫电在云腹间游走，正是六十年一遇的阴阳雷潮。',
      '潭心清脆一裂。蛛网般的缝隙顺着【焦黑断玉】蔓延开来，一缕玄青古袍剑魂踏水而出，眉骨犹留三千年前强撑归航古阵时被高空罡风灼下的焦疤。雷云压顶。苍溟回身看你，敛尽平日嗤笑：',
      '“断玉撑不过这个甲子了。今晚借寒潭阴气与天雷阳火重凝肉身，我便能再执真剑踏足九州、亲手补齐三千年前那座未竟的归航古阵。错过此夜，这缕残识便会随雨散尽。{{name}}，把三千年前的老怪放回人世，你敢不敢？”',
    ],
    choices: [
      {
        id: 'cm_rebirth_wood',
        label: '祭出【千年养魂木】投入潭心，引紫雷淬木化骨、替苍溟重塑真身',
        visible: (s) => s.relics.includes('soul_nourishing_wood'),
        subtext: (s) =>
          s.companions.cang_ming.affection >= 35
            ? '彼此羁绊深厚，养魂木必能助其安稳复生，成为你生死相托的剑尊盟友。'
            : s.companions.cang_ming.affection >= 10
            ? '养魂木足以成躯，只是昔日互信尚浅，剑尊复生刹那恐生夺权之试探！'
            : '昔日猜忌积怨极深，一旦放其重凝真身，恐怕即刻拔剑反目！',
        insightTags: ['消耗【千年养魂木】', '得命格【古剑重塑】', '修为暴涨'],
        effect: (s) => {
          const aff = s.companions.cang_ming.affection;
          const trusted = aff >= 35;
          const hostile = aff < 10;
          const rebirthMode = trusted ? 'trusted' : hostile ? 'hostile' : 'tested';
          return {
            removeRelics: ['soul_nourishing_wood', 'charred_jade_relic'],
            might: trusted ? 24 : hostile ? 18 : 20,
            mind: trusted ? 12 : 16,
            renown: trusted ? 14 : 10,
            addTags: ['cangming_reborn'],
            completeThreads: ['thread_act4_rebirth'],
            setFlags: {
              act4_cangming_reborn: true,
              cangming_sealed: false,
              act4_cangming_sealed: false,
              cm_rebirth_mode: rebirthMode,
            },
            companionUpdates: {
              cang_ming: {
                markSeen: true,
                affectionDelta: trusted ? 24 : hostile ? -12 : 12,
                setStance: trusted ? 'bonded' : hostile ? 'rival' : 'confidant',
                setStage: 4,
                chronicle: trusted
                  ? '寒渊雷夜，你以千年养魂木替他重凝真身。三千年前留守下界的古剑尊再度踏足人间，立誓与你并肩共启天门归航星路。'
                  : hostile
                  ? '借养魂木重凝真身那夜，旧怨尽数翻涌，他反手挥出一记冷剑震碎石岸，拂袖远去誓于天门之下清算前账。'
                  : '养魂木塑躯成型的刹那，他曾以剑念袭入你识海欲夺主导，却被你金丹道心迎面劈碎。败后他大笑服输，自此以平辈之礼相待。',
              },
            },
            logSummary: hostile
              ? '以【千年养魂木】替苍溟重塑真身，积怨爆发下古剑尊拔剑反目远走。'
              : '于寒渊古潭以【千年养魂木】助苍溟重塑真身，古剑尊再临九州。',
          };
        },
        outcome: [
          '【千年养魂木】沉潭。九道紫雷轰然劈落！雷火寒水绞成巨茧，断玉化青烟尽融木心。三个时辰后，雷云尽散。黑水自分，玄青古袍的修长身影踏岸而出，每落一步，潭畔碎石便齐齐轻鸣。',
          (s) =>
            s.flags.cm_rebirth_mode === 'trusted'
              ? '苍溟低头看着生出温热脉搏的双手。许久无言。他抬眼与你平视，郑重抱拳：“三千年前没人替我收尸，三千年后倒叫你拉回阳间。命归我自持。剑永不背你。”'
              : s.flags.cm_rebirth_mode === 'hostile'
              ? '苍溟刚站稳脚跟，并指便朝你斩出一道割裂雨幕的青色剑罡！你仓促横剑格挡，右臂发麻、掌心震裂退开七步。他甩了甩新生的指骨，眼底寒意彻骨：“你一路防贼似的压我算计我，这具身子就算抵消早年指点之恩。从此两不相欠，待天门将开那夜，再看看谁的剑更硬！”话音未落，青影已化剑虹没入夜雨。'
              : '刚踏上湿滑石岸，苍溟眼底骤现千年未磨的锋芒，一缕凌厉剑念如雷刺入你识海，企图反客为主压服你的神魂！生死瞬息，你金丹道心轰然绽光，反手将那道剑影寸寸碾碎。苍溟闷哼退后半步，擦去唇边新血，忽地仰天大笑：“好硬的骨头！难怪能活到金丹！罢，从今往后本座认你作平辈道友，再不耍花招。”',
        ],
        outcomeContinueLabel: (s) =>
          s.flags.cm_rebirth_mode === 'hostile'
            ? '拭去掌心血痕 · 独自离潭'
            : '与复生剑尊并肩离潭',
        bridgeNote: (s) =>
          s.flags.cm_rebirth_mode === 'trusted'
            ? '寒渊雷夜过后，苍溟已重获真身，那柄太古玄剑自此与你并肩共指九霄。'
            : s.flags.cm_rebirth_mode === 'hostile'
            ? '苍溟借养魂木重凝真身，却因旧怨拔剑反目远遁，天门之下必有一战。'
            : '寒渊雷夜过后，苍溟重获真身并以平辈相交，九州暗局陡添一柄凌厉剑锋。',
        next: 'act4_hub',
      },
      {
        id: 'cm_rebirth_essence',
        label: '无养魂木可依，豪掷四百五十灵石布阵，再耗五载金丹元气替他硬凝真躯',
        visible: (s) => !s.relics.includes('soul_nourishing_wood'),
        requirement: {
          minSpiritStones: 450,
          lockReason: '需灵石 450 以购凝魂灵材布阵',
        },
        subtext: '代价极重，但足以令这位傲骨剑尊铭记终生。',
        insightTags: ['耗 450 灵石与五载元气', '得命格【古剑重塑】', '苍溟至深羁绊'],
        effect: {
          timeMonths: 60,
          spiritStones: -450,
          removeRelics: ['charred_jade_relic'],
          might: 20,
          mind: 12,
          renown: 12,
          addTags: ['cangming_reborn'],
          completeThreads: ['thread_act4_rebirth'],
          setFlags: { act4_cangming_reborn: true },
          notice: '耗去四百五十灵石与五载金丹元气，终替苍溟重凝真躯。',
          companionUpdates: {
            cang_ming: {
              markSeen: true,
              affectionDelta: 28,
              setStance: 'bonded',
              setStage: 4,
              chronicle: '你无养魂木仍不惜散尽重金、剖出五载金丹元气替他强凝肉身，千年傲魂自此倾心相付。',
            },
          },
          logSummary: '掷重金并耗五载金丹元气，于寒渊古潭替苍溟硬凝真身。',
        },
        outcome: [
          '折合四百五十灵石的上品灵晶在潭畔碎成灵雾，你咬破舌尖，引出一缕精纯金丹本源化作金线，硬生生在狂暴天雷里替那缕残魂缝合筋骨！雷鸣彻夜不绝，你数度气血翻涌几乎昏厥，仍死死钉在阵眼未退半步。',
          '黎明破晓时，苍溟一身玄青古袍踏水而出，伸手一把拉住摇摇欲坠的你。他盯着你苍白的脸色，向来毒舌的剑尊难得没哼出嘲讽，只沉声甩下一句：“别真把自己耗废在半路上，省得外头宵小上门渔利。这五年，你的山门本座替你盯着。”',
        ],
        outcomeContinueLabel: '休养五载元气 · 重回局中',
        bridgeNote: '你付出五载元气与重金助苍溟复生，这位太古剑尊自此视你如生死同袍。',
        next: 'act4_hub',
      },
      {
        id: 'cm_seal_jade',
        label: '拒绝放虎归山，趁雷劫未落以金丹剑印将其更深地镇封回残玉',
        subtext: '绝不赌一名三千年前老怪的人性，求绝对稳妥，心境粹然。',
        insightTags: ['零花费', '心境大涨', '永封断玉绝交'],
        effect: {
          mind: 20,
          might: 8,
          righteous: -4,
          removeTags: ['cangming_reborn'],
          completeThreads: ['thread_act4_rebirth'],
          setFlags: {
            act4_cangming_sealed: true,
            cangming_sealed: true,
            act4_cangming_reborn: false,
          },
          companionUpdates: {
            cang_ming: {
              markSeen: true,
              affectionDelta: -40,
              setStance: 'estranged',
              chronicle: '寒渊雷夜你拒绝替他塑骨，反以金丹重印将其彻底永封于残玉深处，昔日情分一夜成灰。',
            },
          },
          logSummary: '寒渊古潭之夜断然拒绝对苍溟塑躯，以金丹剑印将其永封断玉。',
        },
        outcome: [
          '天雷将落未落之际，你骤然变诀！十二道金丹禁印凌空落下，死死扼住刚凝出半个肩头的青影，将其连同潭心残魂一寸寸压回裂痕遍布的断玉之中。',
          '“好，好一个心狠手辣的小辈！”苍溟的冷笑在封印合拢前一息炸响耳畔，“你怕我夺你造化，便干脆把我永世关进黑匣！行，本座就在玉里等着看你独自去撞那扇天门！”雨声寂寂，焦黑断玉彻底沉冷下去，再无半点回音。',
        ],
        outcomeContinueLabel: '收起沉寂断玉 · 独自归去',
        bridgeNote: '你将苍溟深封于断玉之中，少了一分难测隐患，也彻底斩断了那段千年同袍情。',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 大势三：灵票崩潮与九州公契（谢无咎卷四终极升华） ====================
  act4_arc_world_war_1: {
    id: 'act4_arc_world_war_1',
    act: 'act4',
    title: '灵票崩潮',
    subtitle: '阶段大势 · 九州商序问天（上）',
    location: '中州前线 · 百宝总号议事堂',
    paragraphs: [
      '中州赤阳灵矿外围已连燃七日烽烟。灵潮低谷步入深水期后，比宗门矿争更致命的危机正席卷中州三十六大城乃至九州七十二重镇——灵石旧票彻底倾颓！大宗收紧外门俸禄，街市灵票兑付大乱，天机商行激进派竟趁乱强推苛毒的“高利灵脉质押契”：买不起丹药的散修只要签下苛契，便可预支掺有星灰残渣的伤基速成丹；凡三载未偿倍息者，即刻被强扣灵田矿份、沦为替商行终生开采废矿的债奴！',
      (s) =>
        isMajorArcMissed(s, 'act3', 'thread_act3_chamber') ||
        Boolean(s.flags.missed_thread_act3_chamber)
          ? '百宝总号顶楼的议事堂里却安静得听得见窗外风声。昔年青州商变百宝痛失半数矿权，谢无咎近年狠心变卖历代暗网祖产、孤注一掷联合三十六商帮方才凑出长案一侧这批实存矿田地契与平价丹粮底仓；另一侧则摊着一卷各房长老连夜逼签的《九州灵矿独霸总章》——只要明夜天机商行激进派倒下，大房长老便要顺势独吞天下最后几条大矿、把这笔本钱翻上百倍。'
          : '百宝总号顶楼的议事堂里却安静得听得见窗外风声。长案一侧摆着百宝斋联动三十六商帮筹集的实存矿田地契与平价丹粮底仓，另一侧则摊着一卷百宝长老们连夜拟好的《九州灵矿独霸总章》——只要明夜天机商行激进派倒下，百宝斋便能顺理成章独霸天下最后几条大矿、坐收百倍暴利。',
      {
        when: (s) => s.companions.xie_wujiu.met && !isXieHostile(s),
        text: (s) => {
          const pastLine =
            isMajorArcMissed(s, 'act3', 'thread_act3_chamber') ||
            Boolean(s.flags.missed_thread_act3_chamber)
              ? '昔年青州商变百宝折损过半，这些年我变卖暗网祖产、凭一身重金堆就的金丹后期阵器底蕴联合三十六商帮凑齐底仓，总算熬到明夜能把天机商行囤矿黑幕连根拔起。'
              : s.flags.xie_reformed_merchant
              ? '从青岚暗市走到中州总号，我斗垮了叛徒、查清了兄长失踪原委，这些年更以阵器修为坐镇总号，眼看明夜就能把天机商行囤矿黑幕连根拔起。'
              : s.truthClues.includes('clue_tianji_portal')
              ? '兄长失踪原委既已水落石出，这些年我整顿百宝旧部、稳住分号商网，眼看明夜就能把天机商行囤矿黑幕连根拔起。'
              : '从青岚暗市走到中州总号，这些年我整顿百宝旧部、查清天机商行诸多黑账，眼看明夜就能将其囤矿黑幕连根拔起。';
          return `谢无咎第一次没有碰算盘。他站在窗前望着街市里跪在天机商行门口按指印借贷的散修，背脊绷得笔直，转过身苦笑一声：“{{name}}，${pastLine}可看着案上这份《独霸总章》，我忽然浑身发冷——等天机垮了，百宝斋坐上那张独霸九州灵脉的椅子，不出五十年，我谢无咎岂不就成了下一个天机商行？”`;
        },
      },
      {
        when: (s) => s.companions.xie_wujiu.met && isXieHostile(s),
        text: '谢无咎连眼皮都懒得抬，重重阖上案上账册冷笑一声：“昔年旧账未清，你今日闯入中州商局，是想替大宗做说客，还是想趁乱自己当那个独霸灵矿的新霸主？走你的路，莫碍我的眼。”',
      },
      {
        when: (s) => !s.companions.xie_wujiu.met,
        text: (s) =>
          isMajorArcMissed(s, 'act3', 'thread_act3_chamber') ||
          Boolean(s.flags.missed_thread_act3_chamber)
            ? '你按百宝总号金丹秘邀步入议事堂，玄衣执扇的百宝魁首谢无咎收敛一身金丹后期阵器灵息起身一礼：“久仰{{honorific}}金丹威名。谢某近年变卖暗网祖产、孤注一掷联合三十六商帮方才凑齐底仓。眼下天机商行激进派借苛契囤矿敛财，明夜九州财脉必易其主——是立公盟定新序、居中分矿，还是铁腕吞并，想听听{{honorific}}的高见。”'
            : '你按百宝总号金丹秘邀步入议事堂，玄衣执扇的百宝魁首谢无咎收敛一身金丹后期阵器灵息起身一礼：“久仰{{honorific}}金丹威名。眼下灵票倾颓、天机商行激进派借苛契囤矿敛财，正道宗门亦在赤阳矿谷争执不下。明夜九州财脉必易其主——是立公盟定新序、居中分矿，还是铁腕吞并，想听听{{honorific}}的高见。”',
      },
      '门外探子同时递来两封急信：正道两大宗门的副掌教愿奉【太阴育婴莲】请你出面调停止争；赤阳西麓亦有商行良心未泯的老账房暗递密报——天机商行中州总执事沈砚舟同青州大管事陆衡师出同脉，暗中囤积半数九州灵矿、大修聚灰高塔截留漫天星灰残笺研炼劣丹，而详录三百年截灰囤矿与历代星灰来历的母本【长明三千年星账总录】，今夜便锁在沈砚舟坐镇的赤阳行营铁匣之内！',
    ],
    choices: [
      {
        id: 'war1_audit_ledger',
        label: '劝谢无咎撕碎《独霸总章》，彻夜共拟【九州通兑公契】并锁定赤阳行营总录',
        visible: (s) => !isXieHostile(s),
        subtext: '打破一家独霸魔咒，以实存矿田挂钩平价丹粮限额兑付，并联络反水宗门直取星账总录。',
        insightTags: ['谢无咎商道问心', '以商立序', '心境与声望大涨'],
        effect: {
          mind: 10,
          renown: 8,
          righteous: 8,
          setFlags: { act4_war_step1: true, act4_war_intel: 'xie' },
          companionUpdates: {
            xie_wujiu: {
              meet: true,
              markSeen: true,
              affectionDelta: 10,
              chronicle: '中州灵票倾颓前夜，你陪他亲手撕碎百宝独霸总章、共拟九州通兑公契，令他彻底破除商道心魔。',
            },
          },
          logSummary: '于中州百宝总号与谢无咎共拟【九州通兑公契】，立意废除苛契并夺取星账总录。',
        },
        outcome: [
          '“旧衙门一倒，新坐上去的人照样贪婪，只因那张独霸的椅子还在。”你提笔划掉《独霸总章》上所有垄断条文，同谢无咎彻夜拟出【九州通兑公契】——以百宝斋及中州三十六大城实存灵矿药田作抵入公仓，直抵散修平价丹粮实物、行限额阶梯兑付，更将公仓结余留作日后筹建两界星港之资，彻底断绝高利苛契的活路；同时密联赤阳战区早对囤矿寒心的宗门，约定明夜里应外合突袭天机总号行营！',
          '谢无咎长笑一声，将碎纸抛入窗外夜风，眉间多年阴郁一扫而空：“这辈子算过无数盈亏，唯独这一笔‘散权立信’的买卖做得最敞亮。明夜赤阳谷，咱们去把那卷【长明三千年星账总录】抢出来晒在阳光底下！”',
        ],
        outcomeContinueLabel: '怀揣公契出堂 · 奔赴决战之夜',
        next: 'act4_arc_world_war_2',
      },
      {
        id: 'war1_meet_envoys',
        label: '分头密会正道副掌教与商行特使，试探两家停战分矿的筹码底线',
        subtext: '两边压价、居中坐收渔利，探清他们肯拿出什么镇山重宝。',
        insightTags: ['纵横捭阖', '声望与入世'],
        effect: {
          renown: 10,
          worldly: 6,
          mind: 6,
          setFlags: { act4_war_step1: true, act4_war_intel: 'truce' },
          companionUpdates: {
            xie_wujiu: {
              meet: true,
              markSeen: true,
              chronicle: '矿战前夜你没有急着表态，转而分头接见了正道与商行两路密使。',
            },
          },
          logSummary: '矿战前夜密会正道与天机商行两路特使，摸清停战分矿的筹码底线。',
        },
        outcome: [
          '两家早已耗空半数库存。听说你愿居中作保，顿时红了眼。正道密使当夜登门吐底，只要你能压住商行停火，仙盟便双手奉上镇阁【太阴育婴莲】与矿脉分红地契。筹码沉得惊人。',
          '你笑而不语，将两家底牌尽数记在心里，静候明夜决战时刻。',
        ],
        outcomeContinueLabel: '掌握底牌 · 踏入决战之夜',
        next: 'act4_arc_world_war_2',
      },
      {
        id: 'war1_scout_mines',
        label: '亲赴赤阳西麓勘察战阵，盯死两家摇摇欲坠的疲惫矿军',
        subtext: '螳螂捕蝉，黄雀在后，摸清趁乱强吞两座大矿的最佳路线。',
        insightTags: ['铁血霸主路向', '修为提升'],
        effect: {
          might: 10,
          righteous: -4,
          setFlags: { act4_war_step1: true, act4_war_intel: 'warlord' },
          companionUpdates: {
            xie_wujiu: {
              meet: true,
              markSeen: true,
              chronicle: '你赴百宝总号听完局势便独自奔赴赤阳战区勘察矿防，心思深不可测。',
            },
          },
          logSummary: '夜赴赤阳矿谷勘察两军疲势，记下护矿大阵弱点以待决战落子。',
        },
        outcome: [
          '你隐匿金丹气息掠过硝烟弥漫的赤阳谷，只见正道与商行的护矿大阵皆已残破不堪，阵眼灵晶暗淡无光。不出两日，这两支精锐便会耗尽最后一分力气。',
          '你记下行营铁匣方位与两处矿井退路，冷眼等待火候熟透。',
        ],
        outcomeContinueLabel: '静候战机 · 迎来决战之夜',
        next: 'act4_arc_world_war_2',
      },
    ],
  },

  act4_arc_world_war_2: {
    id: 'act4_arc_world_war_2',
    act: 'act4',
    title: '以商立序',
    subtitle: '卷四 · 九州商序问天（终章）',
    location: '中州三十六大城与赤阳灵矿 · 烽火彻夜',
    checkpoint: true,
    checkpointLabel: '卷四 · 九州商序终局',
    paragraphs: [
      '丑时鼓响，中州三十六大城延及九州七十二重镇暗流沸腾！城内百宝总号偕三十六家商帮已备妥实存灵矿药田作抵的平价丹粮及阶梯兑银，街头散修正翘首期盼有人出面焚毁天机激进派的高利苛契；而城外赤阳矿谷烽火未歇——总执事沈砚舟妄图独揽九州矿权、趁灵潮谷底垄断星灰残笺的私计，正悬于今夜一线！',
      (s) =>
        s.flags.act4_war_intel === 'xie'
          ? '城外三十里，赤阳行营鼓角大乱。你同谢无咎昨夜拟定的九州通兑公契只差一声号令即可颁行九州七十二重镇，暗中联络的宗门亦已列阵合围，而沈砚舟押护那口锁着【长明三千年星账总录】的玄铁行营车正趁乱欲遁！'
          : s.flags.act4_war_intel === 'truce'
          ? '城外三十里，赤阳灵矿火光冲天。昨夜与你密谈过的正道及商行特使已在阵前亮出白旗信箭，只等你这位金丹中间人拍板落锤。'
          : '城外三十里，赤阳灵矿火光冲天，正道宗门与商行守军正如你先前勘察的那般油尽灯枯。风暴中心，整座九州的财脉与矿权此刻全悬于你的一念之间。',
    ],
    choices: [
      {
        id: 'war2_back_xie_coup',
        label: '与谢无咎颁行【九州通兑公契】废除苛契，趁乱截下赤阳行营【长明三千年星账总录】',
        visible: (s) => !isXieHostile(s),
        subtext: '以公盟商序取代独霸强权，彻底击溃天机激进派并收获【长明三千年星账总录】、340 灵石与谢无咎终极升华！',
        insightTags: ['立九州商道新序', '得【长明三千年星账总录】', '340 灵石', '谢无咎深厚羁绊'],
        effect: (s) => ({
          spiritStones: 340,
          might: 10,
          mind: 14,
          renown: 20,
          righteous: 10,
          worldly: 10,
          beatDelta: 1,
          addTags: ['merchant_fame'],
          addRelics: ['ascension_ledger'],
          completeThreads: ['thread_act4_war'],
          setFlags: {
            act4_chamber_collapsed: true,
            xie_new_order_founded: true,
            xie_deadman_switch: true,
          },
          companionUpdates: {
            xie_wujiu: {
              meet: true,
              markSeen: true,
              affectionDelta: 16,
              setStance:
                s.companions.xie_wujiu.affection + 16 >= 75
                  ? 'bonded'
                  : 'confidant',
              setStage: 4,
              chronicle:
                '赤阳烽火之夜，你助他废除高利苛契、颁行九州通兑公契并截获【长明三千年星账总录】，他不再只是追查旧案的商贾，终成以信立序的九州商魁。',
            },
          },
          logSummary: '联手谢无咎颁行九州通兑公契击溃天机囤矿黑幕，截获铁证【长明三千年星账总录】与三百四十灵石。',
        }),
        outcome: [
          '公契号令既出，中州三十六大城联动九州七十二重镇齐开公仓，以实存灵矿药田作抵，按限额阶梯兑付平价丹粮与真灵石，当街焚尽高利苛契；赤阳战区反水宗门同时倒戈突袭天机总号行营，三百年囤矿霸脉一夕倾颓！丹剑凌空而下，赤阳行营玄铁车应锋剖裂。总执事沈砚舟欲护匣突围，被你一剑震碎护身阵器，同随行金丹遥见大势已去，遂弃匣奔亡。谢无咎自断辕间拾得那部详录三百年截灰囤矿与历代星灰来历的母本【长明三千年星账总录】。展卷视之，不仅记全了各地聚灰高塔如何私截先贤家书研炼劣丹，末页竟还夹着一封当年被商行截下、从未送到的家信：半幅手绘的星港草图，背面是他兄长的字——“已借暗港残阵脱身，避走东海。外岛另有一座旧阵尚能渡人，我往星海去寻那些家书的来处。勿念。”谢无咎把这几行字来回看了三遍。',
          (s) =>
            isActiveDaoPartner(s, 'xie_wujiu')
              ? '细雨入残营，烽烟渐息；三十里外，中州城头却灯火如昼，皆废契之民彻夜燃烛相庆。谢无咎阖上卷册交到你手里，替你拭去颊边的烟灰，指尖停了许久才收回：“旧案大白，旧霸也倒了。我总怕自己有一日坐上那张椅子，好在有你一直拽着我。{{name}}，自此以往，任凭世事风云翻覆，人间这一卷公账，我自替你守之。”'
              : '细雨入残营，烽烟渐息；三十里外，中州城头却灯火如昼，皆废契之民彻夜燃烛相庆。谢无咎阖卷奉于你手，敛玄铁扇，注视良久，淡然道：“旧案大白，旧霸已倾。谢某幸未效旧主之恶，再以苛契役人。{{name}}，自此以往，任凭世事风云翻覆，人间这一卷公账，我自替你守之。”',
        ],
        outcomeContinueLabel: '携总录与公盟之信 · 步出烽火',
        bridgeNote: '九州通兑公契颁行中州三十六大城与九州七十二重镇，天机囤矿黑幕倾覆，【长明三千年星账总录】已入你囊中。',
        next: 'act4_hub',
      },
      {
        id: 'war2_broker_truce',
        label: '以金丹威严居中叫停战火，迫使正道与商行签下分矿停战密约、两头收取厚礼',
        subtext: (s) =>
          s.companions.xie_wujiu.met
            ? '稳赚调停红利，获【太阴育婴莲】【九州灵脉契】与仙盟客卿印，但会令谢无咎公契废苛契大计功亏一篑、颇为不满。'
            : '稳赚调停红利，获【太阴育婴莲】【九州灵脉契】与仙盟客卿身份。',
        insightTags: (s) => [
          s.relics.includes('nascent_lotus') ? '育婴莲易石四百' : '得【太阴育婴莲】',
          s.relics.includes('spirit_vein_deed') ? '矿契易石百枚' : '得【九州灵脉契】',
          '仙盟客卿',
          ...(s.companions.xie_wujiu.met ? ['谢无咎微愠'] : []),
        ],
        effect: (s) => {
          const hadDeed = s.relics.includes('spirit_vein_deed');
          const hadLotus = s.relics.includes('nascent_lotus');
          const addRelics: string[] = [];
          if (!hadLotus) addRelics.push('nascent_lotus');
          if (!hadDeed) addRelics.push('spirit_vein_deed');
          return {
            spiritStones: 180 + (hadDeed ? 100 : 0) + (hadLotus ? 400 : 0),
            mind: 14,
            renown: 18,
            worldly: 10,
            beatDelta: 1,
            addRelics: addRelics.length > 0 ? addRelics : undefined,
            addTags: ['alliance_envoy'],
            completeThreads: ['thread_act4_war'],
            setFlags: {
              act4_war_truce: true,
              war2_lotus_converted: hadLotus,
            },
            companionUpdates: s.companions.xie_wujiu.met
              ? {
                  xie_wujiu: {
                    markSeen: true,
                    affectionDelta: -16,
                    chronicle: '赤阳决战夜你选择居中调停换取仙盟与商行重礼，令他的公契废苛契大计功亏一篑。',
                  },
                }
              : undefined,
            logSummary: hadLotus
              ? '于赤阳灵矿力压两方签下停战分矿约，将多余【太阴育婴莲】易得四百灵石收妥。'
              : '于赤阳灵矿力压正道与天机商行签下停战分矿约，获【太阴育婴莲】与矿契厚酬。',
          };
        },
        outcome: [
          (s) =>
            s.flags.war2_lotus_converted
              ? '你御剑悬于赤阳矿谷上空，金丹威压如山倾覆，逼停精疲力竭的两军。天明前签订分矿停战密约，你怀中早备了一株育婴莲，便顺手将正道多奉上的那株易得四百灵石，连同矿契厚酬一并收囊。'
              : '你御剑悬于赤阳矿谷上空，金丹威压如山倾覆，逼停了精疲力竭的两军。天明之前，三方在临时大帐里签下分矿停战密约，你作为唯一担保人，当场收下了正道奉上的【太阴育婴莲】与两方共同奉上的矿契厚酬。',
          (s) =>
            isActiveDaoPartner(s, 'xie_wujiu')
              ? '百宝斋那边，谢无咎连夜撤回各城药单、断臂止亏才勉强保住本钱。天亮时他才回来，把账册往你面前一推：“好手段，两头吃得干干净净。亏空我补上了，这口气，你得自己来哄。”'
              : '百宝斋那边，谢无咎连夜撤回各城药单、断臂止亏才勉强保住本钱。次日街头擦肩，他合扇朝你微微一笑：“好手段，两头吃得干干净净。只是这回，我可记下这笔亏空了。”',
        ],
        outcomeContinueLabel: '收好育婴莲与矿契 · 返归别院',
        bridgeNote: '赤阳停战密约令你名震九州，结婴至宝【太阴育婴莲】亦已落入掌中。',
        next: 'act4_hub',
      },
      {
        id: 'war2_warlord_seize',
        label: '趁正道与商行拼得油尽灯枯，以铁腕横扫赤阳谷，强吞两座灵矿与密库卷册',
        subtext: (s) =>
          isXieHostile(s)
            ? '不站任何一方，只做最冷酷的金丹霸主，与谢无咎的旧怨也将更深一层。'
            : '不站任何一方，只做最冷酷的金丹霸主，但会彻底断绝与百宝斋的信任。',
        insightTags: ['得命格【玄渊霸主】', '得【长明三千年星账总录】', '360 灵石与巨额修为'],
        effect: (s) => ({
          might: 22,
          spiritStones: 360,
          renown: 14,
          righteous: s.alignment.righteous > 10 ? -40 : -22,
          beatDelta: 1,
          addTags: ['demonic_sovereign'],
          addRelics: ['ascension_ledger'],
          completeThreads: ['thread_act4_war'],
          setFlags: {
            act4_war_warlord: true,
            war2_broke_xie_bond: isActiveDaoPartner(s, 'xie_wujiu'),
          },
          companionUpdates: s.companions.xie_wujiu.met
            ? {
                xie_wujiu: {
                  markSeen: true,
                  affectionDelta: -35,
                  setStance: 'rival',
                  chronicle: '你在赤阳谷趁火打劫横扫两军，搅黄了他的公契筹局，让他看清你只认铁血不讲情面。',
                },
              }
            : undefined,
          logSummary: '于赤阳灵矿纷争中强势截夺，横扫两方疲师，吞并灵矿并夺走【长明三千年星账总录】。',
        }),
        outcome: [
          '战火将歇未歇的一刻，你如惊雷裂空般直扑赤阳西麓！两支早已被连日厮杀榨干灵力的守军根本挡不住全盛金丹的雷霆铁腕，不到半个时辰便溃散奔逃。',
          (s) =>
            s.flags.war2_broke_xie_bond
              ? '你接管两座灵矿、搜出折合三百六十灵石的上品灵晶与【长明三千年星账总录】。归途掠过乱市，谢无咎正立在散落满街的公契榜文前，见你经过，慢慢合拢了玄铁折扇：“好一个玄渊霸主。我同你结契，不是为了看你坐上那张椅子。”他没有再看你一眼，转身走进了人群。'
              : s.companions.xie_wujiu.met
              ? '你接管两座灵矿、搜出折合三百六十灵石的上品灵晶与【长明三千年星账总录】。归途掠过乱市，谢无咎正立在散落满街的公契榜文前，见你经过重重合拢玄铁折扇，冷笑出声：“好一个玄渊霸主。这笔百年旧账，我记在心口上了。”'
              : '你亲手接管两座尚余丰厚灵石的灵矿，收缴折合三百六十灵石的上品灵晶，又从商行随军密匣中搜出那卷【长明三千年星账总录】。自此中州坊间提起你的名号，无人不敬畏三分。',
        ],
        outcomeContinueLabel: '清点战利品 · 凯旋回峰',
        bridgeNote: '你趁乱横扫赤阳灵矿、夺走星账总录，九州各大宗门对你的霸威忌惮万分。',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 大势四：青州古碑 · 太古灵潮盛衰碑 ====================
  act4_arc_mortal_truth: {
    id: 'act4_arc_mortal_truth',
    act: 'act4',
    title: '青州古碑',
    subtitle: '阶段大势 · 太古灵潮盛衰碑',
    location: '青州深山 · 槐阴古村',
    paragraphs: [
      '风忽然软了。顺着青州旧医札穿过百里萧疏的浅脉山脊，一迈过群峰褶皱里的槐阴村山坳，井水甘冽，檐下垂满饱满的干玉米与艾草，山林草木葱郁得丝毫未受外界灵潮低谷牵连。',
      '泥墙下露出半截青灰古碑，沉静温润。碑石虽不显张扬灵光，却自带着一股令万物生息舒缓的沉厚地气。此碑系太古先民所立，以古篆刻下天地潮汐之理：',
      '碑文极朴素，却揭破三千年灵潮的真正脉络——世间草木山川、身具灵根的修士与天生没有灵根的凡人本同出一源。九州灵潮顺应星河潮汐，三千年为一盛衰周期：灵潮高涨时，群仙推开古天门远航沧溟星海、立城问道；灵潮退入低谷时，天地生机便悄然沉入凡尘沃土与百草医理之中休养生息。碑阴末行更记明：若以草木医道之理温润地脉、合【藏息古印】调和山川生机，不仅能让普通凡人康健延寿，更可提前唤醒九州沉睡的新一轮灵潮，让仙凡共享朗朗春和！',
      {
        when: (s) => isSuAliveAndHealthyInAct4(s) || isSuFarewellInAct4(s),
        text: (s) => {
          const age = getAgeYears(s.ageMonths);
          const span = age >= 80 ? '数十载过去' : '十余载过去';
          if (isSuImmortalInAct4(s)) {
            return `石碑旁茅舍飘着清雅药香。青囊证道的苏知微正倚窗分拣晒草，徒弟阿芸端来一碗热药粥。${span}岁月流转，她因昔年服下你洞府所炼【星海青囊丹】、悟透草木生息养气之理，容颜竟仍清丽温婉如昔，指尖轻抚碑阴古篆眉眼含笑：“原来《青囊医典》记全的草木调气脉理，正与这块太古古碑不谋而合！灵潮低谷并非天地将衰，而是生机藏在山野百草与人间烟火里。往后无论星海归航还是唤醒九州灵潮，我都能与你并肩同去。”`;
          }
          if (isSuAliveAndHealthyInAct4(s)) {
            if (s.flags.su_zhiwei_saved_longlife) {
              const suAppearance = age >= 50 ? '两鬓斑白的苏知微' : '鬓染微霜的苏知微';
              return `石碑旁茅舍飘着陈皮药香。${suAppearance}正倚窗分拣晒草，徒弟阿芸端来一碗热药粥。${span}你容颜如旧，她眼角刻满细纹，神智却清朗如昔：“延寿露替我多挣了这些年，《青囊医典》与药田都已交妥阿芸——那医典记全了数十载凡人脉络与草木养息之理，日后若想借药理温润地脉、唤醒九州新灵潮，全赖这套顺天应人的法子；杏林门下义诊游医也正沿山路传抄护脉古方。守着这块碑等了数载，总算见你读懂它了。”`;
            }
            const suAppearance = age >= 55 ? '两鬓斑白的苏知微' : '鬓染微霜的苏知微';
            return `石碑旁茅舍飘着陈皮药香。${suAppearance}正倚窗分拣晒草，徒弟阿芸端来一碗热药粥。${span}你容颜如旧，她眉眼染上岁月风霜，神色却清朗温和：“这些年身子尚算安稳，我带着阿芸入山采药定稿《青囊医典》，恰在祠后寻着此碑——医典记全了凡人经脉与百草生息之理，他日若欲温润九州地脉、重唤灵潮，这是最妥当的根基。守碑盼了数载，总算见你读懂它了。”`;
          }
          return `石碑旁的茅舍里，炭炉烧得极慢。小壶里的陈皮汤滚过一轮，又静下去。满头银丝的苏知微披着旧棉被倚在窗边，听见柴扉轻响，缓缓睁开了眼。${span}，你立在门光里，容颜一如往昔；她却已枯瘦得像一盏油尽的灯，看清是你，眼角仍极轻地弯了一下：“延寿露多赊来的五十余载光阴，够把毕生行医脉络汇成《青囊医典》交妥阿芸了——将来若要借草木生息之理重唤九州灵潮，全仗这套顺应天地的医理，杏林游医也已沿山路把护脉古方传往四方。守着这块碑等了这许多年，总算等你读懂它。”`;
        },
      },
      {
        when: (s) =>
          s.companions.su_zhiwei.met &&
          s.companions.su_zhiwei.affection >= 10 &&
          !isSuHostileOrCold(s) &&
          !s.flags.left_qingzhou_coldly &&
          !isSuAliveAndHealthyInAct4(s) &&
          !isSuFarewellInAct4(s) &&
          !s.flags.su_zhiwei_passed &&
          !s.companions.su_zhiwei.deceased,
        text: (s) => {
          const age = getAgeYears(s.ageMonths);
          const timePhrase = s.flags.su_zhiwei_saved_longlife
            ? '师父高龄安然寿终前郑重交代，老桂树下立了她的素坟，'
            : s.flags.su_zhiwei_fading
            ? '师父早年抱病辞世前郑重留嘱，老桂树下立着她的素坟，'
            : '师父晚年安然寿终前交代，老桂树下立着她的素坟，';
          const intro =
            age >= 100
              ? '石碑旁守着一位粗布衣裳的医女，系阿芸一脉传人，世代替青州杏林守着旧诺。'
              : age >= 65
              ? '石碑旁守着两鬓染霜的阿芸，她是苏知微晚年收下的亲传徒弟。'
              : '石碑旁守着一位粗布衣裳的年轻医女，自称阿芸，是苏知微收下的徒弟。';
          const canonNote =
            '匣旁还压着定本《青囊医典》——详载凡人经络与百草温润地脉之理，足作日后重唤九州灵潮的医理基石，杏林义诊游医亦正沿山路广传护脉古方。';
          return s.relics.includes('mortal_hearth_talisman')
            ? `${intro}她眼眶微红，双手捧出一卷犹带干桂花香的手抄遗册：“${timePhrase}她说，若有一位佩着藏息古印、容貌不老的故人来寻此碑，便把古碑注解与医典定本交予您。仙凡路远，她只嘱咐您一句：平安就好。”${canonNote}`
            : `${intro}她眼眶微红，双手捧出一只素旧的紫檀木匣：“${timePhrase}她说，若有一位容貌不老、身带剑气的故人来寻此碑，便把这枚【藏息古印】交予您。仙凡路远，她只嘱咐您一句：平安就好。”${canonNote}`;
        },
      },
      {
        when: (s) =>
          s.companions.su_zhiwei.met &&
          s.companions.su_zhiwei.affection >= 10 &&
          !isSuHostileOrCold(s) &&
          !s.flags.left_qingzhou_coldly &&
          Boolean(s.flags.su_zhiwei_passed || s.companions.su_zhiwei.deceased),
        text: (s) => {
          const age = getAgeYears(s.ageMonths);
          const keeper =
            age >= 100
              ? '阿芸一脉传人'
              : age >= 65
              ? '两鬓染霜的阿芸'
              : '年轻医女阿芸';
          const canonTail =
            '石案一角整齐叠着续校完备的《青囊医典》，详记凡人经络与百草调息之理，留作他日温润地脉、重唤九州灵潮的基石；杏林义诊游医亦正循遗志沿山路广传护脉古方。';
          return s.relics.includes('mortal_hearth_talisman')
            ? `祠堂侧畔一株老桂树下，立着${keeper}世代照拂的苏知微素净青石衣冠冢。碑前摆着一碗微凉清茶，茶面浮着两星桂花。${canonTail}你俯身拂去素碑上落叶，想起青州杏林的旧药香，站了很久，方才转身回到青州古碑前。`
            : `祠堂侧畔一株老桂树下，立着苏知微的素净青石衣冠冢，碑前摆着一碗浮着桂花的清茶。守在树影下的${keeper}辨出你容貌，眼眶微红，双手捧出一只素旧紫檀匣：“师门早有交代，您若寻来古碑，便将这枚【藏息古印】连同《青囊医典》定本交托于您。”${canonTail}`;
        },
      },
      {
        when: (s) =>
          !isSuAliveAndHealthyInAct4(s) &&
          !isSuFarewellInAct4(s) &&
          (!s.companions.su_zhiwei.met ||
            s.companions.su_zhiwei.affection < 10 ||
            Boolean(s.flags.left_qingzhou_coldly) ||
            isSuHostileOrCold(s)),
        text: '白发族长拄着枣木杖立在一旁，淡笑说起祖训：凡生出灵根的后辈，皆可外出求仙问星；留下的普通村民守着几亩薄田与百年药圃，照旧把山谷养得绿意葱茏。他指着碑角先民刻下的生息警示补了一句——草木同地脉休戚与共，若以草木医理温养九州残脉，低谷便会提前回春。',
      },
    ],
    choices: [
      // ---- 苏知微安康或青囊证道：温茶相约 ----
      {
        id: 'mortal_su_warm_promise',
        label: (s) =>
          isSuImmortalInAct4(s)
            ? s.relics.includes('mortal_hearth_talisman')
              ? '与青囊证道的苏知微同补【藏息古印】古篆，共誓日后携手重唤九州灵潮'
              : '与青囊证道的苏知微并肩细读古碑，收下【藏息古印】并约她同看星海春回'
            : s.relics.includes('mortal_hearth_talisman')
            ? '请她替腰间【藏息古印】补刻古碑末句，接过续补遗册并约她静候归期'
            : '与她并肩细读青州古碑，收下【藏息古印】并约定来日同饮青州温茶',
        visible: (s) => isSuAliveAndHealthyInAct4(s),
        subtext: (s) =>
          isSuImmortalInAct4(s)
            ? '她以医道长生常伴左右，共参《青囊医典》与太古古碑，定下携手重唤灵潮之约（耗时十载）。'
            : '她神智清朗，已将药田与医典托付徒弟阿芸，与你许下青州药炉留茶之约（耗时十载）。',
        insightTags: ['得秘闻【太古灵潮盛衰碑】', '苏知微深情相约', '命格【红尘守灯人】'],
        effect: (s) => {
          const hadSeal = s.relics.includes('mortal_hearth_talisman');
          const canCleanseTaint =
            s.tags.includes('blood_pill_tainted') && s.alignment.righteous >= -35;
          return {
            timeMonths: 120,
            mind: hadSeal ? 26 : 22,
            worldly: 14,
            righteous: 10,
            addTruthClues: ['clue_mortal_bloodline'],
            addRelics: hadSeal ? undefined : ['mortal_hearth_talisman'],
            addTags: ['mortal_keeper'],
            removeTags: canCleanseTaint ? ['blood_pill_tainted'] : undefined,
            notice: canCleanseTaint
              ? '药炉清气与太古古碑相合，早年残烬速成丹的经脉燥伤已悄然涤尽。'
              : undefined,
            completeThreads: ['thread_act4_mortal'],
            setFlags: { act4_mortal_truth_found: true, mortal_had_seal: hadSeal },
            companionUpdates: {
              su_zhiwei: {
                markSeen: true,
                affectionDelta: 22,
                setStance: 'bonded',
                setStage: 4,
                chronicle: isSuImmortalInAct4(s)
                  ? '槐阴古村共读太古灵潮盛衰碑，青囊证道的她与你并肩立誓，待星潮转折共迎九州春回。'
                  : getAgeYears(s.ageMonths) >= 50
                  ? '槐阴古村重逢，两鬓斑白的她神智清朗，将《青囊医典》及药田托付徒弟阿芸后与你定下青州留茶之约。'
                  : '槐阴古村重逢，鬓染微霜的她安康清朗，与徒弟阿芸共校《青囊医典》，同你定下青州留茶之约。',
              },
            },
            logSummary: isSuImmortalInAct4(s)
              ? '携青囊证道的苏知微于槐阴古村破译【太古灵潮盛衰碑】，定下共唤九州灵潮之约。'
              : '于槐阴古村破译【太古灵潮盛衰碑】，与安康的苏知微定下青州留茶之约。',
          };
        },
        outcome: [
          (s) =>
            isSuImmortalInAct4(s)
              ? s.flags.mortal_had_seal
                ? '苏知微接过你早年贴身佩着的【藏息古印】，执小刻刀照着古碑末行补刻下一道草木生息古篆，眉眼映着山光温柔如初：“这下印文全了。当年你替我炼丹开出一条青囊长生路，往后风波也好，星海也罢，我便一直陪你走下去。”'
                : '苏知微将一枚触手温润的【藏息古印】放进你掌心，眸光澄亮：“这印里嵌着与古碑同源的温脉沉石。药馆有阿芸照拂，往后你冲关元婴也好，重开天门也罢，我都陪在你身侧。”'
              : s.flags.mortal_had_seal
              ? '苏知微接过你早年贴身佩着的【藏息古印】，取小刻刀照着古碑末行稳稳补刻了一道古篆，又将阿芸捧来的最后三卷手抄医册一并交给你：“这下印文全了。待九州风波平息，青州药炉必为你留一盏温茶。”'
              : '苏知微将一枚触手温润的【藏息古印】轻轻放进你掌心，眉目温和：“这印里刻着古碑上藏息养脉的法门。药田与医馆我都交给了阿芸，待风波平息，青州药炉必为你留一盏温茶。”',
          '你在槐阴谷静住十载，与她一同校定古碑注解、顺便温养金丹。待山风拂过村口老桂树，你收妥医册与古印，胸中沉静如铁。',
        ],
        outcomeContinueLabel: '怀揣温茶之约 · 告别槐阴村',
        bridgeNote: (s) =>
          isSuImmortalInAct4(s)
            ? '与青囊证道的苏知微共译【太古灵潮盛衰碑】，她自此常伴你左右，共赴元婴与星海前路。'
            : '苏知微安康如昔，已将医典托付徒弟阿芸，并与你定下青州留茶之约。',
        next: 'act4_hub',
      },
      {
        id: 'mortal_su_quiet_tea',
        label: '不发沉重豪誓，只陪她在药炉旁喝完一壶桂花茶，静心研读碑文十载后辞行',
        visible: (s) => isSuAliveAndHealthyInAct4(s),
        subtext: '淡然澄明，心境升华，静品人间桂花茶香。',
        insightTags: ['得秘闻【太古灵潮盛衰碑】', '苏知微安康', '心境大圆满'],
        effect: (s) => {
          const hadSeal = s.relics.includes('mortal_hearth_talisman');
          const canCleanseTaint =
            s.tags.includes('blood_pill_tainted') && s.alignment.righteous >= -35;
          return {
            timeMonths: 120,
            mind: hadSeal ? 28 : 24,
            worldly: 8,
            addTruthClues: ['clue_mortal_bloodline'],
            addRelics: hadSeal ? undefined : ['mortal_hearth_talisman'],
            addTags: ['mortal_keeper'],
            removeTags: canCleanseTaint ? ['blood_pill_tainted'] : undefined,
            notice: canCleanseTaint
              ? '药炉清气与太古古碑相合，早年残烬速成丹的经脉燥伤已悄然涤尽。'
              : undefined,
            completeThreads: ['thread_act4_mortal'],
            setFlags: { act4_mortal_truth_found: true, mortal_had_seal: hadSeal },
            companionUpdates: {
              su_zhiwei: {
                markSeen: true,
                affectionDelta: 18,
                chronicle: '槐阴药炉旁你与她静静喝完一壶桂花茶，共研太古碑文后各赴前程。',
              },
            },
            logSummary: '于槐阴村与苏知微静饮桂花茶，参透【太古灵潮盛衰碑】生息之理。',
          };
        },
        outcome: [
          (s) =>
            s.flags.mortal_had_seal
              ? '你替她把补过口的青瓷碗温到恰好不烫手。苏知微小口抿完热汤，将最后两册古碑校注塞进你行囊，笑着说青州药炉常亮，你随时可回来歇脚。'
              : '你替她把青瓷碗温到恰好不烫手。苏知微小口抿完热汤，顺手把【藏息古印】塞进你袖袋：“药炉常热，待风波过了，记得回来喝口热粥。”',
          '山谷宁静，晒草香漫过篱墙。你在谷中陪她校注碑文、静养丹元十载，起身拂衣辞行时，已将那段太古灵潮生息之理铭记于心。',
        ],
        outcomeContinueLabel: '轻掩竹扉 · 重返九州',
        bridgeNote: '与苏知微静饮一壶桂花茶并读懂【太古灵潮盛衰碑】，心境澄澈如洗。',
        next: 'act4_hub',
      },

      // ---- 苏知微年事已高（延寿后高龄期）：安然辞世告别 ----
      {
        id: 'mortal_su_farewell_vow',
        label: (s) =>
          s.relics.includes('mortal_hearth_talisman')
            ? '握紧她微凉枯瘦的手陪到天明，接过手抄遗册立誓守住人间火种'
            : '握紧她微凉枯瘦的手陪到天明，接过【藏息古印】立誓守住人间火种',
        visible: (s) => isSuFarewellInAct4(s),
        subtext: '与银发苏知微度过最后一个安静长夜，承接红尘守灯人之志（此后守碑十载）。',
        insightTags: ['得秘闻【太古灵潮盛衰碑】', '红尘守灯人', '心境升华'],
        effect: (s) => {
          const hadSeal = s.relics.includes('mortal_hearth_talisman');
          const canCleanseTaint =
            s.tags.includes('blood_pill_tainted') && s.alignment.righteous >= -35;
          return {
            timeMonths: 120,
            mind: hadSeal ? 26 : 22,
            worldly: 14,
            righteous: 10,
            addTruthClues: ['clue_mortal_bloodline'],
            addRelics: hadSeal ? undefined : ['mortal_hearth_talisman'],
            addTags: ['mortal_keeper'],
            removeTags: canCleanseTaint ? ['blood_pill_tainted'] : undefined,
            notice: canCleanseTaint
              ? '药炉清气与青州古碑相合，早年残烬速成丹的经脉燥伤已悄然涤尽。'
              : undefined,
            completeThreads: ['thread_act4_mortal'],
            setFlags: {
              su_zhiwei_passed: true,
              act4_mortal_truth_found: true,
              mortal_had_seal: hadSeal,
            },
            companionUpdates: {
              su_zhiwei: {
                markSeen: true,
                markDeceased: true,
                silentNotice: true,
                setStage: 4,
                chronicle: '槐阴古村静夜，银发垂暮的她将毕生心血托付于你与阿芸，带着笑意安然辞世。',
              },
            },
            logSummary: '于槐阴古村破译【太古灵潮盛衰碑】，送别安然辞世的苏知微。',
          };
        },
        outcome: [
          (s) =>
            s.flags.mortal_had_seal
              ? '她枯瘦的手覆上你腰间那枚【藏息古印】，又把枕边亲手誊抄的最后几页古碑遗册推过来。她的声音很轻，轻得像窗外将歇的山风：“医馆与药田，我都交妥阿芸了。{{name}}，等你去叩开那扇古天门时，别忘了这山脚下，还有千万盏亮着的灯。”'
              : '她枯瘦的手轻轻抬起，将一枚捂得温热的【藏息古印】放进你掌心。玉印很暖，她的指尖却已凉了。“印里刻着古碑温脉藏息的法门。”她声音轻得像将歇的山风，“{{name}}，等你去叩开那扇古天门时，把它贴身带着。别忘了山脚下，还有千万盏亮着的灯。”',
          '那一夜，你没有运功，也没有合眼。一灯如豆，炭火渐暗。你只握着她越来越轻的手，听她断断续续说起青州杏林的春雨、旧药碗，和许多年前的旧事。',
          '五更时分，山风停了。她靠在素枕上缓缓闭眼，唇边还留着一点极安稳的笑。灯花轻轻落进灯油里。她再没有醒来。天明后，你与阿芸在老桂树下立了素碑，又在槐阴谷静守校碑十载，待医馆与药田安稳，方才攥紧怀中犹温的玉印，推开山雾，重入九州。',
        ],
        outcomeContinueLabel: '怀温印辞村 · 告别槐阴',
        bridgeNote: '苏知微于槐阴静夜安然辞世，徒弟阿芸接过药炉，你怀着太古灵潮真相重返局中。',
        next: 'act4_hub',
      },
      {
        id: 'mortal_su_farewell_quiet',
        label: '不发沉重豪誓，只替她续满最后一盏热桂花茶，静静送故人走完最后一程',
        visible: (s) => isSuFarewellInAct4(s),
        subtext: '淡然澄明，心境升华，静送故人长眠老桂树下（此后守碑十载）。',
        insightTags: ['得秘闻【太古灵潮盛衰碑】', '心境大圆满'],
        effect: (s) => {
          const hadSeal = s.relics.includes('mortal_hearth_talisman');
          const canCleanseTaint =
            s.tags.includes('blood_pill_tainted') && s.alignment.righteous >= -35;
          return {
            timeMonths: 120,
            mind: hadSeal ? 28 : 26,
            worldly: 8,
            addTruthClues: ['clue_mortal_bloodline'],
            addRelics: hadSeal ? undefined : ['mortal_hearth_talisman'],
            addTags: ['mortal_keeper'],
            removeTags: canCleanseTaint ? ['blood_pill_tainted'] : undefined,
            notice: canCleanseTaint
              ? '药炉清气与青州古碑相合，早年残烬速成丹的经脉燥伤已悄然涤尽。'
              : undefined,
            completeThreads: ['thread_act4_mortal'],
            setFlags: {
              su_zhiwei_passed: true,
              act4_mortal_truth_found: true,
              mortal_had_seal: hadSeal,
            },
            companionUpdates: {
              su_zhiwei: {
                markSeen: true,
                markDeceased: true,
                silentNotice: true,
                chronicle: '静夜里你只替她温了最后一壶桂花茶，无言相伴至黎明，送她长眠老桂树下。',
              },
            },
            logSummary: '于槐阴静夜送别苏知微辞世，得【太古灵潮盛衰碑】秘闻。',
          };
        },
        outcome: [
          (s) =>
            s.flags.mortal_had_seal
              ? '你试过水温，递上那盏温热的桂花茶，又替她把洗得发白的粗布被角掖严。苏知微极浅地抿了一口，把枕边誊好的最后一卷医案放进你袖中。“{{name}}，”她看着灯影轻轻一笑，“临走前，还能看你安安稳稳坐在这里，这就够了。”'
              : '你试过水温，递上那盏温热的桂花茶，又替她把洗得发白的粗布被角掖严。苏知微极浅地抿了一口，笑着把一枚温热的【藏息古印】塞进你袖中。“就知道你不爱发什么重誓。”她看着灯影轻轻一笑，“{{name}}，临走前还能多看你这一眼，这就够了。”',
          '夜风无声。案头孤灯将残，炭炉燃至尽头，化作一捧细白冷灰。',
          '她走得很轻，没有叹息，也没有惊动檐下宿鸟，就像一瓣杏花悄然落进泥土。你在炉前静坐到天色发白，起身替她掩好柴扉，又在谷中结庐守碑十载，将那段被三千年掩埋的太古灵潮生息之理一字不漏刻入神魂。',
        ],
        outcomeContinueLabel: '轻掩柴扉 · 重返九州',
        bridgeNote: '送别苏知微并读懂【太古灵潮盛衰碑】后，你的心境澄澈如洗，再无半分迷惘。',
        next: 'act4_hub',
      },

      // ---- 其他状态（故人已逝 / 留匣相托 / 未曾结识） ----
      {
        id: 'mortal_copy_and_guard',
        label: '细拓青州古碑全文并在谷口设下护脉雾阵，护住这座山村净土',
        visible: (s) =>
          !isSuAliveAndHealthyInAct4(s) && !isSuFarewellInAct4(s),
        subtext: '以金丹之力庇护槐阴村，铭记【太古灵潮盛衰碑】与人间灯火（耗时十载）。',
        insightTags: ['得秘闻【太古灵潮盛衰碑】', '红尘守灯人'],
        effect: (s) => {
          const hadSeal = s.relics.includes('mortal_hearth_talisman');
          const suWarm =
            s.companions.su_zhiwei.met &&
            s.companions.su_zhiwei.affection >= 10 &&
            !s.flags.left_qingzhou_coldly;
          const canCleanseTaint =
            s.tags.includes('blood_pill_tainted') && s.alignment.righteous >= -35;
          return {
            timeMonths: 120,
            mind: hadSeal ? 22 : 18,
            worldly: 10,
            righteous: 10,
            addTruthClues: ['clue_mortal_bloodline'],
            addRelics: hadSeal ? undefined : ['mortal_hearth_talisman'],
            addTags: ['mortal_keeper'],
            removeTags: canCleanseTaint ? ['blood_pill_tainted'] : undefined,
            notice: canCleanseTaint
              ? '青州古碑清气涤脉，早年残烬速成丹的经脉燥伤已悄然涤尽。'
              : undefined,
            completeThreads: ['thread_act4_mortal'],
            setFlags: {
              act4_mortal_truth_found: true,
              mortal_had_seal: hadSeal,
              mortal_su_warm_at_visit: suWarm,
              mortal_was_already_passed: Boolean(
                s.flags.su_zhiwei_passed || s.companions.su_zhiwei.deceased
              ),
              ...(s.companions.su_zhiwei.met && isSuZhiweiDeceased(s)
                ? { su_zhiwei_passed: true }
                : {}),
            },
            companionUpdates:
              suWarm && !s.flags.su_zhiwei_passed && !s.companions.su_zhiwei.deceased
                ? {
                    su_zhiwei: {
                      markSeen: true,
                      chronicle: '你赴槐阴古村接过她生前托徒留下的遗物，并以金丹禁制护住了整座村落。',
                    },
                  }
                : undefined,
            logSummary: '于槐阴古村揭开【太古灵潮盛衰碑】生息之理，布阵护村承接守灯遗志。',
          };
        },
        outcome: [
          '你取宣纸墨锭将古碑全文完整拓下，又按碑中生息玄理在槐阴谷口布下一重顺应地脉的隐匿护阵，绝不让外界纷争惊扰这座安宁山村。',
          (s) => {
            if (s.flags.mortal_su_warm_at_visit) {
              const memorial = s.flags.mortal_was_already_passed ? '素碑' : '素坟';
              const age = getAgeYears(s.ageMonths);
              const bearer =
                age >= 100
                  ? '阿芸一脉传人'
                  : age >= 65
                  ? '两鬓染霜的阿芸'
                  : '阿芸';
              return s.flags.mortal_had_seal
                ? `你抚过腰间早已珍藏的【藏息古印】，又将古碑拓文与《青囊医典》定本收进书囊，向老桂树下的${memorial}深深一揖。凡尘虽短，这一份润物无声的医者仁心却比金丹更沉。`
                : `收起${bearer}捧来的那枚弥漫着淡雅桂花香的【藏息古印】与《青囊医典》定本，你向老桂树下的${memorial}深深一揖。凡尘虽短，这一份润物无声的医者仁心却比金丹更沉。`;
            }
            return s.flags.mortal_had_seal
              ? '老族长瞥见你腰间【藏息古印】印心所嵌的上古「温脉沉石」残玉，神色骤喜——与村后古碑同出一源！他起身入祠堂，双手捧出珍藏百年的前朝古笺注解并奉上热茶，待你收妥拓文细读一遍，胸中豁然洞开。'
              : '老族长见你并无修仙大能的傲慢，郑重从祠堂暗龛请出先祖传下的【藏息古印】赠予你作护身信物——印心嵌有一枚与古碑同源的上古「温脉沉石」残玉，既可敛息护神，又能温润山川地脉。你收好玉印，胸中豁然开朗。';
          },
        ],
        outcomeContinueLabel: '辞别槐阴谷 · 回归九州大局',
        bridgeNote: '你读懂太古灵潮盛衰与草木温脉之理，对九州未来生出全新筹算。',
        next: 'act4_hub',
      },
      {
        id: 'mortal_study_blindspot',
        label: '只深研碑中“藏息养脉”玄理十载入心，将其化作日后渡劫与归隐的底牌',
        visible: (s) =>
          !isSuAliveAndHealthyInAct4(s) && !isSuFarewellInAct4(s),
        subtext: '冷峻务实，将上古潮汐生息之理转化为自身的修行底蕴。',
        insightTags: ['得秘闻【太古灵潮盛衰碑】', '修为与心境并进'],
        effect: (s) => ({
          timeMonths: 120,
          mind: 16,
          might: 10,
          worldly: -6,
          addTruthClues: ['clue_mortal_bloodline'],
          completeThreads: ['thread_act4_mortal'],
          setFlags: {
            act4_mortal_truth_found: true,
            ...(s.companions.su_zhiwei.met && isSuZhiweiDeceased(s)
              ? { su_zhiwei_passed: true }
              : {}),
          },
          logSummary: '自槐阴青州古碑参悟【太古灵潮盛衰碑】藏息养脉之理，留作破局暗牌。',
        }),
        outcome: [
          '你在谷外静坐十载细研碑上太古石篆，一切骤然明了：灵潮盛衰如四季更迭，低谷之时敛息藏锋、以草木生息调和丹元，不仅可避开诸多劫煞反噬，亦能感应地脉回春的先机。',
          '记全玄理后你抹去沿途足迹悄然离谷，把这枚上古法门深藏心底。',
        ],
        outcomeContinueLabel: '暗记养脉玄理 · 悄然离村',
        bridgeNote: '你自青州古碑参透藏息养脉之理，对日后冲关元婴与俯瞰九州多了几分从容。',
        next: 'act4_hub',
      },
    ],
  },

  // ==================== 卷四四个随机奇遇事件 ====================
  rand_act4_1: {
    id: 'rand_act4_1',
    act: 'act4',
    isRandomEvent: true,
    title: '赤岭残劫',
    subtitle: '九州游历 · 山脊所见',
    location: '中州赤岭 · 雷焦山脊',
    paragraphs: [
      '巡游至赤岭荒脊时，前方天际紫雷骤歇，焦土气息刺鼻。一名须发焦黑的老散修倒在碎裂的避雷阵中，金丹已崩出三道血裂，显是冲击元婴败于最后一道天雷。',
      '见你落剑走近，老修费力递来一枚尚温的青玉简。“苦熬三百载，还是低估了元婴天雷的狂烈。”他喘息微弱，“把骨灰撒进北河。这卷渡劫手札，归道友了。”',
    ],
    choices: [
      {
        id: 'r4_1_bury',
        label: '应下临终所托，敛骨送其归河，细读那卷染血的渡劫手札',
        insightTags: ['心境大增', '正道善果', '渡劫经验'],
        effect: {
          mind: 10,
          righteous: 8,
          renown: 4,
          setFlags: { read_thunder_notes: true },
        },
        outcome: [
          '你依言替老修收拢遗骨，迎着晚风撒入滚滚北河。摊开那枚青玉简，里头一笔一划记尽了元婴天雷落下的节奏与引雷偏移之法，字字皆是以命换来的经验。',
          '收好玉简回头再看焦黑山脊，你对自己即将到来的碎丹雷劫多了三分把握。',
        ],
        outcomeContinueLabel: '收好手札 · 继续行程',
        bridgeNote: '厚葬赤岭渡劫失败的老散修，得其染血手札，对元婴天雷多了几分警醒。',
        next: '__RETURN__',
      },
      {
        id: 'r4_1_plunder',
        label: '趁其丹元尚未散尽，强摄残余金丹灵粹与乾坤袋',
        insightTags: ['200 灵石', '修为提升', '偏魔煞'],
        effect: {
          spiritStones: 200,
          might: 8,
          righteous: -12,
        },
        outcome: [
          '你神色未动，指尖凝出一道聚元诀，将老修破损金丹中最后几缕精纯丹元尽数炼化入体，顺手摘下他腰间藏有二百块灵石的乾坤袋。',
          '灵潮低谷本就弱肉强食，活下来的人才配替死者叩开下一重关。',
        ],
        outcomeContinueLabel: '收袋离岭 · 折返别院',
        bridgeNote: '在赤岭收下陨落散修的残余丹元与灵石，修为微增，心底更添几分冷峭。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act4_2: {
    id: 'rand_act4_2',
    act: 'act4',
    isRandomEvent: true,
    title: '浅脉迁客',
    subtitle: '九州游历 · 低潮众生',
    location: '青东官道 · 废弃驿站',
    paragraphs: [
      '青州东境一条小型灵脉昨夜彻底转浅，几十名依附矿镇谋生的低阶散修拖家带口西迁，却在破驿外被一伙骄横的私矿护卫拦住去路。领头的筑基管事冷笑着逼他们交出最后两箱【金脉灵砂】抵充「迁矿过路银」。',
      '人群里哭声压抑，却无人敢向矿卫拔剑。你御风掠过官道，衣袂尚未落地，那名管事已察觉金丹灵压，脸色瞬间发白。',
    ],
    choices: [
      {
        id: 'r4_2_protect',
        label: '现身斥退矿卫，护送这批散修渡过荒坡',
        insightTags: ['正道威望', '心境与人望', '获赠灵砂'],
        effect: {
          righteous: 10,
          renown: 10,
          mind: 5,
          grantMarketGoods: [{ goodId: 'golden_vein_sand', qty: 1, unitCost: 0 }],
        },
        outcome: [
          '只一眼。金丹威压顺着视线坠落，管事与十余名矿卫丢下长戟抱头鼠窜，领头白发老散修颤巍巍捧出一袋上佳【金脉灵砂】硬塞进你袖里，说是全镇人凑齐的谢礼。',
          '一路目送车队平安踏上中州官道，听着身后此起彼伏的叩谢声，你胸口久违地暖了一分。',
        ],
        outcomeContinueLabel: '收好谢礼 · 返归别院',
        bridgeNote: '官道斥退欺民矿卫，获散修赠予一袋【金脉灵砂】，声名传遍青东。',
        next: '__RETURN__',
      },
      {
        id: 'r4_2_buy_low',
        label: '顺手替他们解围，花一百八十灵石低价吃下全部两箱【金脉灵砂】',
        subtext: '以现银助流民脱困，趁低收下两份紧俏矿货。',
        requirement: { minSpiritStones: 180, lockReason: '需灵石 180' },
        insightTags: ['180 灵石低价囤货', '得金脉灵砂×2'],
        effect: {
          spiritStones: -180,
          worldly: 6,
          renown: 4,
          grantMarketGoods: [{ goodId: 'golden_vein_sand', qty: 2, unitCost: 90 }],
        },
        outcome: [
          '你挥袖吓退矿卫，又爽快点出一百八十块现成灵石买下他们沉重的矿箱：“带着重货走夜路只会再招劫匪，换成轻便灵石好安家。”散修们千恩万谢，你也以近乎半价收了两份紧俏灵砂。',
          '算盘与人情两头俱妥，你满意地收好矿箱继续前行。',
        ],
        outcomeContinueLabel: '携货离驿 · 返回别院',
        bridgeNote: '于青东驿站低价收入两份【金脉灵砂】，转手黑市必有厚利。',
        next: '__RETURN__',
      },
      {
        id: 'r4_2_ignore',
        label: '灵潮低谷处处皆有争执，不涉闲事，借世态磨砺自身冷铁道心',
        insightTags: ['冷眼出世', '修为与心境大增'],
        effect: {
          worldly: -6,
          mind: 9,
          might: 6,
        },
        outcome: [
          '你敛去气息自云端一掠而过，反借脚下纷争反复推演金丹杀招。灵潮转折在即，救得了一支车队，救不了整座九州。唯有尽快踏破元婴，才谈得上改写棋局。',
        ],
        outcomeContinueLabel: '穿云离去 · 归回居所',
        bridgeNote: '冷眼掠过青东驿站纷争，你愈发坚定了先求自身破境的念头。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act4_3: {
    id: 'rand_act4_3',
    act: 'act4',
    isRandomEvent: true,
    title: '渡口暗杀',
    subtitle: '九州游历 · 暗桩杀手',
    location: '沧江古渡 · 浓雾孤舟',
    paragraphs: [
      '浓雾锁江，渡舟行至江心时，船舱暗板骤然炸裂！三名身披灰袍、周身溢着燥烈残烬药息的金丹暗卫同时扑出，剑阵封死前后水面，杀招直指你的丹田。',
      (s) =>
        s.flags.act4_chamber_collapsed
          ? '领头暗卫嗓音沙哑如砂石摩擦：“天机七十二城囤矿商脉虽溃，余部仍奉死令：凡坏截灰囤矿大计者，金丹亦斩！”'
          : '领头暗卫嗓音沙哑如砂石摩擦：“天机激进执事密令，凡坏囤矿截灰大计者，金丹亦斩！”',
    ],
    choices: [
      {
        id: 'r4_3_fight',
        label: '正面催动金丹剑势破阵反杀，搜缴暗卫身上的暗花赏金',
        insightTags: ['修为大涨', '得 240 灵石', '威名远播'],
        effect: {
          might: 10,
          spiritStones: 240,
          renown: 8,
        },
        outcome: [
          '你反手祭出护体丹光硬震开第一波剑网，借江面水汽凝剑反扑。三名暗卫原是靠掺杂星灰的残烬速成丹强催上来的虚浮金丹，交手不到五十合便露出根基不稳的破绽，被你逐一击落江心。',
          '从暗卫怀里摸出折合二百四十灵石的上品灵晶与半纸未燃尽的截杀密令，你踩着碎舟踏浪登岸，衣襟只沾了几点寒雾。',
        ],
        outcomeContinueLabel: '踏浪登岸 · 返回别院',
        bridgeNote: '沧江渡口反杀三名天机暗卫，缴获二百余块灵石，更印证了速成丹之弊。',
        next: '__RETURN__',
      },
      {
        id: 'r4_3_outwit',
        label: '以灵识引爆船底禁制借雾脱身，顺手反向追踪他们的接应暗桩',
        insightTags: ['心境与情报', '灵石 150'],
        effect: {
          mind: 10,
          spiritStones: 150,
          renown: 5,
        },
        outcome: [
          '你不与暗卫硬拼消耗，指尖弹出一道火符炸沉孤舟，趁滚滚白雾绕至北岸，反倒摸进了他们留在荒庙里的接应暗桩，顺手卷走一百五十块备用灵石与沿江联络名册。',
          '等三名暗卫湿淋淋爬上岸时，荒庙早已人去楼空。',
        ],
        outcomeContinueLabel: '收好名册 · 悄然离渡',
        bridgeNote: '沧江浓雾中巧破暗卫合围，还反抄了一处激进商徒暗桩。',
        next: '__RETURN__',
      },
    ],
  },

  rand_act4_4: {
    id: 'rand_act4_4',
    act: 'act4',
    isRandomEvent: true,
    title: '古市残炉',
    subtitle: '九州游历 · 残镇奇珍',
    location: '西麓旧药镇 · 废丹铺',
    paragraphs: [
      '古药镇快散市了。灵潮转浅，老丹铺贱卖最后一批压箱杂物，墙角那只裂了半边耳的蒙尘青铜丹炉却透出一缕不属于今世丹方的沉静松脂香。',
      '老掌柜叹气道，只需一百四十灵石便连炉带底灰一并打包卖走，权当盘缠回乡养老。',
    ],
    choices: [
      {
        id: 'r4_4_buy',
        label: '花一百四十灵石买下残炉，仔细剖开炉底凝结的古药层',
        requirement: { minSpiritStones: 140, lockReason: '需灵石 140' },
        insightTags: ['耗 140 灵石', '得【凝神琥珀】×1', '心境大涨'],
        effect: {
          spiritStones: -140,
          mind: 8,
          grantMarketGoods: [{ goodId: 'soul_amber', qty: 1, unitCost: 140 }],
        },
        outcome: [
          '老掌柜千恩万谢收下盘缠离去。你运起金丹灵火缓缓烘化炉底百年药垢，果真从夹层里剥出一块鸽蛋大小的【凝神琥珀】，里头封着一缕温润古息，单论市价便远超买价。',
          '残炉虽碎，这趟顺手觅得遗珍倒是稳赚不赔。',
        ],
        outcomeContinueLabel: '收妥琥珀 · 离开古镇',
        bridgeNote: '在废弃药镇的残炉里剖出一枚【凝神琥珀】，暗喜眼力未钝。',
        next: '__RETURN__',
      },
      {
        id: 'r4_4_appraise',
        label: '凭采药或商道眼力替老掌柜点破暗宝，分取四成鉴宝佣金与残炉丹方',
        visible: (s) =>
          s.tags.includes('origin_herbalist') ||
          s.tags.includes('merchant_fame') ||
          s.tags.includes('merchant_manual'),
        insightTags: ['出身/商名专属', '零花费赚 260 灵石', '心境与正道声望'],
        effect: {
          spiritStones: 260,
          mind: 8,
          renown: 10,
          righteous: 6,
        },
        outcome: [
          '你只轻敲炉底三下，便教老掌柜取来铁凿剥出夹层里的暗金琥珀。行商客商闻讯当场竞价疯抢，老掌柜激动得热泪盈眶，硬按行规奉上二百六十块灵石鉴宝佣金，又将丹炉夹层附带的一页前朝养神丹方双手相赠。',
          '既成人之美又得厚酬与丹道见识，你笑着挥手别过古镇。',
        ],
        outcomeContinueLabel: '揣好谢银 · 返归别院',
        bridgeNote: '在废药镇替老掌柜点破残炉藏宝，赢得一声赞誉与二百余块谢银。',
        next: '__RETURN__',
      },
      {
        id: 'r4_4_leave',
        label: '旧市赝品居多，不多耗灵石，转身离开',
        insightTags: ['稳妥惜石', '心境微升'],
        effect: { mind: 3 },
        outcome: [
          '如今冲关元婴在即，每一块灵石都要留在刀刃上。你拍去袖间药灰，径直御剑返程。',
        ],
        outcomeContinueLabel: '折返别院',
        bridgeNote: '逛过西麓废弃药镇，越发体会到灵潮低谷里的世道变迁。',
        next: '__RETURN__',
      },
    ],
  },

  // ==================== 卷四高潮：碎丹成婴 + 元婴天雷（三阶互动渡劫） ====================
  act4_nascent_gate: {
    id: 'act4_nascent_gate',
    act: 'act4',
    title: '碎丹成婴',
    subtitle: '卷四高潮 · 元婴天雷',
    location: '绝巅雷台 · 九霄劫云下',
    checkpoint: true,
    checkpointLabel: '卷四高潮 · 碎丹成婴渡雷劫',
    tribulationStage: {
      gate: 'nascent_soul',
      step: 1,
      totalSteps: 3,
      stageLabel: '一阶 · 碎丹引雷',
    },
    paragraphs: [
      {
        when: () => true,
        text: '{{year}}，今岁{{age}}岁的{{name}}独坐绝巅青石台。丹田之内，那粒温养多年的金丹嗡鸣震颤，表面已浮出第一道细密金纹，炽热元气几欲破壳而出。',
        again: '{{year}}，今岁{{age}}岁的{{name}}再登绝巅青石台，凝神内视丹田金丹。',
      },
      {
        when: () => true,
        text: (s) =>
          s.truthClues.length >= 3
            ? '头顶六十里雷云倒卷成涡，紫白电光在云隙间翻滚长鸣。这是下界修士踏入元婴老祖之境必经的「元婴天雷」。如今你已窥破三千年灵潮与星海一隅，抬头望进雷云深处，隐约仿佛能听见天门彼岸域外罡风的浩瀚呼啸。'
            : '头顶六十里雷云倒卷成涡，紫白电光在云隙间翻滚长鸣。这是下界修士踏入元婴老祖之境必经的「元婴天雷」。望进雷云翻涌的九霄深处，天地威压浩瀚如海，容不得半点心浮气躁。',
        again: '头顶六十里雷云倒卷成涡，紫白电光翻滚长鸣。',
      },
      {
        when: (s) => Boolean(s.flags.read_thunder_notes),
        text: '临雷之前，当年在赤岭厚葬老散修换来的渡劫手札在识海里逐字浮现。紫雷落下的间隔与引雷偏移关窍历历在目，替你稳下了三分心神。',
      },
      {
        when: () => true,
        text: (s) =>
          s.truthClues.length >= 3
            ? '碎丹成功，法身初成，寿近千载，方有资格在星潮转折之际直面古天门。稍有差池，便是丹碎魂销，化作绝巅一捧劫灰。'
            : '碎丹成功，法身初成，寿近千载，方能立身于九州风云之巅。稍有差池，便是丹碎魂销，化作绝巅一捧劫灰。',
        again: '',
      },
      (s) => {
        const dh = s.flags.dao_heart;
        if (dh === 'seek_truth') return '雷音压顶，你却只想着看清云层背后究竟藏着怎样的星海天地。';
        if (dh === 'seek_longevity') return '雷音压顶，千载寿元就在眼前，绝不许半途折翼。';
        if (dh === 'seek_fortune') return '雷音压顶，只有跨过这一关，才配把九州商序彻底攥进手里。';
        if (dh === 'protect_one') return '雷音压顶，唯有站得更高，才能护住山脚下那点人间灯火。';
        return null;
      },
      '你收摄万念，决意以何种依仗劈开这道雷劫？',
    ],
    choices: [
      // 途径一：消耗太阴育婴莲
      {
        id: 'nascent_lotus_path',
        label: '吞服【太阴育婴莲】，以九瓣霜莲护佑元婴初成、化解大半雷火',
        visible: (s) => s.relics.includes('nascent_lotus'),
        requirement: {
          minMind: 125,
          lockReason: '驾驭太阴育婴莲须心境定力 ≥ 125',
        },
        subtext: '正统丹宝途径：消耗【太阴育婴莲】且须心境 ≥ 125，稳固起势迎战三阶元婴天雷。',
        blindSubtext: '正统丹宝途径：消耗【太阴育婴莲】且须心境足够沉稳，稳固起势迎战三阶元婴天雷。',
        insightTags: ['正统丹宝', '消耗【太阴育婴莲】', '启三阶元婴天劫'],
        effect: (s): ChoiceEffect => {
          const retreatMonths = nascentRetreatMonths(300);
          const thunderBonus = s.flags.read_thunder_notes ? 6 : 0;
          return {
            timeMonths: 0,
            removeRelics: ['nascent_lotus'],
            might: 10,
            mind: 10,
            setFlags: {
              nascent_method: 'lotus',
              nascent_retreat_months: retreatMonths,
              nascent_guardian_ready: false,
            },
            tribulationUpdate: {
              start: {
                gate: 'nascent_soul',
                totalSteps: 3,
                initialStability: 58 + thunderBonus,
                approach: 'lotus',
                note: '太阴育婴莲化霜泉护脉碎丹',
              },
            },
            logSummary: '服下【太阴育婴莲】碎丹引雷，太阴霜华护住丹心迎向天雷淬婴。',
          };
        },
        outcome: [
          '九瓣霜莲入口化作一汪太阴灵泉，裹住欲裂的金丹。第一声清越碎裂响彻丹田，紫白雷柱随即撕裂长空直落绝巅！',
          '霜莲清光挡下初雷锋芒，更狂烈的第二重天雷淬婴之劫已在头顶翻滚聚势！',
        ],
        outcomeContinueLabel: '霜莲护脉 · 迎天雷淬婴',
        next: 'act4_nascent_trib_2',
      },

      // 途径二：羁绊伴侣结阵护法
      {
        id: 'nascent_companion_guard',
        label: (s) => {
          const guards = getNascentGuardians(s);
          if (guards.length === 0) return '请生死知己结阵护法，共渡元婴天雷';
          const names = guards.map(getGuardianDisplayName).join('、');
          return guards.length > 1
            ? `请${names}联手在雷圈外结阵护法，为你分担九霄雷威`
            : `请${names}在雷圈外结阵护法，为你分担九霄雷威`;
        },
        visible: (s) => getNascentGuardians(s).length > 0,
        subtext: '患难同舟，有人守在雷阵之外替你压住余雷，大幅提升元婴渡劫稳度。',
        insightTags: ['伴侣护道', '深厚羁绊', '启三阶元婴天劫'],
        effect: (s): ChoiceEffect => {
          const guards = getNascentGuardians(s);
          const companionUpdates: Record<
            string,
            {
              markSeen: boolean;
              affectionDelta: number;
              chronicle: string;
              chronicleAtStartYear: boolean;
            }
          > = {};
          if (guards.includes('cang_ming')) {
            companionUpdates.cang_ming = {
              markSeen: true,
              affectionDelta: 12,
              chronicleAtStartYear: true,
              chronicle:
                guards.length > 1
                  ? '渡碎丹雷劫之夜，重获真身的他持剑镇守雷圈北口，与同道合势劈散偏雷，护你安然入关稳固元婴。'
                  : '渡碎丹雷劫之夜，重获真身的他持剑独守雷圈外围，硬斩三道偏雷，护你安然入关稳固元婴。',
            };
          }
          if (guards.includes('shen_qingshuang')) {
            companionUpdates.shen_qingshuang = {
              markSeen: true,
              affectionDelta: 12,
              chronicleAtStartYear: true,
              chronicle:
                guards.length > 1
                  ? '渡碎丹雷劫之夜，她持霜剑守住西南阵眼，与诸同道齐力劈散外溢雷火，护你安然入关稳固元婴。'
                  : '渡碎丹雷劫之夜，她一身白衣仗剑立于阵外，以无垢霜剑劈散外溢雷火，护你安然入关稳固元婴。',
            };
          }
          if (guards.includes('xie_wujiu')) {
            companionUpdates.xie_wujiu = {
              markSeen: true,
              affectionDelta: 12,
              chronicleAtStartYear: true,
              chronicle:
                guards.length > 1
                  ? '渡碎丹雷劫之夜，他祭出数十面避雷玄盾封死外围阵角，与同道联手挡下四方窥伺，护你安然入关稳固元婴。'
                  : '渡碎丹雷劫之夜，他散尽数十面珍藏避雷玄盾亲镇阵角，挡下四方窥伺与余雷，护你安然入关稳固元婴。',
            };
          }
          if (guards.includes('su_zhiwei')) {
            companionUpdates.su_zhiwei = {
              markSeen: true,
              affectionDelta: 12,
              chronicleAtStartYear: true,
              chronicle:
                '渡碎丹雷劫之夜，青囊证道的她燃起百草护神清香稳住阵心生机，为你抚平经脉雷火，护你安然步入元婴。',
            };
          }
          const retreatMonths = nascentRetreatMonths(288);
          const thunderBonus = s.flags.read_thunder_notes ? 6 : 0;
          return {
            timeMonths: 0,
            might: 10,
            mind: 10,
            setFlags: {
              nascent_method: 'companion_guard',
              nascent_guardian: guards[0] ?? 'ally',
              nascent_guardians_csv: guards.join(','),
              nascent_guardian_ready: true,
              nascent_retreat_months: retreatMonths,
            },
            tribulationUpdate: {
              start: {
                gate: 'nascent_soul',
                totalSteps: 3,
                initialStability: 56 + thunderBonus + Math.min(8, guards.length * 3),
                approach: 'companion_guard',
                note: '至交故人结阵护法压住外围雷势',
              },
            },
            companionUpdates,
            logSummary: '得至交故人结阵护法碎丹引雷，安稳迎向元婴第二劫。',
          };
        },
        outcome: [
          (s) => {
            const csv = String(s.flags.nascent_guardians_csv ?? '');
            const guards = csv ? (csv.split(',') as NascentGuardianId[]) : [];
            if (guards.length >= 2) {
              const beats: string[] = [];
              if (guards.includes('cang_ming')) {
                beats.push('苍溟玄青古袍仗剑劈开当头落下的三道偏雷，朗笑喝散劫云');
              }
              if (guards.includes('shen_qingshuang')) {
                beats.push('沈清霜白衣镇守西南阵眼，寒霜剑光寸步不让斩碎四散电弧');
              }
              if (guards.includes('xie_wujiu')) {
                beats.push('谢无咎祭出三十六面避雷玄盾封死绝壁退路，顺手将暗中窥伺的宵小震下悬崖');
              }
              if (guards.includes('su_zhiwei')) {
                beats.push('苏知微立于青石炉畔催动青囊生息清气，化作绵柔药雾护住你周身经脉');
              }
              return `雷云压顶刹那，绝巅外缘数道气机同时冲霄而起。${beats.join('。')}。向来各怀锋芒的几人竟在这一夜背脊相照，替你硬生生撑出一片风雨不透的渡劫净地！`;
            }
            const guard = s.flags.nascent_guardian;
            if (guard === 'cang_ming') {
              return '雷云压顶刹那，玄青古袍与长剑冲天而起！苍溟立在雷圈边缘朗声大笑，三千年前的古剑尊剑意横扫长空，硬生生替你劈散三道最凶猛的偏雷：“专心碎丹！九霄降下的这道劫雷，本座替你挡着！”';
            }
            if (guard === 'shen_qingshuang') {
              return '白衣胜雪，沈清霜持剑静立雷台西南阵眼。每当劫雷余波掀向你灵台，一道清冽霜光便后发先至将其斩碎。她肩头衣袖已被电弧灼焦，眼神却始终落在你身上，半寸未移。';
            }
            if (guard === 'su_zhiwei') {
              return '雷云压顶之际，青囊证道的苏知微在阵眼外燃起三盏草木生息灯。清润药气如春雨拂过焦岩，每当雷火震伤你的经脉，温润生机便立刻替你抚平灼痛。她静静立在雷光边缘，唇角含着一如当年杏林初见时的安稳笑意。';
            }
            return '谢无咎摇扇立在崖外。抬手洒出三十六面避雷金盾锁死四方地脉，反袖又将两名偷袭宵小震落绝壁。“放心破境。外头这些苍蝇和雷弧，我都替你记账上了！”';
          },
          '有这股毫无保留的托付压阵，丹壳轰然裂开一线，天心主雷旋即翻涌而下——第二重天雷淬婴之劫近在咫尺！',
        ],
        outcomeContinueLabel: '同心迎雷 · 入天雷淬婴',
        next: 'act4_nascent_trib_2',
      },

      // 途径三：重金与灵脉大阵泄雷
      {
        id: 'nascent_wealth_array',
        label: (s) =>
          s.relics.includes('spirit_vein_deed')
            ? '凭【九州灵脉契】调动地气并耗费三百五十灵石布设避雷大阵，以财力硬泄天雷'
            : '凭商道阵理豪掷五百二十灵石买断九宫避雷阵盘，铺平结婴之路',
        visible: (s) =>
          s.relics.includes('spirit_vein_deed') ||
          s.tags.includes('merchant_fame') ||
          s.tags.includes('dark_market_broker') ||
          s.tags.includes('alliance_envoy') ||
          s.mind >= 145,
        requirement: {
          custom: (s) => {
            const cost = s.relics.includes('spirit_vein_deed') ? 350 : 520;
            return s.spiritStones >= cost
              ? { ok: true }
              : { ok: false, reason: `需灵石 ${cost} 布设避雷大阵` };
          },
        },
        subtext: '商道/阵道专属：须握有【九州灵脉契】或具备商名/客卿/心境≥145 阵理方可布阵泄雷。',
        blindSubtext: '商道/阵道专属：须握有【九州灵脉契】，或具备商名/客卿身份，或以沉稳心境通晓阵理，方可布阵泄雷。',
        insightTags: ['商道/阵道专属', '消耗巨额灵石', '启三阶元婴天劫'],
        effect: (s): ChoiceEffect => {
          const hasDeed = s.relics.includes('spirit_vein_deed');
          const retreatMonths = nascentRetreatMonths(324);
          const thunderBonus = s.flags.read_thunder_notes ? 6 : 0;
          return {
            timeMonths: 0,
            spiritStones: hasDeed ? -350 : -520,
            might: 10,
            mind: 8,
            setFlags: {
              nascent_method: 'wealth_array',
              nascent_retreat_months: retreatMonths,
              nascent_guardian_ready: false,
            },
            tribulationUpdate: {
              start: {
                gate: 'nascent_soul',
                totalSteps: 3,
                initialStability: 54 + thunderBonus,
                approach: 'wealth_array',
                note: '九宫避雷大阵导入地脉泄去初雷',
              },
            },
            logSummary: '以重金与避雷大阵硬泄初重天雷，碎丹起势迎向天雷淬婴。',
          };
        },
        outcome: [
          '折合数百灵石的上品灵晶嵌入九宫铜柱，在绝巅撑起一座金碧辉煌的泄雷巨阵。狂暴初雷劈落之际十之七八被导入地下焦岩，丹壳应声绽裂，第二重天雷淬婴随即压顶！',
        ],
        outcomeContinueLabel: '稳守阵心 · 迎天雷淬婴',
        next: 'act4_nascent_trib_2',
      },

      // 途径四：玄渊煞雷
      {
        id: 'nascent_blood_demon',
        label: '引胸中玄渊煞气逆吞九霄天雷，以雷淬婴、搏霸道大成',
        visible: (s) =>
          s.alignment.righteous <= -15 || s.tags.includes('demonic_sovereign'),
        subtext: (s) =>
          `【极险】以霸道煞气生吞九霄紫雷，若心境不足 145（当前 ${s.mind}），必遭雷火与心魔反噬陨落。`,
        blindSubtext: (s) =>
          `【极险】以霸道煞气生吞九霄紫雷。${
            s.mind >= 145
              ? '以你眼下的心境，尚能镇住雷火与心魔。'
              : '你眼下心境不稳，必遭雷火与心魔反噬陨落。'
          }`,
        insightTags: (s) => [
          '玄渊霸道专属',
          `需心境≥145（当前 ${s.mind}）`,
          '高风险陨落',
        ],
        effect: (s): ChoiceEffect => {
          if (s.mind < 145) {
            return {
              timeMonths: 0,
              righteous: -18,
              setFlags: { nascent_method: 'blood_demon_fail' },
              tribulationUpdate: null,
              logSummary: '碎丹渡劫时强引玄渊煞雷入体，心境难御反噬，终遭雷火与心魔吞没。',
            };
          }
          const retreatMonths = nascentRetreatMonths(300);
          const thunderBonus = s.flags.read_thunder_notes ? 6 : 0;
          return {
            timeMonths: 0,
            might: 16,
            righteous: -18,
            setFlags: {
              nascent_method: 'blood_demon',
              nascent_retreat_months: retreatMonths,
              nascent_guardian_ready: false,
            },
            tribulationUpdate: {
              start: {
                gate: 'nascent_soul',
                totalSteps: 3,
                initialStability: 48 + thunderBonus,
                approach: 'blood_demon',
                note: '以玄渊霸气生吞初重紫雷碎丹',
              },
            },
            logSummary: '以玄渊霸气硬吞初重元婴天雷碎开丹壳，直面天雷淬婴。',
          };
        },
        outcome: [
          (s) =>
            s.flags.nascent_method === 'blood_demon_fail'
              ? '你张口吞下第一道赤紫劫雷，滚烫雷火瞬间引爆体内积郁多年的戾气！识海深处泛起无数猩红裂纹，你的心境防线在轰鸣声中溃散，神智被无尽雷火寸寸吞没。'
              : '墨紫雷雾迎着九霄紫雷扶摇直上！你放开经脉将初重天雷生吞入腹，借狂暴雷火劈开金丹旧壳。更炽烈的天心劫雷旋即在云涡中蓄满威势！',
        ],
        outcomeContinueLabel: (s) =>
          s.flags.nascent_method === 'blood_demon_fail'
            ? '坠入雷火劫灰 · 展卷终局'
            : '傲立雷涡 · 迎天雷淬婴',
        next: (s) =>
          s.flags.nascent_method === 'blood_demon_fail'
            ? 'ending_blood_demon'
            : 'act4_nascent_trib_2',
      },

      // 途径五：无宝硬冲兜底（始终解锁）
      {
        id: 'nascent_bare_force',
        label: '不假丹宝阵势，独身碎丹硬扛元婴天雷，全凭自身底蕴争一条生路',
        subtext: (s) => {
          const req = s.flags.read_thunder_notes ? 325 : 340;
          return `零消耗硬冲：修为与心境满 500 起手不受伤，${req} 至 499 须带伤强渡，低于 ${req} 则碎丹身陨（当前 ${s.might + s.mind}）。次劫压势，稳度先折 ${TRIBULATION_SHOCK.nascent_soul}。`;
        },
        blindSubtext: (s) => {
          const req = s.flags.read_thunder_notes ? 325 : 340;
          const total = s.might + s.mind;
          return `零消耗硬冲：${
            total >= 500
              ? hintBareStart(s, 'nascent_soul', getNascentBareStart(s, true))
              : total >= req
              ? '你眼下底蕴只够带伤强渡，凶险未卜。'
              : '你眼下底蕴尚浅，贸然强冲必致碎丹身陨。'
          }`;
        },
        insightTags: (s) => {
          const req = s.flags.read_thunder_notes ? 325 : 340;
          return [
            '零消耗硬冲',
            `无伤≥500 / ${req}~499险起（当前${s.might + s.mind}）`,
            ...(s.flags.read_thunder_notes ? ['赤岭手札助劫'] : ['背水强冲']),
          ];
        },
        effect: (s): ChoiceEffect => {
          const req = s.flags.read_thunder_notes ? 325 : 340;
          const total = s.might + s.mind;
          if (total < req) {
            return {
              timeMonths: 0,
              setFlags: { nascent_method: 'bare_force_fail', nascent_bare_injured: false },
              tribulationUpdate: null,
              logSummary: '无宝无阵强行碎丹迎劫，底蕴终差一筹，折戟于绝巅九霄天雷之下。',
            };
          }
          const strong = total >= 500;
          const retreatMonths = nascentRetreatMonths(360);
          return {
            timeMonths: 0,
            might: strong ? 8 : -2,
            mind: strong ? 6 : 2,
            setFlags: {
              nascent_method: strong ? 'bare_force' : 'bare_force_injured',
              nascent_bare_injured: !strong,
              nascent_guardian_ready: false,
              nascent_retreat_months: retreatMonths,
            },
            tribulationUpdate: {
              start: {
                gate: 'nascent_soul',
                totalSteps: 3,
                initialStability: getNascentBareStart(s, strong),
                approach: strong ? 'bare_force' : 'bare_force_injured',
                note: strong ? '孤身硬扛初雷碎丹起势' : '带伤硬撼初雷，经脉微颤',
              },
            },
            logSummary: strong
              ? '孤身碎丹硬扛初重元婴天雷，顶着焦烟迎向第二重天雷淬婴。'
              : '带伤强行碎丹迎劫，勉力锁住元婴雏形步入第二重天雷。',
          };
        },
        outcome: [
          (s) =>
            s.flags.nascent_method === 'bare_force_fail'
              ? '无丹护脉，无阵泄雷，你只凭肉身与金丹硬接第一重紫雷，经脉便寸寸焦裂。第三道劫雷轰落时，元婴雏形在丹田发出一声悲鸣，彻底溃散。终究差了半筹底蕴。'
              : s.flags.nascent_bare_injured
              ? '紫雷当头劈落，烧焦一身{{robe}}、震裂侧脉，你呕血捏碎金丹旧壳逼出元婴雏形！云海深处第二重天雷已蓄势待发。'
              : '无宝无阵，唯有一口不屈道心！你在初雷轰鸣中亲手震裂金丹旧壳，元婴雏形在雷光里昂首睁目，迎向更为凌厉的第二重天雷淬婴。',
        ],
        outcomeContinueLabel: (s) =>
          s.flags.nascent_method === 'bare_force_fail'
            ? '道途折戟 · 展卷终局'
            : '浴雷昂首 · 迎天雷淬婴',
        next: (s) =>
          s.flags.nascent_method === 'bare_force_fail'
            ? 'ending_fallen_path'
            : 'act4_nascent_trib_2',
      },
      {
        id: 'nascent_slow_grind',
        label: '暂不引雷，在绝巅洞窟枯坐六十载，拿金丹寿元硬磨底蕴',
        subtext: '零灵石枯坐一甲子换取修为与心境各十点（本卷限一回）。若寿元耗尽仍未成婴，便会坐化老死。',
        blindSubtext: '零灵石枯坐一甲子，修为与心境皆有所进益（本卷限一回）。若寿元耗尽仍未成婴，便会坐化老死。',
        requirement: {
          maxUsesInAct: {
            key: 'nascent_slow_grind',
            max: 1,
            reason: '星潮转折将至，绝巅闭死关至多一轮，再滞恐错过大势。',
          },
        },
        insightTags: ['耗寿六十载', '本卷限一回', '零花费换底蕴', '慎防寿尽大限'],
        effect: {
          timeMonths: 720,
          might: 10,
          mind: 10,
          trackActionKey: 'nascent_slow_grind',
          logSummary: '于绝巅石窟枯坐一甲子水磨金丹，拿六十年寿元换来几分冲婴底气。',
        },
        outcome: [
          '雷云聚了又散，山风吹老六十载春秋。你在冰冷石窟里反复打磨丹壳，把每一丝杂念压进沉寂岁月。',
          (s) =>
            `出窟时松柏已换新茬。丹元厚了半分，距${toChineseYearNumber(s.lifespanYears)}载大限又逼近了一大截。`,
        ],
        outcomeContinueLabel: '收功下台 · 返归别院',
        bridgeNote: '绝巅枯坐一甲子归来，丹元稍厚，寿元却已折去六十年。',
        next: 'act4_hub',
      },
      {
        id: 'nascent_back',
        label: '暂缓成婴，退回别院再作筹备',
        next: 'act4_hub',
      },
    ],
  },

  act4_nascent_trib_2: {
    id: 'act4_nascent_trib_2',
    act: 'act4',
    title: '天雷淬婴',
    subtitle: '卷四 · 元婴第二劫',
    location: '绝巅雷台 · 紫雷重幕',
    tribulationStage: {
      gate: 'nascent_soul',
      step: 2,
      totalSteps: 3,
      stageLabel: '二阶 · 天雷淬婴',
    },
    paragraphs: [
      '破碎金丹化作一团炽白灵光在气海剧烈吞吐，九霄劫云深处垂落七道粗如水桶的紫白主雷。这是元婴天劫最为猛烈的淬婴之雷——既要借雷火涤尽凡胎余浊，又须护住初生元婴灵识不被震散。',
      (s) => describeTribulationOmen(s, 'nascent_soul'),
      '该泄、该养，还是该守，须在下一道主雷落地之前看清。',
    ],
    choices: [
      {
        id: 'nascent_trib2_method',
        label: (s) => {
          const def = getCultivationMethodDef(s);
          return def
            ? `祭出《${def.name}》专属破劫解招【${def.tribulationMoveName}】，迎雷涤婴稳住法身`
            : '催动真元迎雷稳住法身';
        },
        subtext: (s) => {
          const def = getCultivationMethodDef(s);
          return def
            ? `本命功法解招：${def.tribulationMoveDesc}${describeMethodAnswer(s)}`
            : '稳步抵御雷劫。';
        },
        visible: (s) => Boolean(getCultivationMethodDef(s)),
        insightTags: (s) => ['本命功法破雷', getAnswerTag(s, 'nascent_soul', getMethodAnswer(s))],
        effect: (s): ChoiceEffect => {
          const gain = 30 + getMethodTribulationBonus(s);
          const def = getCultivationMethodDef(s);
          return {
            mind: 4,
            tribulationUpdate: answerTribulation(
              s,
              'nascent_soul',
              getMethodAnswer(s),
              gain,
              def ? `以【${def.tribulationMoveName}】抗下主雷` : '稳住主雷'
            ),
          };
        },
        outcome: [
          (s) => {
            const def = getCultivationMethodDef(s);
            return def
              ? `你长啸一声，将百年参悟的《${def.name}》催至极致！一式【${def.tribulationMoveName}】逆冲九霄，迎头撞进狂暴紫雷！`
              : '你全力催动真元拆散紫雷，护住了初生法身。';
          },
          (s) => describeAnswerEcho(s, 'nascent_soul', getMethodAnswer(s)),
          '雷幕渐歇，天地忽寂，最后一重神魂凝婴之劫悄然迫近。',
        ],
        outcomeContinueLabel: '收束雷光 · 迎神魂凝婴',
        next: 'act4_nascent_trib_3',
      },
      {
        id: 'nascent_trib2_relic',
        label: '祭起洞府温养过的随身奇物镇守天灵，借器灵温润之气护养元婴',
        subtext: '养隙之法：洞府温养专属，温养阶次愈高，护持愈稳。',
        visible: (s) => getMaxNurturedRelicLevel(s).level >= 1,
        insightTags: (s) => ['温养法宝抗雷', getAnswerTag(s, 'nascent_soul', 'crack')],
        effect: (s): ChoiceEffect => {
          const { level } = getMaxNurturedRelicLevel(s);
          return {
            mind: 3,
            tribulationUpdate: answerTribulation(
              s,
              'nascent_soul',
              'crack',
              30 + level * 5,
              '温养奇物镇守天灵护养元婴'
            ),
          };
        },
        outcome: [
          '经年温养的奇物悬空化作清亮光幕，硬生生顶住紫雷当头劈落！器灵温润的气息顺着光幕垂下，一层层裹住元婴雏形。',
          (s) => describeAnswerEcho(s, 'nascent_soul', 'crack'),
        ],
        outcomeContinueLabel: '敛宝归袖 · 迎神魂凝婴',
        next: 'act4_nascent_trib_3',
      },
      {
        id: 'nascent_trib2_guardian',
        label: '循着阵外护法同道的呼应，借那一声声熟悉的唤名稳住元婴心神',
        subtext: '守心之法：护法同道在场专属，有人替你唤住将散的心神。',
        visible: (s) => Boolean(s.flags.nascent_guardian_ready),
        insightTags: (s) => ['同道护法', getAnswerTag(s, 'nascent_soul', 'echo')],
        effect: (s): ChoiceEffect => ({
          mind: 4,
          tribulationUpdate: answerTribulation(
            s,
            'nascent_soul',
            'echo',
            42,
            '循阵外同道呼应守住心神'
          ),
        }),
        outcome: [
          '阵外传来清亮呼应！一道道灵光自绝巅外缘交错升起，压过雷声的，却是几句再寻常不过的叮嘱。',
          (s) => describeAnswerEcho(s, 'nascent_soul', 'echo'),
        ],
        outcomeContinueLabel: '气机相合 · 迎神魂凝婴',
        next: 'act4_nascent_trib_3',
      },
      {
        id: 'nascent_trib2_vent',
        label: '敞开气海，引紫雷穿身而过，泄入脚下焦岩',
        subtext: '泄势之法：不假外物，全凭肉身承受灼痛。',
        insightTags: (s) => ['独自承受灼痛', getAnswerTag(s, 'nascent_soul', 'blaze')],
        effect: (s): ChoiceEffect => ({
          tribulationUpdate: answerTribulation(
            s,
            'nascent_soul',
            'blaze',
            38,
            '引紫雷穿身泄入焦岩'
          ),
        }),
        outcome: [
          '你撤去周身护体灵光，任紫雷从天灵灌入、自足底泄出。脚下焦岩接连炸开，雷光顺着裂缝一路窜向山腹。',
          (s) => describeAnswerEcho(s, 'nascent_soul', 'blaze'),
        ],
        outcomeContinueLabel: '收束雷光 · 迎神魂凝婴',
        next: 'act4_nascent_trib_3',
      },
      {
        id: 'nascent_trib2_mend',
        label: '收拢真元，以百年丹元细细温养元婴',
        subtext: '养隙之法：耗去少许修为，慢慢弥合。',
        insightTags: (s) => ['略耗修为', getAnswerTag(s, 'nascent_soul', 'crack')],
        effect: (s): ChoiceEffect => ({
          might: -3,
          tribulationUpdate: answerTribulation(
            s,
            'nascent_soul',
            'crack',
            40,
            '以百年丹元温养元婴'
          ),
        }),
        outcome: [
          '你放下与天雷相争的念头，把百年丹元化作温泉，一点点淌过元婴眉心与四肢。雷声还在头顶，丹田里却慢得像在煨一炉药。',
          (s) => describeAnswerEcho(s, 'nascent_soul', 'crack'),
        ],
        outcomeContinueLabel: '收拢丹元 · 迎神魂凝婴',
        next: 'act4_nascent_trib_3',
      },
      {
        id: 'nascent_trib2_endure',
        label: '咬牙稳守紫府中宫，任天雷洗骨伐髓，只守识海一念不散',
        subtext: '守心之法：零消耗，心境愈深则稳度愈高。',
        insightTags: (s) => ['零消耗守心', getAnswerTag(s, 'nascent_soul', 'echo')],
        effect: (s): ChoiceEffect => ({
          tribulationUpdate: answerTribulation(
            s,
            'nascent_soul',
            'echo',
            26 + Math.min(14, Math.floor(s.mind / 12)),
            '死守识海硬扛天雷淬婴'
          ),
        }),
        outcome: [
          '雷光把青石台劈得寸寸龟裂，焦烟呛喉，你却死守识海寸土不让！',
          (s) => describeAnswerEcho(s, 'nascent_soul', 'echo'),
        ],
        outcomeContinueLabel: '忍痛聚魂 · 迎神魂凝婴',
        next: 'act4_nascent_trib_3',
      },
    ],
  },

  act4_nascent_trib_3: {
    id: 'act4_nascent_trib_3',
    act: 'act4',
    title: '神魂凝婴',
    subtitle: '卷四 · 元婴末劫',
    location: '绝巅雷台 · 云散见星',
    tribulationStage: {
      gate: 'nascent_soul',
      step: 3,
      totalSteps: 3,
      stageLabel: '三阶 · 神魂凝婴',
    },
    paragraphs: [
      '雷云散开一线，青白星辉洒在焦黑石台之上。丹田内初生元婴双目紧闭，只差最后一缕清净神魂归位，便可真正脱去金丹旧躯、踏入寿近千载的元婴大道。',
      '是再引余雷淬炼一遍，还是就此收势，只在你一念之间。',
    ],
    choices: [
      {
        id: 'nascent_trib3_star',
        label: '观想九州星图与三千年秘闻脉络，以辽阔天地意象争一尊无瑕元婴',
        subtext: (s) =>
          `集齐五卷秘闻方可启用。${forecastTribulationFinale(s, 'nascent_soul', 'strive', 20)}`,
        blindSubtext: (s) => `有秘闻印证，把握更大。${hintStriveFinale(s, 'nascent_soul', 20)}`,
        visible: (s) => s.truthClues.length >= 5,
        insightTags: ['争上品 · 秘闻相助'],
        effect: (s) => resolveNascentFinale(s, 'strive', 20),
        outcome: [
          (s) => {
            const out = s.flags.nascent_trib_outcome;
            if (out === 'fatal') {
              return '最后一缕神魂归位失衡，初生元婴在刺目雷光里溃散无踪。';
            }
            if (out === 'retreated') {
              return '你察觉神魂与丹元仍有裂隙，果断挥袖散去天雷势头退下雷台。六载静养后保住道基性命，待底蕴再厚仍可重来。';
            }
            if (out === 'flawless') {
              return `漫天星图在你紫府中缓缓铺展，元婴法身应声睁目吐出一口澄明紫气！经${formatNascentSpan(s)}静养稳固法身之后，五百里山河草木尽在神识一念之间，你以无瑕之姿步入寿近千载的【元婴初期】！`;
            }
            if (out === 'scarred') {
              return `星图意象撑住了灵台，却替不了元婴受这一遭。法身落定之时，眉心仍留着一线焦痕。经${formatNascentSpan(s)}静养稳固法身出关后，三千年星潮转折已近在眼前。`;
            }
            return `星图意象护住灵台清明，元婴法身稳稳落定丹田。经${formatNascentSpan(s)}静养稳固法身出关后，三千年星潮转折已近在眼前。`;
          },
        ],
        outcomeContinueLabel: (s) => {
          const out = s.flags.nascent_trib_outcome;
          if (out === 'fatal') return '道途折戟 · 展卷终局';
          if (out === 'retreated') return '带伤退关 · 返归别院重整';
          return '元婴出关 · 启卷五《星潮将起》';
        },
        bridgeNote: (s) => describeForcedRetreat(s, 'nascent_soul'),
        next: (s) => {
          const out = s.flags.nascent_trib_outcome;
          if (out === 'fatal') return 'ending_fallen_path';
          if (out === 'retreated') return 'act4_hub';
          return 'act5_opening';
        },
      },
      {
        id: 'nascent_trib3_calm',
        label: '守住灵台一念清明，不争法身无瑕，只求元婴安稳落定',
        subtext: (s) => forecastTribulationFinale(s, 'nascent_soul', 'settle'),
        blindSubtext: hintSettleFinale('nascent_soul'),
        insightTags: ['求稳 · 至多平稳成境'],
        effect: (s) => resolveNascentFinale(s, 'settle'),
        outcome: [
          (s) => {
            const out = s.flags.nascent_trib_outcome;
            if (out === 'retreated') {
              return '你果断收手散去凝婴之势，护着受损经脉退下绝巅雷台。六载疗伤之后性命无虞，蓄足底气便可再度登台。';
            }
            if (out === 'scarred') {
              return `雷火余威震伤经脉，你唇角带血死守神魂不散，终究逼出元婴法身！经${formatNascentSpan(s)}静养稳固法身过后，携千载寿元步入九州大局。`;
            }
            return `神魂与元气水乳交融，元婴法身安稳落定丹田。经${formatNascentSpan(s)}静养稳固法身之后，你长身出关，迈入寿近千载的【元婴初期】。`;
          },
        ],
        outcomeContinueLabel: (s) => {
          const out = s.flags.nascent_trib_outcome;
          if (out === 'retreated') return '带伤退关 · 返归别院重整';
          return '元婴出关 · 启卷五《星潮将起》';
        },
        bridgeNote: (s) => describeForcedRetreat(s, 'nascent_soul'),
        next: (s) => {
          const out = s.flags.nascent_trib_outcome;
          if (out === 'retreated') return 'act4_hub';
          return 'act5_opening';
        },
      },
      {
        id: 'nascent_trib3_strive',
        label: '趁雷火余势未散，引它再淬元婴一遍，争一尊无瑕法身',
        subtext: (s) =>
          forecastTribulationFinale(s, 'nascent_soul', 'strive', getHeartSupport(s, 'nascent_soul')),
        blindSubtext: (s) => hintStriveFinale(s, 'nascent_soul', getHeartSupport(s, 'nascent_soul')),
        insightTags: ['争上品 · 依稳度定成败'],
        effect: (s) => resolveNascentFinale(s, 'strive', getHeartSupport(s, 'nascent_soul')),
        outcome: [
          (s) => {
            const out = s.flags.nascent_trib_outcome;
            if (out === 'fatal') {
              return '雷云余威反扑紫府，初生元婴未能凝形便已消散，绝巅徒留焦石冷风。';
            }
            if (out === 'retreated') {
              return '雷火才引入紫府，元婴便摇摇欲散。你立刻松手，任大半雷势从身侧滑落，带着一身焦痕退下雷台。六载疗伤，性命无虞，只是那尊法身还得从头凝过。';
            }
            if (out === 'flawless') {
              return `一念澄明，紫府放光！一尊眉目清隽的元婴法身踏霞而生。经${formatNascentSpan(s)}静养稳固法身出关，五百里山河俱归神识，你以无瑕之姿步入【元婴初期】！`;
            }
            if (out === 'scarred') {
              return `最后一缕雷火太烈，元婴肩头裂开一道焦痕。你护住神魂，硬是把法身逼了出来。经${formatNascentSpan(s)}静养，焦痕仍隐隐作痛，你已是寿近千载的【元婴初期】。`;
            }
            return `雷火余势散得比你想的更快，元婴眉目只来得及再清晰几分。法身安稳落定，经${formatNascentSpan(s)}静养稳固之后，你长身出关，迈入寿近千载的【元婴初期】。`;
          },
        ],
        outcomeContinueLabel: (s) => {
          const out = s.flags.nascent_trib_outcome;
          if (out === 'fatal') return '道途折戟 · 展卷终局';
          if (out === 'retreated') return '带伤退关 · 返归别院重整';
          return '元婴出关 · 启卷五《星潮将起》';
        },
        bridgeNote: (s) => describeForcedRetreat(s, 'nascent_soul'),
        next: (s) => {
          const out = s.flags.nascent_trib_outcome;
          if (out === 'fatal') return 'ending_fallen_path';
          if (out === 'retreated') return 'act4_hub';
          return 'act5_opening';
        },
      },
      {
        id: 'nascent_trib3_retreat',
        label: '察觉神魂与雷势难谐，果断撤阵带伤退关、留得青山再登雷台',
        subtext: '【留一线生机】耗六载疗伤并略折修为，安稳退回别院重整再战。',
        visible: (s) => Boolean(s.tribulation && s.tribulation.stability < 48),
        insightTags: ['带伤退关 · 留一线生机', '耗时六载疗伤', '返回别院重整'],
        effect: {
          timeMonths: 72,
          might: -8,
          mind: 4,
          setFlags: { nascent_trib_outcome: 'retreated' },
          tribulationUpdate: {
            recordGrade: { gate: 'nascent_soul', grade: 'retreated' },
            clearAfterRecord: true,
          },
          logSummary: '元婴末劫见势不谐，主动散雷带伤退关，静养六载重返别院。',
        },
        outcome: [
          '你不肯拿百载心血去赌一时之险，果断撤去引雷之势护住神魂退下雷台。六载静养后经脉渐复，这一遭亲历天雷反让你摸清了成婴关窍。',
        ],
        outcomeContinueLabel: '敛伤下台 · 返归别院重整',
        bridgeNote: '元婴天劫未竟而带伤退关，六载疗养后气脉渐复，待洞府再修便可重登雷台。',
        next: 'act4_hub',
      },
    ],
  },
};

export const ACT4_RANDOM_EVENTS: RandomEventDefinition[] = [
  {
    sceneId: 'rand_act4_1',
    act: 'act4',
    weight: 10,
    once: true,
  },
  {
    sceneId: 'rand_act4_2',
    act: 'act4',
    weight: 10,
    once: true,
  },
  {
    sceneId: 'rand_act4_3',
    act: 'act4',
    weight: (s) => (s.tags.includes('tianji_nemesis') ? 16 : 9),
    once: true,
    when: (s) =>
      !s.flags.act4_war_truce &&
      (s.tags.includes('tianji_nemesis') ||
        Boolean(s.flags.tianji_chamber_hostile) ||
        Boolean(s.flags.blood_pill_exposed) ||
        Boolean(s.flags.act4_chamber_collapsed)),
  },
  {
    sceneId: 'rand_act4_4',
    act: 'act4',
    weight: 10,
    once: true,
  },
];
