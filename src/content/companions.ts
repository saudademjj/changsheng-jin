import { CompanionDefinition, CompanionId, CompanionStance, GameState } from '../engine/types';
import { getAgeYears } from '../engine/time';
import { isSuZhiweiDeceased } from '../engine/systems';

/**
 * 沈清霜是否已经离开青云。
 * 卷二护她闯出禁地只算暂避；卷三她又被长老留置云岭，直到秘阁之夜才真正离宗；卷四以后，当年那次出走便作离宗论。
 */
export function hasShenLeftSect(s: GameState): boolean {
  if (s.flags.shen_left_sect || s.flags.shen_freed_from_sect) return true;
  return Boolean(s.flags.shen_saved_from_sect) && s.act !== 'act2' && s.act !== 'act3';
}

/** 卷二闯出禁地之后，她正避着执法堂的耳目，名义上仍是青云首座 */
export function isShenInHiding(s: GameState): boolean {
  return Boolean(s.flags.shen_saved_from_sect) && s.act === 'act2' && !hasShenLeftSect(s);
}

export function isSuZhiweiAlive(s: GameState): boolean {
  return !isSuZhiweiDeceased(s);
}

function isSuPassed(s: GameState): boolean {
  return isSuZhiweiDeceased(s);
}

export const COMPANIONS: Record<CompanionId, CompanionDefinition> = {
  shen_qingshuang: {
    id: 'shen_qingshuang',
    name: '沈清霜',
    title: (s) => {
      if (s.companions.shen_qingshuang.stance === 'estranged') {
        const foughtTogetherOnce =
          hasShenLeftSect(s) &&
          !s.flags.betrayed_shen_at_stele &&
          (Boolean(s.flags.shen_saved_from_sect) || s.flags.act3_sect_plan === 'heist');
        if (foughtTogetherOnce) return '独行剑客 · 昔年故交';
        if (hasShenLeftSect(s)) return '独行剑客 · 宿怨故敌';
        return '青云执剑者 · 陌路旧人';
      }
      if (s.companions.shen_qingshuang.stance === 'rival') {
        return hasShenLeftSect(s) ? '独行剑客 · 锋芒相向' : '青云执剑者 · 锋芒相向';
      }
      if (hasShenLeftSect(s)) return '寻星剑客 · 拓荒独行者';
      if (isShenInHiding(s)) return '青云首座 · 避祸山外';
      return '青云剑宗内门首座';
    },
    genderLabel: '女',
    faction: '青云剑宗 · 正道',
    encounterHint: '倾向正道、投考宗门或携【断剑残帖】时有缘相逢。',
    bio: (s) => {
      if (s.companions.shen_qingshuang.stance === 'estranged') {
        const foughtTogetherOnce =
          hasShenLeftSect(s) &&
          !s.flags.betrayed_shen_at_stele &&
          (Boolean(s.flags.shen_saved_from_sect) || s.flags.act3_sect_plan === 'heist');
        if (foughtTogetherOnce) {
          return '曾与你共探星途旧案，终因道途分歧割袍断义。她独自仗剑游历北麓山雪，再不肯与你同路。';
        }
        if (hasShenLeftSect(s)) {
          return '早已远离青云，旧年嫌隙未曾淡去。她独自仗剑游历北麓山雪，如今相逢只余冷锋与戒备。';
        }
        return '白衣霜剑依旧凛冽，旧年裂痕再难弥合。如今相逢，她眼底只余冷锋与戒备。';
      }
      if (s.companions.shen_qingshuang.stance === 'rival') {
        return hasShenLeftSect(s)
          ? '虽已暂离青云独自寻路，却与你道途相左。相逢之际霜剑半出，彼此皆留着三分警醒与锋芒。'
          : '白衣霜剑凛冽如昔，因旧事分歧与你锋芒相向。道途未明前，她始终对你存着戒备与审视。';
      }
      if (hasShenLeftSect(s) && s.act === 'act3') {
        return '仙盟秘阁之夜当众斩断禁阁玉牌，自此卸下首座之位离了青云。她避着仙盟耳目行走云岭内外，仍在追查历代飞升前辈一去无音的旧案。';
      }
      if (hasShenLeftSect(s)) {
        return '婉辞仙盟封脉旧议、暂卸首座之位独自寻路的拓荒剑客。多年游历磨去拘泥，掌中霜剑始终遥指沧溟星海归途。';
      }
      if (isShenInHiding(s)) {
        return '白衣佩寒剑，性情清朗正直。飞升崖那夜与你一同闯出禁地后，她避开执法堂耳目隐于山外，暗中联络宗内愿意查明旧案的师长。';
      }
      if (s.truthClues.includes('clue_stele_gap')) {
        return '白衣佩寒剑，性情清朗正直。自从飞升崖夜见碑背前代掌门遗字后，她立志查清三千年飞升无归音的真相，替师门前辈寻回归家之路。';
      }
      return '白衣佩寒剑，性情清朗克己，被视作青云剑宗百年来最有望叩开天门的剑道奇才。外人只敬她无垢剑心，少有人看懂她仰望星空时的深沉向往。';
    },
    truthPieceTitle: '飞升碑三千年无归记',
  },
  xie_wujiu: {
    id: 'xie_wujiu',
    name: '谢无咎',
    title: (s) => {
      if (
        s.companions.xie_wujiu.stance === 'estranged' ||
        s.companions.xie_wujiu.stance === 'rival'
      ) {
        return '百宝斋旧主 · 合扇故敌';
      }
      if (s.flags.act4_chamber_collapsed) return '九州商盟公契魁首';
      return '百宝斋少东家';
    },
    genderLabel: '男',
    faction: '百宝斋 · 商道奇才',
    encounterHint: '踏入青岚坊市、投身商机或携【暗市急信】时有缘相逢。',
    bio: (s) => {
      if (
        s.companions.xie_wujiu.stance === 'estranged' ||
        s.companions.xie_wujiu.stance === 'rival'
      ) {
        return '玄铁折扇彻底对你合拢。这位最讲究信义与账本的商道奇才，将你划入了此生最沉的一笔死账。';
      }
      if (s.flags.act4_chamber_collapsed) {
        return s.flags.xie_new_order_founded
          ? '颁行九州通兑公契、串联七十二城筹建两界星港的仁商魁首。兄长那封迟来的家信说，人已去了星海；他仍摇着那柄玄铁扇，一心要把港口修到天门跟前，接人回家。'
          : '击溃囤矿垄断、执掌九州商路总账的商道魁首。兄长旧案昭雪，他仍摇着那柄玄铁扇，笑看世间灵石起落。';
      }
      if (s.truthClues.includes('clue_tianji_portal')) {
        return '常摇一柄玄铁折扇，笑意温和，话锋总落回筹码与盈亏。暗港残佩查清了天机执事截留星灰残笺、逼得兄长撞入古阵的黑幕。人还没有下落，他执算盘的手却愈发沉稳笃定。';
      }
      if (
        s.truthClues.includes('clue_blood_pill_dust') ||
        Boolean(s.flags.blood_arc_step1)
      ) {
        return '常摇一柄玄铁折扇，笑意温和，话锋总落回筹码与盈亏。他暗中散尽万金追查星灰古物与灵矿虚账，只因昔年追查此事的兄长在青州暗港神秘失踪。';
      }
      return '常摇一柄玄铁折扇，笑意温和，话锋总落回筹码与盈亏。世人笑他精明爱财，却少有人看透他高价收购前朝残简与奇异落灰的真正缘由。';
    },
    truthPieceTitle: '灵矿虚报总账',
  },
  su_zhiwei: {
    id: 'su_zhiwei',
    name: '苏知微',
    title: (s) => {
      if (isSuPassed(s)) {
        return s.daoPartnerId === 'su_zhiwei' || s.companions.su_zhiwei.bondType === 'dao_partner'
          ? '已辞世 · 故去红尘道侣'
          : '已辞世 · 青州杏林传灯人';
      }
      if (s.flags.su_zhiwei_immortal_dao) {
        return s.daoPartnerId === 'su_zhiwei' || s.companions.su_zhiwei.bondType === 'dao_partner'
          ? '青囊证道 · 医道长生道侣'
          : '青囊医仙 · 医道长生';
      }
      if (s.daoPartnerId === 'su_zhiwei' || s.companions.su_zhiwei.bondType === 'dao_partner') {
        return '红尘结发道侣 · 杏林医者';
      }
      if (
        (s.flags.su_zhiwei_saved_longlife || getAgeYears(s.ageMonths) >= 58) &&
        (s.act === 'act4' || s.act === 'act5' || s.act === 'act6')
      ) {
        return '青州银发名医';
      }
      return '青州杏林医者';
    },
    genderLabel: '女',
    faction: '青州城外 · 杏林医馆',
    encounterHint: '心系红尘、游历青州药市或怀【青州旧约】时有缘相逢。',
    bio: (s) => {
      if (isSuPassed(s)) {
        const exploredCodex =
          s.truthClues.includes('clue_mortal_blindspot') ||
          s.truthClues.includes('clue_mortal_bloodline') ||
          s.completedThreads.includes('thread_qingzhou_plague') ||
          s.completedThreads.includes('thread_act3_hearth');
        if (exploredCodex) {
          return '天生没有灵根的青州凡俗女医，穷尽一生编撰《青囊医典》济世救人，已于岁月尽头安然长眠。她留下的医典与药炉灯火，如今由徒弟阿芸一脉代为续燃。';
        }
        return '天生没有灵根的青州凡俗女医，一生守着城外杏林与药炉行医济世，已于岁月尽头安然长眠。如今药庐灯火，由徒弟阿芸一脉代为续燃。';
      }
      if (s.flags.su_zhiwei_immortal_dao) {
        return '天生没有灵根的青州医女，借《青囊医典》与你洞府炼成的【星海青囊丹】，悟透草木生息调气养命之理，踏上独一无二的医道长生。虽不擅斗法杀伐，却得以容颜温润，陪你走过数百年山河星海。';
      }
      if (s.flags.su_zhiwei_saved_longlife) {
        if (s.act === 'act2') {
          return '以凡俗之躯撑起青州杏林的温润医女。得【九转延寿露】涤去瘴毒沉疴后，气色渐复，仍守着药炉静候你安稳筑基。';
        }
        return '曾以凡俗之躯撑起青州杏林的温润医女。得【九转延寿露】延寿护元后，两鬓虽添霜雪，仍守着药炉与《青囊医典》，替漫长仙途留下一盏人间暖灯。';
      }
      if (s.act === 'act1' || s.act === 'act2') {
        return '天生没有灵根的青州凡俗医女，有一双稳住濒死脉象的温热巧手。世人逐长生、寻奇缘，唯她淡然守着城外三亩杏林与一炉药火，护着一方百姓安康。';
      }
      return '天生没有灵根的青州医女，有一双稳住濒死脉象的温热巧手。世人逐长生、忘寒暑，唯她守着城外三亩杏林与一炉药火。你容颜长驻，细霜却已悄悄爬上她眉梢。';
    },
    truthPieceTitle: '凡人独免异毒之谜',
  },
  cang_ming: {
    id: 'cang_ming',
    name: '苍溟',
    title: (s) => {
      if (s.flags.cangming_sealed || s.flags.act4_cangming_sealed) {
        return '永封断玉 · 归寂古魂';
      }
      if (s.tags.includes('cangming_reborn')) return '重塑真身 · 太古剑尊';
      if (s.truthClues.includes('clue_changming_night')) {
        return '长明元年断玉剑尊';
      }
      return '焦黑断玉 · 古旧剑识';
    },
    genderLabel: '男',
    faction: '长明旧脉 · 断玉渊源',
    encounterHint: '携【焦黑断玉】或于青州北麓古阵共鸣时苏醒相见。',
    bio: (s) => {
      if (!s.companions.cang_ming.met) {
        return '素未谋面，仅余一缕若隐若现的古旧剑意沉眠于焦黑断玉深处。';
      }
      if (s.flags.cangming_sealed || s.flags.act4_cangming_sealed) {
        return '寒渊雷夜遭你以金丹剑印彻底封死于断玉深处。三千年古剑识归于沉寂，再未吐露半字剑鸣。';
      }
      if (s.tags.includes('cangming_reborn')) {
        return s.companions.cang_ming.stance === 'rival' ||
          s.companions.cang_ming.stance === 'estranged'
          ? '借雷火重凝真身的太古剑尊。因昔年嫌隙与你拔剑分途，独自守望古天门星辉。'
          : '寒渊雷夜重凝真身的长明元年剑尊。嘴硬心软的老前辈脾气一点没改，盼着打通归航星路去揍一顿三千年前失约的老友，再痛饮三百坛烈酒。';
      }
      if (
        s.companions.cang_ming.stance === 'rival' ||
        s.companions.cang_ming.stance === 'estranged'
      ) {
        return s.truthClues.includes('clue_changming_night')
          ? '断玉里蛰伏着长明元年留守下界的古剑残识。因道途分歧与你生了芥蒂，言辞间满是冷锋与提防。'
          : '断玉里蛰伏着一缕来历成谜的古老剑识。因屡生芥蒂而与你彼此戒备，言辞间锋芒难掩。';
      }
      if (s.truthClues.includes('clue_changming_night')) {
        return '三千年前护送初代先贤远赴沧溟星海后，主动留守九州筹备归航古阵的豪爽剑尊；因灵潮骤退、天门单向封锁而失联三千年，嘴硬毒舌却处处护短。';
      }
      return '断玉里蛰伏着一缕来历未明的古老剑识，言辞孤傲毒舌，动辄嗤笑今世功法粗陋，危急关头却总忍不住出手提点。';
    },
    truthPieceTitle: '长明元年远航旧忆',
  },
};

export const STANCE_LABELS: Record<CompanionStance, { label: string; tone: string }> = {
  unmet: { label: '素未谋面', tone: 'muted' },
  stranger: { label: '一面之缘', tone: 'neutral' },
  rival: { label: '道途相左', tone: 'danger' },
  confidant: { label: '推心知己', tone: 'warm' },
  bonded: { label: '心意相许', tone: 'accent' },
  estranged: { label: '陌路决裂', tone: 'danger' },
};
