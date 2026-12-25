import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../../content';
import { CavePanel } from '../../ui/CavePanel';
import { CompanionSanctuary } from '../../ui/CompanionSanctuary';
import { DrawerPanels, FOG_ENDING_HINTS, RELIC_ORIGIN_HINTS } from '../../ui/DrawerPanels';
import { EndingView } from '../../ui/EndingView';
import { MarketPanel } from '../../ui/MarketPanel';
import { ReaderView } from '../../ui/ReaderView';
import { TopStatusBar } from '../../ui/TopStatusBar';
import { WorldStatusPanel } from '../../ui/WorldStatusPanel';
import {
  buildChronicleTimeline,
  CHRONICLE_MAJOR_ARC_TITLES,
  getTribulationStabilityPhrase,
  PAST_LIFE_EMBERS,
} from '../cultivation';
import {
  getCaveAlchemyStatuses,
  performCaveAlchemy,
  performCaveAdvanceMethod,
  performCaveMinorBreakthrough,
  performCaveRetreat,
} from '../cave';
import {
  advanceChoice,
  applyEffect,
  commitTransition,
  createInitialState,
  evaluateChoiceRequirement,
  getResolvedChoices,
} from '../scheduler';
import { recalculateMarketPulse } from '../economy';
import {
  formatLockReasonForMode,
  resolveParagraphs,
  resolveSceneProse,
  resolveTextValue,
} from '../template';
import { validateAndNormalizeState } from '../storage';
import { TRIBULATION_SHOCK } from '../tribulation';
import {
  canCommitBond,
  canTriggerMilestone1,
  commitCompanionBond,
  getSanctuaryActivities,
  giveSanctuaryGift,
  isSuAct4FarewellStage,
  isSuAct5SeniorStage,
  performSanctuaryActivity,
  triggerMilestone1,
} from '../sanctuary';
import {
  getCompanionStatusBadge,
  getInvestigationProgress,
  getRelicUseHint,
  isCompanionDeceased,
  isCompanionSealed,
} from '../systems';
import { toChineseYearNumber } from '../time';
import {
  getActProgressSnapshot,
  getActTransitionEcho,
  getFactionStandings,
  getRealmLadder,
  getWorldClimateSnapshot,
  getWorldRegions,
} from '../worldview';
import {
  ActId,
  CompanionId,
  GameState,
  Gender,
  PlayerProfile,
  TribulationOmen,
  TribulationState,
} from '../types';

const SRC_ROOT = `${ts.sys.getCurrentDirectory().replace(/\\/g, '/')}/src`;
const ALLOWED_PLACEHOLDERS = new Set([
  'name',
  'honorific',
  'robe',
  'dormMate',
  'year',
  'season',
  'age',
]);

// ==================== 定稿名句保护锁（Golden Lines Lock） ====================
const GOLDEN_LINES: Array<{ id: string; relPath: string; text: string }> = [
  { id: 'G1', relPath: 'ui/TitleScreen.tsx', text: '天门无归人' },
  { id: 'G2', relPath: 'content/act3.ts', text: '人活一世，还能求什么' },
  { id: 'G3', relPath: 'content/act4.ts', text: '人间这一卷公账，我自替你守之' },
  { id: 'G4', relPath: 'content/act4.ts', text: '别忘了这山脚下，还有千万盏亮着的灯' },
  { id: 'G5', relPath: 'content/endings.ts', text: '你可算能陪我一起慢慢老了' },
];

// ==================== Layer 1：双区词法红线配置 ====================
type CopyZone = 'A' | 'B';

interface ExtractedLiteral {
  relPath: string;
  line: number;
  zone: CopyZone;
  propName: string;
  isCompleteLiteral: boolean;
  text: string;
}

const ZONE_B_FILE_PREFIXES = ['ui/', 'engine/storage.ts', 'engine/time.ts'];

const ZONE_B_PROP_NAMES = new Set([
  'subtext',
  'blindSubtext',
  'insightTags',
  'notice',
  'notices',
  'lockReason',
  'reason',
  'reasons',
  'summary',
  'effectSummary',
  'checkpointLabel',
  'logSummary',
  'tag',
  'storyUseHint',
  'encounterHint',
  'breakthroughProgressText',
  'statusText',
  'standingLabel',
  'powerStatus',
  'powerSources',
  'deadmanSwitches',
  'realmGoal',
  'shortLabel',
  'veinLabel',
  'trendLabel',
  'lifespanText',
  'warningText',
  'leverageSummary',
  'message',
  'error',
  'hint',
]);

const ZONE_B_VAR_NAMES = new Set([
  'notice',
  'lockReason',
  'lifespanNotice',
  'breakthroughProgressText',
  'warningText',
  'leverageSummary',
]);

const SKIP_PROP_NAMES = new Set([
  'id',
  'key',
  'className',
  'aria-label',
  'ariaLabel',
  'role',
  'type',
  'href',
  'src',
  'd',
  'viewBox',
  'fill',
  'stroke',
  'next',
  'nextSceneId',
  'sceneId',
  'startSceneId',
  'isEndingTrigger',
  'trackActionKey',
  'setReturnSceneId',
  'hasRelic',
  'hasTag',
  'category',
  'tier',
  'tone',
]);

// 全站绝对禁词（Zone A + Zone B 均拦截）
const GLOBAL_FORBIDDEN_TERMS: Array<{ term: string; reason: string }> = [
  // 现代网词 / 粗鄙出戏词
  { term: '不讲武德', reason: '现代网络热词' },
  { term: '怂货', reason: '现代粗鄙口语' },
  { term: '算盘精', reason: '现代谐谑词' },
  { term: '辩经', reason: '现代网络用语' },
  { term: '搬砖', reason: '现代网络用语' },
  { term: '画大饼', reason: '现代职场黑话' },
  { term: '工具人', reason: '现代二次元/网络词' },
  { term: '剧情杀', reason: '元游戏黑话' },
  { term: '发便当', reason: '元游戏黑话' },
  { term: '割韭菜', reason: '现代网络金融词' },
  { term: '内卷', reason: '现代网络热词' },
  { term: '躺平', reason: '现代网络热词' },
  { term: '绷不住', reason: '现代网络热词' },
  { term: '拉胯', reason: '现代网络热词' },
  { term: '打工人', reason: '现代网络热词' },
  { term: '社畜', reason: '现代网络热词' },
  { term: '氪金', reason: '元游戏黑话' },
  { term: '降维打击', reason: '现代科幻热词' },
  { term: '底层逻辑', reason: '现代互联网黑话' },
  { term: '颗粒度', reason: '现代互联网黑话' },
  { term: '金字塔尖', reason: '现代西式隐喻' },
  { term: '平仓放药', reason: '现代金融黑话' },
  { term: '撤单止损', reason: '现代金融黑话' },
  { term: '真元微操', reason: '现代游戏黑话' },
  { term: '先富起来', reason: '现代政治经济口号' },
  { term: '金丹大忙人', reason: '现代出戏调侃' },
  { term: '买个教训', reason: '现代出戏提示语' },
  { term: '拜把子', reason: '违和江湖俗词' },
  { term: '平辈兄弟', reason: '单性别硬编码称谓' },
  { term: '算你小子懂孝敬', reason: '单性别出戏口语' },
  { term: '从天庭嘴里', reason: '异世界观串台（应为高天/古天门）' },
  { term: '够本', reason: '出戏现代口语' },
  { term: '实打实', reason: '现代口语' },
  { term: '零耗时', reason: '现代游戏术语' },
  { term: '低吸高抛', reason: '现代股市术语' },
  { term: '八五折', reason: '现代商业折扣表述' },
  { term: '灵石本位崩盘', reason: '现代金融术语' },
  { term: '金融霸权', reason: '现代金融术语' },
  { term: '隐藏结局', reason: '第四面墙词（统一用终局/隐世归宿）' },
  { term: '宿缘回收', reason: '第四面墙词' },
  { term: '伏笔回收', reason: '第四面墙词' },
  // v2.0 雅致古风纠偏 · 反歧义「无灵」禁词家族
  { term: '无灵者', reason: 'v2.0 反歧义禁词（改用「天生没有灵根的凡人 / 寻常百姓」）' },
  { term: '无灵医典', reason: 'v2.0 反歧义禁词（已统一为《青囊医典》）' },
  { term: '无灵医案', reason: 'v2.0 反歧义禁词（改用「凡人脉案 / 杏林医案 / 《青囊医典》」）' },
  { term: '无灵归尘印', reason: 'v2.0 反歧义禁词（已统一为【藏息古印】）' },
  { term: '无灵古碑', reason: 'v2.0 反歧义禁词（已统一为「青州古碑 / 槐阴古碑」）' },
  { term: '无灵灯火', reason: 'v2.0 反歧义禁词（改用「青州医馆暖灯 / 人间灯火」）' },
  { term: '无灵之盲区', reason: 'v2.0 反歧义禁词（已统一为「凡人独免异毒之谜」）' },
  { term: '无灵新世', reason: 'v2.0 反歧义禁词（已统一为「灵潮归人间」）' },
  { term: '上古无灵纪', reason: 'v2.0 反歧义禁词（已统一为「太古灵潮盛衰碑 / 太古旧纪」）' },
  { term: '无灵归真', reason: 'v2.0 反歧义禁词（改用「藏息古法 / 返璞归真」）' },
  { term: '无灵盲区', reason: 'v2.0 反歧义禁词（改用「藏息古法 / 枯石龟息秘术」）' },
  { term: '无灵凡血', reason: 'v2.0 反歧义禁词（改用「凡俗血脉 / 天生没有灵根的凡人」）' },
  { term: '无灵凡躯', reason: 'v2.0 反歧义禁词（改用「没有灵根的凡躯 / 寻常凡躯」）' },
  { term: '无灵村', reason: 'v2.0 反歧义禁词（已统一为「槐阴古村 / 槐阴村」）' },
  { term: '无灵古史', reason: 'v2.0 反歧义禁词（改用「太古灵潮旧史 / 古碑旧记」）' },
  { term: '无灵真相', reason: 'v2.0 反歧义禁词（改用「太古灵潮盛衰之理 / 古碑真义」）' },
  // v2.0「天机」三分原则（除势力名「天机商行」外，严禁重名提示/图鉴标签）
  { term: '天机:', reason: '「天机」三分原则禁词（提示开关统一用「推演:开 / 闭关」）' },
  { term: '天机：', reason: '「天机」三分原则禁词（提示开关统一用「推演:开 / 闭关」）' },
  { term: '天机洞见', reason: '「天机」三分原则禁词（已统一为「推演利弊」）' },
  { term: '天机勘验录', reason: '「天机」三分原则禁词（已统一为「九州秘闻录 / 星海秘闻录」）' },
  { term: '天机残卷', reason: '「天机」三分原则禁词（已统一为「秘闻残卷」）' },
  { term: '此世天机', reason: '「天机」三分原则禁词（已统一为「此世秘闻」）' },
  // v2.0 明亮星海世界观禁词（v1.0 暗黑牧灵旧设定与淘汰晦涩术语）
  { term: '牧灵', reason: 'v1.0 暗黑旧设定禁词（v2.0 已升级为明亮沧溟星海世界观）' },
  { term: '仙炉', reason: 'v1.0 暗黑旧设定禁词（古天门为通往沧溟星海的单向星门）' },
  { term: '炉渣', reason: 'v1.0 暗黑旧设定禁词（长生烬实为彼岸星灰残笺）' },
  { term: '炉薪', reason: 'v1.0 暗黑旧设定禁词（长生烬实为彼岸星灰残笺）' },
  { term: '牧草', reason: 'v1.0 暗黑旧设定禁词（灵根为天地大道灵性）' },
  { term: '牧犬', reason: 'v1.0 暗黑旧设定禁词（已改为自然山海灵兽）' },
  { term: '收割', reason: 'v1.0 暗黑旧设定禁词（已改为三千年自然灵潮盛衰周期）' },
  { term: '伪天门', reason: 'v1.0 暗黑旧设定禁词（已统一为「古天门」）' },
  { term: '假天门', reason: 'v1.0 暗黑旧设定禁词（已统一为「古天门」）' },
  { term: '末法', reason: 'v1.0 压抑旧设定禁词（已统一为「三千年灵潮低谷」）' },
  { term: '天门逆枢', reason: 'v2.0 淘汰晦涩词（已统一为「天门归航古阵」）' },
  { term: '飞升碑断代', reason: 'v2.0 淘汰晦涩词（已统一为「飞升碑三千年无归记」）' },
  { term: '具名奇物', reason: 'v2.0 淘汰生硬词（已统一为「随身奇物」）' },
  { term: '焦信', reason: 'v2.0 淘汰生造简称（已统一为「星灰残笺」）' },
  { term: '血丹', reason: 'v1.0 旧设定禁词（已统一为「残烬速成丹 / 残烬丹」）' },
  { term: '血煞筑基丹', reason: 'v1.0 旧设定禁词（已统一为「残烬速成丹」）' },
  { term: '残魂之契', reason: 'v1.0 旧设定禁词（已统一为「古剑之契」）' },
  { term: '斩天会', reason: 'v1.0 旧势力名（已统一为「问星会」）' },
  { term: '斩天剑胚', reason: 'v1.0 旧奇物名（已统一为「长明古剑胚」）' },
  { term: '斩天同盟', reason: 'v1.0 旧命格名（已统一为「问星同盟」）' },
  { term: '吞煞魔尊', reason: 'v1.0 旧命格名（已统一为「玄渊霸主」）' },
  { term: '残缺锁天印', reason: 'v1.0 旧奇物名（已统一为「天门星枢残印」）' },
  { term: '三千年收割总录', reason: 'v1.0 旧奇物名（已统一为「长明三千年星账总录」）' },
  { term: '上界落尘玉片', reason: 'v1.0 旧奇物名（已统一为「九霄落灰玉片」）' },
  { term: '长明古战场', reason: 'v1.0 旧地名（已统一为「长明古星台」）' },
  { term: '占一席天时大势', reason: 'v2.0 淘汰生硬 UI 词（改用「占本卷一席九州大局」）' },
  { term: '天时筹度', reason: 'v2.0 淘汰生硬 UI 词（改用「本卷大局席位 / 本卷九州大局」）' },
  // 世界观终审已清零的地理/物价/法则/断代穿帮词
  { term: '江南茶楼', reason: '域外现实地名穿帮（九州南境统一用「南岭水镇茶楼」）' },
  { term: '山下青州城', reason: '空间地理穿帮（中州天柱峰山下不得出现青州城）' },
  { term: '半张破障符', reason: '灵石购买力穿帮（破障符市价逾六十灵石，一石远不足买半张）' },
  { term: '一文钱能买三捆', reason: '清心草百万倍物价穿帮' },
  { term: '中州七十二城', reason: '州域城数穿帮（统一为中州三十六大城 / 九州七十二重镇）' },
  { term: '一网收尽', reason: 'v1.0 旧设定残余词（已全面转向明亮星海世界观）' },
  { term: '长明之前三万年的古篆', reason: '古碑预知长明纪年穿帮' },
  // 专名与境界错别字
  { term: '沈青霜', reason: '人物名错字（应为「沈清霜」）' },
  { term: '谢无救', reason: '人物名错字（应为「谢无咎」）' },
  { term: '苏之微', reason: '人物名错字（应为「苏知微」）' },
  { term: '苍冥', reason: '易与人物「苍溟」混淆（天穹宜用「苍穹」）' },
  { term: '青兰', reason: '地名错字（应为「青岚」）' },
  { term: '练气', reason: '境界名不统一（全作统一用「炼气」）' },
  { term: '元英', reason: '境界名错字（应为「元婴」）' },
  { term: '飞昇', reason: '异体字不统一（全作统一用「飞升」）' },
  // 高频成语/常见错别字
  { term: '双剑合壁', reason: '错别字（应为「双剑合璧」）' },
  { term: '出手果绝', reason: '错别字（应为「出手果决」）' },
  { term: '决别', reason: '错别字（应为「诀别」）' },
  { term: '震憾', reason: '错别字（应为「震撼」）' },
  { term: '布署', reason: '错别字（应为「部署」）' },
  { term: '脉博', reason: '错别字（应为「脉搏」）' },
  { term: '坐阵', reason: '错别字（应为「坐镇」）' },
  { term: '重倒覆辙', reason: '错别字（应为「重蹈覆辙」）' },
  { term: '再接再励', reason: '错别字（应为「再接再厉」）' },
  { term: '迫不急待', reason: '错别字（应为「迫不及待」）' },
  { term: '迫不及代', reason: '错别字（应为「迫不及待」）' },
  { term: '一愁莫展', reason: '错别字（应为「一筹莫展」）' },
  { term: '走头无路', reason: '错别字（应为「走投无路」）' },
  { term: '穿流不息', reason: '错别字（应为「川流不息」）' },
  { term: '变本加利', reason: '错别字（应为「变本加厉」）' },
  { term: '甘败下风', reason: '错别字（应为「甘拜下风」）' },
  { term: '世外桃园', reason: '错别字（应为「世外桃源」）' },
  { term: '谈笑风声', reason: '错别字（应为「谈笑风生」）' },
  { term: '莫明其妙', reason: '错别字（应为「莫名其妙」）' },
  { term: '按步就班', reason: '错别字（应为「按部就班」）' },
  { term: '金碧辉皇', reason: '错别字（应为「金碧辉煌」）' },
  { term: '呕心历血', reason: '错别字（应为「呕心沥血」）' },
  { term: '不寒而粟', reason: '错别字（应为「不寒而栗」）' },
  { term: '挺而走险', reason: '错别字（应为「铤而走险」）' },
  { term: '声嘶力歇', reason: '错别字（应为「声嘶力竭」）' },
  { term: '如火如茶', reason: '错别字（应为「如火如荼」）' },
  { term: '魂飞破散', reason: '错别字（应为「魂飞魄散」）' },
  { term: '大相径廷', reason: '错别字（应为「大相径庭」）' },
  { term: '不径而走', reason: '错别字（应为「不胫而走」）' },
  { term: '心浮气燥', reason: '错别字（应为「心浮气躁」）' },
  { term: '功亏一匮', reason: '错别字（应为「功亏一篑」）' },
  { term: '按耐不住', reason: '错别字（应为「按捺不住」）' },
  { term: '水泻不通', reason: '错别字（应为「水泄不通」）' },
  { term: '一诺千斤', reason: '错别字（应为「一诺千金」）' },
  { term: '趋之若骛', reason: '错别字（应为「趋之若鹜」）' },
  { term: '原形必露', reason: '错别字（应为「原形毕露」）' },
  { term: '草管人命', reason: '错别字（应为「草菅人命」）' },
  { term: '如愿以尝', reason: '错别字（应为「如愿以偿」）' },
  { term: '满目苍夷', reason: '错别字（应为「满目疮痍」）' },
  { term: '声名狼籍', reason: '错别字（应为「声名狼藉」）' },
  { term: '消声匿迹', reason: '错别字（应为「销声匿迹」）' },
  { term: '相形见拙', reason: '错别字（应为「相形见绌」）' },
  { term: '换然一新', reason: '错别字（应为「焕然一新」）' },
  { term: '无动于中', reason: '错别字（应为「无动于衷」）' },
  { term: '鞠躬尽粹', reason: '错别字（应为「鞠躬尽瘁」）' },
  { term: '万劫不覆', reason: '错别字（应为「万劫不复」）' },
  { term: '惨绝人环', reason: '错别字（应为「惨绝人寰」）' },
  { term: '越演越烈', reason: '错别字（应为「愈演愈烈」）' },
  { term: '未竞', reason: '错别字（应为「未竟」）' },
  { term: '平肩', reason: '生造词（应为「并肩」）' },
  { term: '算你小辈倒还算', reason: '双「算」语病' },
];

// 全站精准正则禁词（避免误杀「狂暴雷火」「越阶破防」等正常修仙词）
const GLOBAL_FORBIDDEN_REGEXES: Array<{ re: RegExp; reason: string }> = [
  { re: /(?<!狂)暴雷/, reason: '现代金融热词「暴雷」' },
  { re: /(?:心态|心理|直接|瞬间|彻底)破防/, reason: '现代网络热词「破防」' },
];

// Zone A（沉浸正文区）专属严格禁词
const ZONE_A_FORBIDDEN_TERMS: Array<{ term: string; reason: string }> = [
  { term: '折现', reason: '现代财务词（沉浸正文宜用易得/暗兑/换作）' },
  { term: '倒计时', reason: '现代计时词（沉浸正文宜用大期将至/时日无多）' },
  { term: '证伪', reason: '现代学术词' },
  { term: '证据链', reason: '现代司法词（沉浸正文宜用铁证/勘验脉络）' },
  { term: '时间节点', reason: '现代公文/工程词（沉浸正文宜用时辰/枯竭年月）' },
  { term: '转包', reason: '现代工程/商贸词（沉浸正文宜用转托/假手他人）' },
  { term: '金融', reason: '现代经济学词' },
  { term: '平仓', reason: '现代期货术语' },
  { term: '止损', reason: '现代交易术语' },
  { term: '杠杆', reason: '现代金融术语' },
  { term: '通胀', reason: '现代经济术语' },
  { term: '做空', reason: '现代股市术语' },
  { term: '抄底', reason: '现代股市术语' },
  { term: '套现', reason: '现代金融术语' },
  { term: '性价比', reason: '现代消费术语' },
  { term: '坏账', reason: '现代财务黑话（沉浸正文宜用死账/烂账）' },
  { term: '沉没成本', reason: '现代经济学词' },
  { term: '挤兑', reason: '现代金融术语' },
  { term: '船票', reason: '现代交通隐喻' },
  { term: '豁免券', reason: '现代票券词' },
  { term: '积分', reason: '现代网游/消费词' },
  { term: '成色分级', reason: '第四面墙设计词' },
  { term: '触发', reason: '第四面墙系统词' },
  { term: '好感度', reason: '第四面墙系统词' },
  { term: '进度条', reason: '第四面墙系统词' },
  { term: '存档', reason: '第四面墙系统词' },
  { term: '读档', reason: '第四面墙系统词' },
  { term: '周目', reason: '第四面墙系统词' },
  { term: '攻略', reason: '第四面墙系统词' },
  { term: '冷却', reason: '第四面墙游戏机制词' },
  { term: '面板', reason: '第四面墙界面词' },
  { term: '系统提示', reason: '第四面墙词' },
  { term: '数值', reason: '第四面墙词' },
  { term: '玩家', reason: '第四面墙词' },
  { term: '人设', reason: '现代二次元词' },
  { term: '吐槽', reason: '现代网络词' },
  { term: '靠谱', reason: '现代口语' },
  { term: '搞定', reason: '现代口语' },
  { term: 'NPC', reason: '英文游戏黑话' },
  { term: 'KPI', reason: '英文职场黑话' },
  { term: 'Buff', reason: '英文游戏黑话' },
  { term: 'buff', reason: '英文游戏黑话' },
];

// Zone A 额外正则规则
const ZONE_A_FORBIDDEN_REGEXES: Array<{ re: RegExp; reason: string }> = [
  { re: /\d+\s*%/, reason: '沉浸正文禁用阿拉伯百分号（宜改用中文成数）' },
  { re: /[+-]\d+\s*(载|年|岁|灵石|战力|心境|声望|好感)/, reason: '沉浸正文禁用游戏加减数值格式' },
  { re: /[\u4e00-\u9fff][,;:!?]|[,;:!?][\u4e00-\u9fff]/, reason: '沉浸正文混用英文半角标点' },
  { re: /与[^，。！？；：“”\n]{1,12}与/, reason: '短距双「与」语病（宜改为顿号或「及」）' },
  { re: /的的/, reason: '疑似连续重复叠字「的的」' },
  { re: /，，/, reason: '疑似重复中文逗号「，，」' },
  { re: /。。/, reason: '疑似重复中文句号「。。」' },
];

function collectSourceFiles(dir: string): string[] {
  return ts.sys
    .readDirectory(dir, ['.ts', '.tsx'], ['__tests__', 'styles'])
    .map((p) => p.replace(/\\/g, '/'))
    .filter((p) => !p.endsWith('.test.ts') && !p.endsWith('.d.ts'))
    .sort();
}

function getEnclosingContext(node: ts.Node): {
  propName: string;
  skip: boolean;
  isZoneBExpr: boolean;
} {
  let cur: ts.Node | undefined = node.parent;
  let propName = '';
  let isZoneBExpr = false;

  while (cur) {
    if (ts.isCallExpression(cur)) {
      const exprText = cur.expression.getText();
      if (
        exprText.startsWith('console.') ||
        exprText === 'Error' ||
        exprText.endsWith('.warn') ||
        exprText.endsWith('.error')
      ) {
        return { propName, skip: true, isZoneBExpr: false };
      }
      if (
        exprText === 'notices.push' ||
        exprText === 'reasons.push' ||
        exprText === 'powerSources.push' ||
        exprText === 'deadmanSwitches.push' ||
        exprText === 'missing.push'
      ) {
        isZoneBExpr = true;
      }
    }
    if (ts.isThrowStatement(cur)) {
      return { propName, skip: true, isZoneBExpr: false };
    }
    if (ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name)) {
      if (ZONE_B_VAR_NAMES.has(cur.name.text)) {
        isZoneBExpr = true;
        if (!propName) propName = cur.name.text;
      }
    }
    if (
      ts.isBinaryExpression(cur) &&
      cur.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(cur.left) &&
      ZONE_B_VAR_NAMES.has(cur.left.text)
    ) {
      isZoneBExpr = true;
      if (!propName) propName = cur.left.text;
    }
    if (ts.isJsxAttribute(cur)) {
      const attrName = cur.name.getText();
      if (
        SKIP_PROP_NAMES.has(attrName) ||
        attrName.startsWith('data-') ||
        attrName.startsWith('aria-')
      ) {
        return { propName: attrName, skip: true, isZoneBExpr: false };
      }
      if (!propName) propName = attrName;
    }
    if (ts.isPropertyAssignment(cur) && !propName) {
      const rawName =
        ts.isIdentifier(cur.name) || ts.isStringLiteral(cur.name)
          ? cur.name.text
          : cur.name.getText();
      if (cur.name === node) {
        return { propName: rawName, skip: true, isZoneBExpr: false };
      }
      propName = rawName;
      if (SKIP_PROP_NAMES.has(rawName)) {
        return { propName: rawName, skip: true, isZoneBExpr: false };
      }
    }
    cur = cur.parent;
  }

  return { propName, skip: false, isZoneBExpr };
}

function extractAllLiterals(): ExtractedLiteral[] {
  const files = collectSourceFiles(SRC_ROOT);
  const extracted: ExtractedLiteral[] = [];

  for (const absPath of files) {
    const relPath = absPath.startsWith(`${SRC_ROOT}/`)
      ? absPath.slice(SRC_ROOT.length + 1)
      : absPath;
    const code = ts.sys.readFile(absPath) ?? '';
    const kind = absPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(absPath, code, ts.ScriptTarget.Latest, true, kind);

    const isFileZoneB = ZONE_B_FILE_PREFIXES.some((prefix) => relPath.startsWith(prefix));

    const visit = (node: ts.Node) => {
      const isCompleteLiteral =
        ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
      const isTemplatePart =
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node) ||
        ts.isJsxText(node);

      if (isCompleteLiteral || isTemplatePart) {
        const text = node.text;
        const hasChinese = /[\u4e00-\u9fff]/.test(text);
        const hasBraces = text.includes('{{') || text.includes('}}');
        if (hasChinese || hasBraces) {
          const ctx = getEnclosingContext(node);
          if (!ctx.skip) {
            const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
            const zone: CopyZone =
              isFileZoneB || ctx.isZoneBExpr || ZONE_B_PROP_NAMES.has(ctx.propName)
                ? 'B'
                : 'A';
            extracted.push({
              relPath,
              line,
              zone,
              propName: ctx.propName || (ctx.isZoneBExpr ? 'zoneB' : 'inline'),
              isCompleteLiteral,
              text,
            });
          }
        }
      }
      ts.forEachChild(node, visit);
    };

    visit(sf);
  }

  return extracted;
}

// ==================== Layer 2 辅助：确定性 PRNG 与状态工厂 ====================
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function makeProfile(overrides?: Partial<PlayerProfile>): PlayerProfile {
  const gender: Gender = overrides?.gender ?? 'male';
  const defaultHonorific =
    gender === 'female' ? '姑娘' : gender === 'male' ? '公子' : '道友';
  return {
    name: '沈长青',
    gender,
    honorific: overrides?.honorific ?? defaultHonorific,
    originId: overrides?.originId ?? 'herbalist',
    openingEventIds: overrides?.openingEventIds ?? ['ev_charred_jade', 'ev_qingzhou_vow'],
    daoHeartId: overrides?.daoHeartId ?? 'seek_truth',
    ...overrides,
  };
}

function actRealm(act: ActId): GameState['realm'] {
  switch (act) {
    case 'act1':
      return 'mortal';
    case 'act2':
      return 'qi_mid';
    case 'act3':
      return 'foundation_mid';
    case 'act4':
      return 'golden_core_early';
    case 'act5':
      return 'nascent_soul_early';
    case 'act6':
      return 'deity_transform';
  }
}

function actAgeYears(act: ActId): number {
  switch (act) {
    case 'act1':
      return 16;
    case 'act2':
      return 24;
    case 'act3':
      return 60;
    case 'act4':
      return 130;
    case 'act5':
      return 260;
    case 'act6':
      return 390;
  }
}

function stateForScene(base: GameState, act: ActId, sceneId: string): GameState {
  const ageYears = actAgeYears(act);
  const realm = actRealm(act);
  const lifespanYears = CONTENT_REGISTRY.realms[realm].lifespanYears;
  return {
    ...base,
    act,
    realm,
    lifespanYears,
    ageMonths: ageYears * 12,
    year: 2996 + ageYears,
    currentSceneId: sceneId,
  };
}

function collectRuntimeTextIssues(label: string, text: string): string[] {
  const issues: string[] = [];
  if (/\{\{|\}\}/.test(text)) {
    issues.push(`${label}: 残留未替换模板占位符 -> ${text.slice(0, 80)}`);
  }
  if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(text)) {
    issues.push(`${label}: 出现非法渲染值(undefined/NaN/Object) -> ${text.slice(0, 80)}`);
  }
  if (text.includes('寿元增延 -')) {
    issues.push(`${label}: 负寿元提示拼接异常 -> ${text.slice(0, 80)}`);
  }
  return issues;
}

// 恒雪地理或剧本设定明确发生在雪夜/寒冬的场景白名单（春夏秋不受“夏雪”拦截）
const PERMAFROST_OR_WINTER_SCENE_WHITELIST = new Set([
  'act2_arc_sword_1',
  'act2_arc_sword_2',
  'act3_arc_sect_1',
  'act3_arc_sect_2',
  'act4_arc_zhantian_1',
  'act4_arc_zhantian_2',
  'act4_nascent_gate',
  'act5_opening',
  'act5_hub',
  'act5_arc_summit',
  'act5_arc_final_eve',
  'act5_deity_breakthrough',
  'act6_sky_gate',
  'act6_final_choice',
  'visit_shen_qingshuang',
  'rand_act2_sword_duel',
  'rand_act3_cold_spring',
]);

describe('《长生烬》三层防线 · Layer 1 全源静态双区词法扫描与名句锁', () => {
  const allLiterals = extractAllLiterals();

  it('L1-0 扫描器应覆盖 content / engine / ui 三大源码目录', () => {
    const dirs = new Set(allLiterals.map((item) => item.relPath.split('/')[0]));
    expect(dirs.has('content')).toBe(true);
    expect(dirs.has('engine')).toBe(true);
    expect(dirs.has('ui')).toBe(true);
    expect(allLiterals.length).toBeGreaterThan(1500);
  });

  it('L1-1 定稿名句保护锁（Golden Lines Lock）：已锁名句完好无损', () => {
    const violations: string[] = [];
    for (const item of GOLDEN_LINES) {
      const abs = `${SRC_ROOT}/${item.relPath}`;
      const raw = ts.sys.readFile(abs) ?? '';
      if (!raw.includes(item.text)) {
        violations.push(`[${item.id}] ${item.relPath} 丢失定稿名句：「${item.text}」`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('L1-2 模板占位符语法完整性：全库所有 {{...}} 均闭合且属于白名单键', () => {
    const violations: string[] = [];
    for (const lit of allLiterals) {
      const stripped = lit.text.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_m, key: string) => {
        if (!ALLOWED_PLACEHOLDERS.has(key)) {
          violations.push(
            `${lit.relPath}:${lit.line} [${lit.propName}] 非法占位符 {{${key}}}`
          );
        }
        return '';
      });
      if (stripped.includes('{{') || stripped.includes('}}')) {
        violations.push(
          `${lit.relPath}:${lit.line} [${lit.propName}] 未闭合或残损占位符 -> ${lit.text.slice(0, 60)}`
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('L1-3 全站绝对禁词扫描（Zone A + Zone B）：零现代网梗、零专名/成语错别字、流程内零「真结局」', () => {
    const violations: string[] = [];
    for (const lit of allLiterals) {
      for (const rule of GLOBAL_FORBIDDEN_TERMS) {
        if (lit.text.includes(rule.term)) {
          violations.push(
            `[Zone ${lit.zone}] ${lit.relPath}:${lit.line} (${lit.propName}) 命中「${rule.term}」(${rule.reason}) -> ${lit.text.slice(0, 72)}`
          );
        }
      }
      for (const rule of GLOBAL_FORBIDDEN_REGEXES) {
        if (rule.re.test(lit.text)) {
          violations.push(
            `[Zone ${lit.zone}] ${lit.relPath}:${lit.line} (${lit.propName}) 命中正则(${rule.reason}) -> ${lit.text.slice(0, 72)}`
          );
        }
      }
      // 流程场景、选项与系统中禁止出现「真结局」，仅允许 endings.ts 万象志徽章分级与 types.ts 类型定义使用
      if (
        lit.text.includes('真结局') &&
        lit.relPath !== 'content/endings.ts' &&
        lit.relPath !== 'engine/types.ts'
      ) {
        violations.push(
          `[Zone ${lit.zone}] ${lit.relPath}:${lit.line} (${lit.propName}) 流程内泄露第四面墙词「真结局」 -> ${lit.text.slice(0, 72)}`
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('L1-4 Zone A 沉浸正文区专属红线：零金融/系统黑话、零英文/阿拉伯数字污染、零双「与」语病', () => {
    const violations: string[] = [];
    const zoneALiterals = allLiterals.filter((l) => l.zone === 'A');
    for (const lit of zoneALiterals) {
      const cleaned = lit.text.replace(/\{\{[a-zA-Z0-9_]+\}\}/g, '某');
      for (const rule of ZONE_A_FORBIDDEN_TERMS) {
        if (cleaned.includes(rule.term)) {
          violations.push(
            `[Zone A] ${lit.relPath}:${lit.line} (${lit.propName}) 命中「${rule.term}」(${rule.reason}) -> ${lit.text.slice(0, 72)}`
          );
        }
      }
      for (const rule of ZONE_A_FORBIDDEN_REGEXES) {
        if (rule.re.test(cleaned)) {
          violations.push(
            `[Zone A] ${lit.relPath}:${lit.line} (${lit.propName}) 命中正则(${rule.reason}) -> ${lit.text.slice(0, 72)}`
          );
        }
      }
      const strayEng = cleaned.match(/[A-Za-z]{2,}/g);
      if (strayEng) {
        violations.push(
          `[Zone A] ${lit.relPath}:${lit.line} (${lit.propName}) 沉浸正文混入英文(${strayEng.join(',')}) -> ${lit.text.slice(0, 72)}`
        );
      }
      // src/content/ 下的 Zone A 纯沉浸叙事严格禁止阿拉伯数字
      if (lit.relPath.startsWith('content/') && /\d/.test(cleaned)) {
        violations.push(
          `[Zone A] ${lit.relPath}:${lit.line} (${lit.propName}) 剧本沉浸正文混入阿拉伯数字 -> ${lit.text.slice(0, 72)}`
        );
      }
    }
    expect(violations).toEqual([]);
  });

  it('L1-5 全库标点与引号配对完整性：零未闭合引号与括号', () => {
    const violations: string[] = [];
    const bracketPairs: Array<[string, string]> = [
      ['“', '”'],
      ['【', '】'],
      ['「', '」'],
      ['（', '）'],
      ['《', '》'],
    ];
    for (const lit of allLiterals) {
      if (!lit.isCompleteLiteral) continue;
      for (const [open, close] of bracketPairs) {
        const openCount = lit.text.split(open).length - 1;
        const closeCount = lit.text.split(close).length - 1;
        if (openCount !== closeCount) {
          violations.push(
            `${lit.relPath}:${lit.line} (${lit.propName}) ${open}${close} 不配对(${openCount}/${closeCount}) -> ${lit.text.slice(0, 72)}`
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('《长生烬》三层防线 · Layer 2A 高危正交状态矩阵不变量测试', () => {
  it('L2A-1 全场景+全选项演绎+全雅阁 × 三性别全量渲染：零占位符残余、零非法值、女性/中性路径零单性别称谓错位', () => {
    const genders: Gender[] = ['male', 'female', 'other'];
    const issues: string[] = [];
    const genderedAddressRe = /(?:平辈兄弟|好兄弟|臭小子|你小子|这小子)/;

    for (const gender of genders) {
      const base = createInitialState(makeProfile({ gender }), CONTENT_REGISTRY);
      for (const [sceneId, scene] of Object.entries(CONTENT_REGISTRY.scenes)) {
        const s = stateForScene(base, scene.act, sceneId);
        const title = resolveTextValue(scene.title, s) ?? '';
        const subtitle = resolveTextValue(scene.subtitle, s) ?? '';
        const location = resolveTextValue(scene.location, s) ?? '';
        const paras = resolveParagraphs(scene.paragraphs, s);

        if (paras.length === 0) {
          issues.push(`${sceneId}[${gender}]: 场景正文渲染为空`);
        }

        const sceneAll = [title, subtitle, location, ...paras].join('\n');
        issues.push(...collectRuntimeTextIssues(`${sceneId}[${gender}]`, sceneAll));
        if (gender !== 'male' && genderedAddressRe.test(sceneAll)) {
          issues.push(
            `${sceneId}[${gender}]: 非男性主角命中单性别称谓 -> ${sceneAll.match(genderedAddressRe)?.[0]}`
          );
        }

        const resolvedChoices = getResolvedChoices(s, scene, CONTENT_REGISTRY);
        for (const ch of resolvedChoices) {
          const chText = [
            ch.label,
            ch.subtext ?? '',
            ...(ch.insightTags ?? []),
            ch.lockReason ?? '',
          ].join(' ');
          issues.push(...collectRuntimeTextIssues(`${sceneId}/${ch.id}[${gender}]`, chText));
          if (gender !== 'male' && genderedAddressRe.test(chText)) {
            issues.push(
              `${sceneId}/${ch.id}[${gender}]: 选项文案命中单性别称谓 -> ${chText.match(genderedAddressRe)?.[0]}`
            );
          }
        }

        // 同步遍历该场景所有选项的 outcome / bridgeNote / outcomeContinueLabel
        for (const chDef of scene.choices) {
          const outParas = chDef.outcome ? resolveParagraphs(chDef.outcome, s) : [];
          const bridge = resolveTextValue(chDef.bridgeNote, s) ?? '';
          const cont = resolveTextValue(chDef.outcomeContinueLabel, s) ?? '';
          const combined = [...outParas, bridge, cont].join('\n');
          if (!combined) continue;
          issues.push(
            ...collectRuntimeTextIssues(`${sceneId}/${chDef.id}:outcome[${gender}]`, combined)
          );
          if (gender !== 'male' && genderedAddressRe.test(combined)) {
            issues.push(
              `${sceneId}/${chDef.id}:outcome[${gender}]: 演绎文案命中单性别称谓 -> ${combined.match(genderedAddressRe)?.[0]}`
            );
          }
        }
      }

      // 仙缘雅阁 × 四故人 × 三性别全检
      const sanctState: GameState = {
        ...base,
        act: 'act4',
        realm: 'golden_core_early',
        lifespanYears: 480,
        ageMonths: 80 * 12,
        year: 2996 + 80,
        flags: { ...base.flags, su_zhiwei_saved_longlife: true },
        tags: [...base.tags, 'cangming_reborn'],
        companions: {
          shen_qingshuang: { met: true, affection: 82, stance: 'bonded', milestoneStage: 1, stage: 4, chronicle: [], letters: [] },
          xie_wujiu: { met: true, affection: 82, stance: 'bonded', milestoneStage: 1, stage: 4, chronicle: [], letters: [] },
          su_zhiwei: { met: true, affection: 82, stance: 'bonded', milestoneStage: 1, stage: 4, chronicle: [], letters: [] },
          cang_ming: { met: true, affection: 82, stance: 'bonded', milestoneStage: 1, stage: 4, chronicle: [], letters: [] },
        },
      };
      for (const cid of ['shen_qingshuang', 'xie_wujiu', 'su_zhiwei', 'cang_ming'] as CompanionId[]) {
        for (const actDef of getSanctuaryActivities(sanctState, cid)) {
          const res = performSanctuaryActivity(sanctState, cid, actDef.id);
          const txt = `${res.title}\n${res.paragraphs.join('\n')}\n${res.notice}`;
          issues.push(...collectRuntimeTextIssues(`sanctuary/${cid}/${actDef.id}[${gender}]`, txt));
          if (gender !== 'male' && genderedAddressRe.test(txt)) {
            issues.push(
              `sanctuary/${cid}/${actDef.id}[${gender}]: 雅阁命中单性别称谓 -> ${txt.match(genderedAddressRe)?.[0]}`
            );
          }
        }
        const m1 = triggerMilestone1(
          {
            ...sanctState,
            companions: {
              ...sanctState.companions,
              [cid]: { ...sanctState.companions[cid], milestoneStage: 0 },
            },
          },
          cid
        );
        if (m1.ok) {
          const txt = `${m1.title}\n${m1.paragraphs.join('\n')}\n${m1.notice}`;
          issues.push(...collectRuntimeTextIssues(`sanctuary-m1/${cid}[${gender}]`, txt));
          if (gender !== 'male' && genderedAddressRe.test(txt)) {
            issues.push(`sanctuary-m1/${cid}[${gender}]: 命中单性别称谓`);
          }
        }
        for (const bondType of ['dao_partner', 'sworn'] as const) {
          const b = commitCompanionBond(sanctState, cid, bondType);
          if (b.ok) {
            const txt = `${b.title}\n${b.paragraphs.join('\n')}\n${b.notice}`;
            issues.push(...collectRuntimeTextIssues(`sanctuary-${bondType}/${cid}[${gender}]`, txt));
            if (gender !== 'male' && genderedAddressRe.test(txt)) {
              issues.push(`sanctuary-${bondType}/${cid}[${gender}]: 命中单性别称谓`);
            }
          }
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('L2A-2 苏知微辞世铁律：卷三至卷六全关键场景、雅阁、前尘余波与十二终局绝不复活或弹出亲近', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const deadSuBase: GameState = {
      ...base,
      flags: { ...base.flags, su_zhiwei_passed: true },
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 80,
          stance: 'bonded',
          bondType: 'dao_partner',
          milestoneStage: 2,
          stage: 4,
          deceased: true,
          deceasedYear: 3058,
          chronicle: ['青州杏林安然辞世。'],
          letters: [],
        },
      },
      daoPartnerId: 'su_zhiwei',
    };

    const issues: string[] = [];
    const resurrectPatterns = [
      /苏知微[^，。！？\n]{0,12}(?:并肩|赶来|笑道|递来|端来|执手|护法|围炉|轻声道|笑着说)/,
      /并肩迎向天门/,
    ];

    for (const act of ['act3', 'act4', 'act5'] as ActId[]) {
      const s = stateForScene(deadSuBase, act, `${act}_hub`);
      expect(isCompanionDeceased(s, 'su_zhiwei')).toBe(true);
      expect(canTriggerMilestone1(s, 'su_zhiwei')).toBe(false);
      expect(canCommitBond(s, 'su_zhiwei', 'dao_partner').ok).toBe(false);
      expect(canCommitBond(s, 'su_zhiwei', 'sworn').ok).toBe(false);
      const acts = getSanctuaryActivities(s, 'su_zhiwei');
      expect(acts.map((a) => a.id)).toEqual(['mourn_lantern']);
      const mourn = performSanctuaryActivity(s, 'su_zhiwei', 'mourn_lantern');
      expect(mourn.state.companions.su_zhiwei.affection).toBe(s.companions.su_zhiwei.affection);
      const gift = giveSanctuaryGift(
        {
          ...s,
          market: { ...s.market, holdings: { qingxin_herb: { qty: 1, avgCost: 20 } } },
        },
        'su_zhiwei',
        'qingxin_herb',
        CONTENT_REGISTRY
      );
      expect(gift.ok).toBe(false);
    }

    const lateScenes: Array<[ActId, string]> = [
      ['act5', 'act5_opening'],
      ['act5', 'act5_hub'],
      ['act5', 'act5_arc_summit'],
      ['act5', 'act5_arc_final_eve'],
      ['act5', 'act5_deity_breakthrough'],
      ['act6', 'act6_sky_gate'],
      ['act6', 'act6_final_choice'],
    ];
    for (const [act, sceneId] of lateScenes) {
      const s = stateForScene(deadSuBase, act, sceneId);
      const scene = CONTENT_REGISTRY.scenes[sceneId];
      const text = resolveParagraphs(scene.paragraphs, s).join('\n');
      for (const re of resurrectPatterns) {
        if (re.test(text)) {
          issues.push(`${sceneId}: 苏知微辞世后疑似复活 -> ${text.match(re)?.[0]}`);
        }
      }
      const echo = getActTransitionEcho(s, sceneId, CONTENT_REGISTRY);
      if (echo) {
        const echoText = echo.bullets.join('\n');
        for (const re of resurrectPatterns) {
          if (re.test(echoText)) {
            issues.push(`echo(${sceneId}): 苏知微辞世后前尘余波异常 -> ${echoText.match(re)?.[0]}`);
          }
        }
      }
    }

    for (const [endingId, ending] of Object.entries(CONTENT_REGISTRY.endings)) {
      const s = stateForScene(deadSuBase, 'act6', 'act6_final_choice');
      const ep = ending.epilogue(s).join('\n');
      issues.push(...collectRuntimeTextIssues(`ending:${endingId}[deadSu]`, ep));
      for (const re of resurrectPatterns) {
        if (re.test(ep)) {
          issues.push(`ending:${endingId}: 苏知微辞世后终局疑似复活 -> ${ep.match(re)?.[0]}`);
        }
      }
    }

    // 仅设 deceased: true（未置 flags.su_zhiwei_passed 且挂有 su_zhiwei_saved_longlife）亦须全卷防复活
    const deceasedOnlySu: GameState = {
      ...base,
      flags: { ...base.flags, su_zhiwei_saved_longlife: true },
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 85,
          stance: 'bonded',
          bondType: 'dao_partner',
          milestoneStage: 2,
          stage: 3,
          deceased: true,
          deceasedYear: 3042,
          chronicle: [],
          letters: [],
        },
      },
      daoPartnerId: 'su_zhiwei',
    };
    const deceasedOnlyChecks: Array<[ActId, string]> = [
      ['act2', 'act2_hub'],
      ['act3', 'act3_opening'],
      ['act3', 'act3_arc_hearth_1'],
      ['act3', 'act3_arc_hearth_2'],
      ['act4', 'act4_hub'],
      ['act4', 'act4_arc_mortal_truth'],
      ['act5', 'act5_opening'],
      ['act5', 'act5_arc_final_eve'],
    ];
    for (const [act, sceneId] of deceasedOnlyChecks) {
      const s = { ...stateForScene(deceasedOnlySu, act, sceneId), ageMonths: 50 * 12 };
      const text = resolveParagraphs(CONTENT_REGISTRY.scenes[sceneId].paragraphs, s).join('\n');
      for (const re of resurrectPatterns) {
        if (re.test(text)) {
          issues.push(`${sceneId}[deceasedOnly]: 未置 su_zhiwei_passed 时苏知微复活 -> ${text.match(re)?.[0]}`);
        }
      }
      if (sceneId === 'act4_arc_mortal_truth' && text.includes('两鬓斑白的苏知微')) {
        issues.push('act4_arc_mortal_truth[deceasedOnly]: 未置 su_zhiwei_passed 时苏知微复活');
      }
    }
    const act3DeadEcho = getActTransitionEcho(
      { ...stateForScene(deceasedOnlySu, 'act3', 'act3_opening'), ageMonths: 108 * 12, year: 2996 + 108 },
      'act3_opening',
      CONTENT_REGISTRY
    );
    if (act3DeadEcho && act3DeadEcho.bullets.join('\n').includes('灯火安康')) {
      issues.push('echo(act3_opening)[deceasedOnly/aged>105]: 苏知微辞世后前尘余波仍称灯火安康');
    }
    for (const endingId of ['ending_mortal_new_era', 'ending_sever_sky_solo']) {
      const s = { ...stateForScene(deceasedOnlySu, 'act6', 'act6_final_choice'), ageMonths: 50 * 12 };
      const ep = CONTENT_REGISTRY.endings[endingId].epilogue(s).join('\n');
      for (const re of resurrectPatterns) {
        if (re.test(ep)) {
          issues.push(`ending:${endingId}[deceasedOnly]: 未置 su_zhiwei_passed 时终局苏知微复活 -> ${ep.match(re)?.[0]}`);
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('L2A-3 苍溟永封与未重塑真身铁律：永封绝不越狱，残魂绝不实体饮酒抱臂', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const issues: string[] = [];

    const sealedState: GameState = {
      ...base,
      act: 'act5',
      realm: 'nascent_soul_early',
      lifespanYears: 950,
      flags: { ...base.flags, cangming_sealed: true, act4_cangming_sealed: true },
      companions: {
        ...base.companions,
        cang_ming: {
          met: true,
          affection: 80,
          stance: 'bonded',
          stage: 3,
          chronicle: [],
        },
      },
    };
    expect(isCompanionSealed(sealedState, 'cang_ming')).toBe(true);
    expect(getSanctuaryActivities(sealedState, 'cang_ming')).toHaveLength(0);
    expect(canTriggerMilestone1(sealedState, 'cang_ming')).toBe(false);
    expect(canCommitBond(sealedState, 'cang_ming', 'sworn').ok).toBe(false);

    const sealedSpeakRe = /苍溟[^，。！？\n]{0,14}(?:冷笑|笑道|护法|并肩|围炉|拔剑|长剑出鞘|踏雪|举杯)/;
    for (const [act, sceneId] of [
      ['act5', 'act5_arc_summit'],
      ['act5', 'act5_arc_final_eve'],
      ['act5', 'act5_deity_breakthrough'],
      ['act6', 'act6_sky_gate'],
      ['act6', 'act6_final_choice'],
    ] as Array<[ActId, string]>) {
      const s = stateForScene(sealedState, act, sceneId);
      const text = resolveParagraphs(CONTENT_REGISTRY.scenes[sceneId].paragraphs, s).join('\n');
      if (sealedSpeakRe.test(text)) {
        issues.push(`${sceneId}: 永封苍溟疑似越狱 -> ${text.match(sealedSpeakRe)?.[0]}`);
      }
    }
    for (const [endingId, ending] of Object.entries(CONTENT_REGISTRY.endings)) {
      const ep = ending.epilogue(stateForScene(sealedState, 'act6', 'act6_final_choice')).join('\n');
      if (sealedSpeakRe.test(ep)) {
        issues.push(`ending:${endingId}: 永封苍溟终局疑似越狱 -> ${ep.match(sealedSpeakRe)?.[0]}`);
      }
    }

    const ghostCmState: GameState = {
      ...base,
      act: 'act3',
      realm: 'foundation_mid',
      relics: ['charred_jade_relic'],
      tags: base.tags.filter((t) => t !== 'cangming_reborn'),
      companions: {
        ...base.companions,
        cang_ming: {
          met: true,
          affection: 82,
          stance: 'bonded',
          milestoneStage: 1,
          bondType: 'dao_partner',
          stage: 3,
          chronicle: [],
        },
      },
      daoPartnerId: 'cang_ming',
    };
    const embodiedRe = /(?:抱臂|两坛烈酒|举杯共饮|拍了拍你的肩|与你并肩踏雪)/;
    for (const act of ['act2', 'act3', 'act4'] as ActId[]) {
      const s = stateForScene(ghostCmState, act, `${act}_hub`);
      for (const actDef of getSanctuaryActivities(s, 'cang_ming')) {
        const res = performSanctuaryActivity(s, 'cang_ming', actDef.id);
        const text = `${res.title}\n${res.paragraphs.join('\n')}`;
        if (embodiedRe.test(text)) {
          issues.push(
            `sanctuary(${act}/${actDef.id}): 未重塑苍溟出现实体动作 -> ${text.match(embodiedRe)?.[0]}`
          );
        }
      }
      const m1 = triggerMilestone1(
        {
          ...s,
          companions: {
            ...s.companions,
            cang_ming: { ...s.companions.cang_ming, milestoneStage: 0 },
          },
        },
        'cang_ming'
      );
      if (m1.ok && embodiedRe.test(m1.paragraphs.join('\n'))) {
        issues.push(`sanctuary-m1(${act}): 未重塑苍溟出现实体动作`);
      }
      const bond = commitCompanionBond(
        {
          ...s,
          daoPartnerId: undefined,
          companions: {
            ...s.companions,
            cang_ming: { ...s.companions.cang_ming, bondType: 'none', milestoneStage: 1 },
          },
        },
        'cang_ming',
        'sworn'
      );
      if (bond.ok && embodiedRe.test(bond.paragraphs.join('\n'))) {
        issues.push(`sanctuary-bond(${act}): 未重塑苍溟结义出现实体动作`);
      }
      const partnerBond = commitCompanionBond(
        {
          ...s,
          daoPartnerId: undefined,
          companions: {
            ...s.companions,
            cang_ming: { ...s.companions.cang_ming, bondType: 'none', milestoneStage: 1 },
          },
        },
        'cang_ming',
        'dao_partner'
      );
      if (partnerBond.ok) {
        if (partnerBond.notice.includes('并肩醉剑')) {
          issues.push(`sanctuary-partner(${act}): 未重塑苍溟道侣通知误写「并肩醉剑」`);
        }
        if (embodiedRe.test(partnerBond.paragraphs.join('\n'))) {
          issues.push(`sanctuary-partner(${act}): 未重塑苍溟道侣出现实体动作`);
        }
      }
      for (const gid of ['soul_amber', 'ancient_rubbing', 'po_zhang_talisman', 'qingxin_herb']) {
        const giftState: GameState = {
          ...s,
          actionUses: {},
          market: { ...s.market, holdings: { [gid]: { qty: 1, avgCost: 20 } } },
        };
        const giftRes = giveSanctuaryGift(giftState, 'cang_ming', gid, CONTENT_REGISTRY);
        const giftTxt = giftRes.paragraphs.join('\n');
        if (giftRes.ok && /(?:接过|抱臂|微微颔首)/.test(giftTxt)) {
          issues.push(`sanctuary-gift(${act}/${gid}): 未重塑苍溟受礼出现实体动作 -> ${giftTxt}`);
        }
      }
      // 拜访苍溟场景（visit_cang_ming）及其全部可见选项不得对残魂写抱臂/渗入眉心
      const visitState: GameState = {
        ...s,
        currentSceneId: 'visit_cang_ming',
        market: { ...s.market, holdings: { soul_amber: { qty: 1, avgCost: 60 } } },
      };
      const visitScene = CONTENT_REGISTRY.scenes.visit_cang_ming;
      const visitPara = resolveParagraphs(visitScene.paragraphs, visitState).join('\n');
      if (/(?:抱臂|渗入眉心)/.test(visitPara)) {
        issues.push(`visit_cang_ming(${act}): 未重塑苍溟正文出现实体动作`);
      }
      for (const ch of visitScene.choices) {
        if (ch.visible && !ch.visible(visitState)) continue;
        const chText = [
          resolveTextValue(ch.label, visitState) ?? '',
          resolveTextValue(ch.subtext, visitState) ?? '',
          ...(ch.outcome ? resolveParagraphs(ch.outcome, visitState) : []),
        ].join('\n');
        if (/(?:抱臂|渗入眉心|并肩醉剑)/.test(chText)) {
          issues.push(`visit_cang_ming(${act}/${ch.id}): 未重塑苍溟选项出现实体动作`);
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('L2A-4 孤狼零故人与全员敌对铁律：终战与十二终局绝无幽灵故人或敌对围炉', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const issues: string[] = [];

    const loneWolf: GameState = {
      ...base,
      act: 'act6',
      realm: 'deity_transform',
      lifespanYears: 2000,
      spiritStones: 1500,
      might: 280,
      mind: 320,
      tags: ['origin_herbalist', 'merchant_fame'],
      companions: {
        shen_qingshuang: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
        xie_wujiu: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
        su_zhiwei: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
        cang_ming: { met: false, affection: 0, stance: 'unmet', stage: 0, chronicle: [] },
      },
    };

    const ghostNames = ['沈清霜', '谢无咎', '苏知微', '苍溟'];
    for (const [act, sceneId] of [
      ['act5', 'act5_arc_summit'],
      ['act5', 'act5_arc_final_eve'],
      ['act5', 'act5_deity_breakthrough'],
      ['act6', 'act6_sky_gate'],
    ] as Array<[ActId, string]>) {
      const s = stateForScene(loneWolf, act, sceneId);
      const text = resolveParagraphs(CONTENT_REGISTRY.scenes[sceneId].paragraphs, s).join('\n');
      for (const name of ghostNames) {
        if (text.includes(name)) {
          issues.push(`${sceneId}[loneWolf]: 全员未遇状态凭空提及「${name}」`);
        }
      }
    }

    for (const endingId of [
      'ending_sever_sky_solo',
      'ending_gilded_realm',
      'ending_earth_immortal',
      'ending_demonic_devour',
      'ending_mortal_new_era',
      'ending_false_ascension',
    ]) {
      const ep = CONTENT_REGISTRY.endings[endingId].epilogue(loneWolf).join('\n');
      for (const name of ghostNames) {
        if (ep.includes(name)) {
          issues.push(`ending:${endingId}[loneWolf]: 全员未遇状态终局凭空提及「${name}」`);
        }
      }
    }

    const allEstranged: GameState = {
      ...loneWolf,
      companions: {
        shen_qingshuang: { met: true, affection: -50, stance: 'estranged', stage: 3, chronicle: [] },
        xie_wujiu: { met: true, affection: -50, stance: 'estranged', stage: 3, chronicle: [] },
        su_zhiwei: { met: true, affection: -50, stance: 'estranged', stage: 3, chronicle: [] },
        cang_ming: { met: true, affection: -50, stance: 'estranged', stage: 3, chronicle: [] },
      },
    };
    const warmRe = /(?:围炉夜话|替你护法|与你并肩破门|笑问你)/;
    for (const [act, sceneId] of [
      ['act5', 'act5_arc_final_eve'],
      ['act5', 'act5_deity_breakthrough'],
    ] as Array<[ActId, string]>) {
      const s = stateForScene(allEstranged, act, sceneId);
      const text = resolveParagraphs(CONTENT_REGISTRY.scenes[sceneId].paragraphs, s).join('\n');
      if (warmRe.test(text)) {
        issues.push(`${sceneId}[allEstranged]: 全员反目态仍出现温情护法/围炉 -> ${text.match(warmRe)?.[0]}`);
      }
    }

    expect(issues).toEqual([]);
  });

  it('L2A-5 剧透迷雾与闭关隐藏铁律：卷一零线索全界面零剧透，闭关模式零原始数字泄露', () => {
    const spoilers = [
      '牧灵骗局',
      '收割大期',
      '伪天门',
      '天门九枢',
      '灵根牧种',
      '九剑尊血战',
      '斩天四代',
      '斩天四纪',
      '兄长失踪',
      '转运井',
      '长明大劫',
      '三千年收割',
      '长生烬',
      '太古无灵纪',
      '上古牧灵初纪',
      '避劫灰符',
      '沧溟星海',
      '星灰残笺',
      '归航古阵',
      '归航星阵',
      '聚灰高塔',
      '四代星图',
      '天门星枢残印',
      '玄霄长老',
      '青囊证道',
      '星海青囊丹',
      '太古灵潮盛衰碑',
    ];
    const issues: string[] = [];

    for (const origin of CONTENT_REGISTRY.origins) {
      const s = createInitialState(
        makeProfile({
          originId: origin.id,
          openingEventIds: ['ev_merchant_manual', 'ev_broken_engagement'],
        }),
        CONTENT_REGISTRY
      );

      const surfaces: Array<[string, string]> = [
        [
          'investigation',
          getInvestigationProgress(s, CONTENT_REGISTRY)
            .stages.map((st) => `${st.title} ${st.desc}`)
            .join('\n'),
        ],
        [
          'factions',
          getFactionStandings(s)
            .map((f) => `${f.name} ${f.category} ${f.region} ${f.powerStatus} ${f.summary}`)
            .join('\n'),
        ],
        [
          'regions',
          getWorldRegions(s)
            .map((r) => `${r.name} ${r.desc}`)
            .join('\n'),
        ],
        [
          'realmLadder',
          getRealmLadder(s, CONTENT_REGISTRY)
            .map((t) => `${t.name} ${t.desc}`)
            .join('\n'),
        ],
        [
          'climate',
          (() => {
            const c = getWorldClimateSnapshot(s);
            return `${c.veinLabel} ${c.skyStatus} ${c.societyStatus}`;
          })(),
        ],
        [
          'companions',
          (Object.keys(CONTENT_REGISTRY.companions) as CompanionId[])
            .map((cid) => {
              const def = CONTENT_REGISTRY.companions[cid];
              const title = typeof def.title === 'function' ? def.title(s) : def.title;
              const bio = typeof def.bio === 'function' ? def.bio(s) : def.bio;
              return `${title} ${bio}`;
            })
            .join('\n'),
        ],
        [
          `startScene:${s.currentSceneId}`,
          resolveParagraphs(CONTENT_REGISTRY.scenes[s.currentSceneId].paragraphs, s).join('\n'),
        ],
      ];

      for (const [surfaceName, text] of surfaces) {
        for (const sp of spoilers) {
          if (text.includes(sp)) {
            issues.push(`origin=${origin.id} ${surfaceName}: 卷一提前剧透「${sp}」`);
          }
        }
      }
    }

    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    for (const act of ['act1', 'act2', 'act3', 'act4', 'act5', 'act6'] as ActId[]) {
      const snap = getActProgressSnapshot(stateForScene(base, act, `${act}_hub`), false);
      if (/\d+\/\d+|当前\s*\d+/.test(snap.breakthroughProgressText)) {
        issues.push(`blindMode(${act}): 闭关模式泄露原始进度数字 -> ${snap.breakthroughProgressText}`);
      }
    }

    // 开局拾玉（0 线索）不得在焦黑断玉描述或苍溟小传剧透「苍溟/长明元年/沧溟星海/归航古阵」
    const jadeInit = createInitialState(
      makeProfile({ openingEventIds: ['ev_charred_jade', 'ev_merchant_manual'] }),
      CONTENT_REGISTRY
    );
    const cmDef = CONTENT_REGISTRY.companions.cang_ming;
    const cmZeroText = [
      CONTENT_REGISTRY.relics.charred_jade_relic.desc,
      typeof cmDef.title === 'function' ? cmDef.title(jadeInit) : cmDef.title,
      typeof cmDef.bio === 'function' ? cmDef.bio(jadeInit) : cmDef.bio,
    ].join('\n');
    for (const sp of ['长明大劫', '长明元年', '沧溟星海', '归航古阵']) {
      if (cmZeroText.includes(sp)) {
        issues.push(`act1-charred-jade: 0 线索断玉/小传剧透「${sp}」`);
      }
    }
    if (CONTENT_REGISTRY.relics.charred_jade_relic.desc.includes('苍溟')) {
      issues.push('charred_jade_relic.desc 不得直接剧透「苍溟」名讳');
    }

    // 卷三/卷四 0 线索世局、疆域与九州秘闻录严禁提前剧透中后期谜底
    const midSpoilers = [
      '护界进贡',
      '转运井',
      '兄长',
      '九剑尊血战',
      '牧灵骗局',
      '收割大期',
      '天门九枢',
      '地底枯脉逆阵',
      '长生烬',
      '避劫灰符',
      '沧溟星海',
      '星灰残笺',
      '归航古阵',
      '归航星阵',
      '聚灰高塔',
      '四代星图',
      '天门星枢残印',
      '玄霄长老',
      '青囊证道',
    ];
    for (const act of ['act3', 'act4'] as ActId[]) {
      const zeroState = { ...stateForScene(base, act, `${act}_hub`), truthClues: [] };
      const text = [
        ...getFactionStandings(zeroState).map((f) => `${f.powerStatus} ${f.summary}`),
        ...getWorldRegions(zeroState).map((r) => `${r.name} ${r.desc}`),
        ...getInvestigationProgress(zeroState, CONTENT_REGISTRY).stages.map(
          (st) => `${st.title} ${st.desc}`
        ),
      ].join('\n');
      for (const sp of midSpoilers) {
        if (text.includes(sp)) {
          issues.push(`${act}(0 clues): 世局/秘闻提前剧透「${sp}」`);
        }
      }
    }

    // 卷二 1 线索 / 卷四 1 条四阶线索时，秘闻阶段说明不得剧透未获线索
    const act2OneClue = getInvestigationProgress(
      { ...stateForScene(base, 'act2', 'act2_hub'), truthClues: ['clue_mortal_blindspot'] },
      CONTENT_REGISTRY
    )
      .stages.map((st) => `${st.title} ${st.desc}`)
      .join('\n');
    for (const sp of ['转运灵灰', '牧灵骗局', '收割大期', '天门九枢', '沧溟星海', '归航古阵', '星灰残笺']) {
      if (act2OneClue.includes(sp)) {
        issues.push(`act2(1 clue): 九州秘闻录提前剧透「${sp}」`);
      }
    }
    const act4OneStage4 = getInvestigationProgress(
      { ...stateForScene(base, 'act4', 'act4_hub'), truthClues: ['clue_mortal_bloodline'] },
      CONTENT_REGISTRY
    )
      .stages.map((st) => `${st.title} ${st.desc}`)
      .join('\n');
    for (const sp of ['收割铁证', '三千年收割大期', '天门九枢', '沧溟星海', '归航古阵', '星灰残笺']) {
      if (act4OneStage4.includes(sp)) {
        issues.push(`act4(1 stage4 clue): 九州秘闻录提前剧透「${sp}」`);
      }
    }

    // 卷五开篇 0 线索（且无星账总录）不得直泄星海谜底或无条件派发 clue_furnace_cycle
    const act5Zero = { ...stateForScene(base, 'act5', 'act5_opening'), truthClues: [], relics: [] };
    const act5Scene = CONTENT_REGISTRY.scenes.act5_opening;
    const act5Sub = resolveTextValue(act5Scene.subtitle, act5Zero) ?? '';
    const act5Choice = act5Scene.choices[0];
    const act5Effect =
      typeof act5Choice.effect === 'function' ? act5Choice.effect(act5Zero) : act5Choice.effect;
    const act5Climate = getWorldClimateSnapshot(act5Zero);
    if (
      act5Sub.includes('收割大期') ||
      act5Sub.includes('三千年星潮将启') ||
      act5Climate.skyStatus.includes('收割大期') ||
      act5Climate.skyStatus.includes('星灰残笺') ||
      act5Climate.skyStatus.includes('沧溟彼岸')
    ) {
      issues.push('act5_opening(0 clues): 副标或世局天象提前剧透星海终局谜底');
    }
    if (act5Effect?.addTruthClues?.includes('clue_furnace_cycle')) {
      issues.push('act5_opening(0 clues): 低线索无总录不应无条件派发 clue_furnace_cycle');
    }

    // 卷三 0 线索进入古星台 step1 后，疆域志亦不得提前泄星海旧史；实际卷三完成线程应正确揭雾
    const act3SoulStep1Zero = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      truthClues: [],
      flags: { ...base.flags, act3_soul_step1: true },
    };
    const act3SoulRegText = getWorldRegions(act3SoulStep1Zero)
      .map((r) => `${r.name} ${r.desc}`)
      .join('\n');
    if (act3SoulRegText.includes('九剑尊血战') || act3SoulRegText.includes('沧溟星海')) {
      issues.push('act3(0 clues + act3_soul_step1): 疆域志提前剧透古星台终局旧史');
    }
    const act3SectDone = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      completedThreads: ['thread_act3_sect', 'thread_act3_chamber'],
    };
    const act3FacDone = getFactionStandings(act3SectDone);
    const alDone = act3FacDone.find((f) => f.id === 'alliance');
    const tjDone = act3FacDone.find((f) => f.id === 'tianji');
    if (
      !alDone?.powerStatus.includes('守旧封脉') ||
      !tjDone?.powerStatus.includes('青州暗港高塔')
    ) {
      issues.push('act3(completed thread_act3_sect/chamber): 势力态势未识别真实卷三线程 ID');
    }

    // UI 源码闭关防线：CompanionSanctuary 闭关不得吐 ${progressPct}%，WorldStatusPanel 不得在 aria-label 吐 %，CavePanel 丹效与温养增幅须受 tianjiInsight 守卫
    const sanctUiSource = ts.sys.readFile(`${SRC_ROOT}/ui/CompanionSanctuary.tsx`) ?? '';
    if (sanctUiSource.includes('${progressPct}%') && sanctUiSource.includes('tianjiInsight ?')) {
      const blindPercentRe = /tianjiInsight\s*\?[^}]*:\s*`\$\{progressPct\}%`/;
      if (blindPercentRe.test(sanctUiSource)) {
        issues.push('CompanionSanctuary.tsx: 闭关模式不得以 ${progressPct}% 泄露好感原值');
      }
    }
    const worldUiSource = ts.sys.readFile(`${SRC_ROOT}/ui/WorldStatusPanel.tsx`) ?? '';
    if (/aria-label=\{`[^`]*veinPercent\}%`/.test(worldUiSource)) {
      issues.push('WorldStatusPanel.tsx: 灵脉进度条 aria-label 不得残留 %');
    }
    const caveUiSource = ts.sys.readFile(`${SRC_ROOT}/ui/CavePanel.tsx`) ?? '';
    if (!caveUiSource.includes('tianjiInsight &&') || !/tianjiInsight\s*\?/.test(caveUiSource)) {
      issues.push('CavePanel.tsx: 洞府闭关界面缺少 tianjiInsight 隐藏守卫');
    }

    expect(issues).toEqual([]);
  });

  it('L2A-6 季节守卫（防夏雪）：夏季渲染非恒雪白名单场景与全结局不得凭空出现残雪/大雪', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const summerBase: GameState = { ...base, seasonIndex: 1 }; // 夏
    const snowRe = /(?:残雪|积雪|大雪纷飞|漫天风雪)/;
    const issues: string[] = [];

    for (const [sceneId, scene] of Object.entries(CONTENT_REGISTRY.scenes)) {
      if (PERMAFROST_OR_WINTER_SCENE_WHITELIST.has(sceneId)) continue;
      const s = stateForScene(summerBase, scene.act, sceneId);
      const text = resolveParagraphs(scene.paragraphs, s).join('\n');
      if (snowRe.test(text)) {
        issues.push(`${sceneId}[夏]: 非恒雪场景出现季节错位词 -> ${text.match(snowRe)?.[0]}`);
      }
    }

    for (const [endingId, ending] of Object.entries(CONTENT_REGISTRY.endings)) {
      const s = stateForScene(summerBase, 'act6', 'act6_final_choice');
      const ep = ending.epilogue(s).join('\n');
      if (snowRe.test(ep)) {
        issues.push(`ending:${endingId}[夏]: 夏季终局出现季节错位词 -> ${ep.match(snowRe)?.[0]}`);
      }
    }

    expect(issues).toEqual([]);
  });

  it('L2A-7 全跨卷「前尘余波」极限状态全检：零占位符残余、零凡人并肩天门、零未遇幽灵', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const openingScenes: Array<[ActId, string]> = [
      ['act2', 'act2_opening_qingyun'],
      ['act2', 'act2_opening_darkmarket'],
      ['act2', 'act2_opening_wanderer'],
      ['act3', 'act3_opening'],
      ['act4', 'act4_opening'],
      ['act5', 'act5_opening'],
      ['act6', 'act6_sky_gate'],
    ];

    const profiles: Array<[string, GameState]> = [
      ['loneWolf', base],
      [
        'suPartnerAlive',
        {
          ...base,
          daoPartnerId: 'su_zhiwei',
          flags: { su_zhiwei_saved_longlife: true },
          companions: {
            ...base.companions,
            su_zhiwei: {
              met: true,
              affection: 95,
              stance: 'bonded',
              bondType: 'dao_partner',
              stage: 4,
              chronicle: [],
            },
          },
        },
      ],
      [
        'suImmortalPartner',
        {
          ...base,
          daoPartnerId: 'su_zhiwei',
          flags: { su_zhiwei_saved_longlife: true, su_zhiwei_immortal_dao: true },
          tags: [...base.tags, 'su_medical_dao'],
          companions: {
            ...base.companions,
            su_zhiwei: {
              met: true,
              affection: 95,
              stance: 'bonded',
              bondType: 'dao_partner',
              stage: 4,
              chronicle: [],
            },
          },
        },
      ],
      [
        'suDeadCmSealed',
        {
          ...base,
          flags: { su_zhiwei_passed: true, cangming_sealed: true, act4_cangming_sealed: true },
          companions: {
            ...base.companions,
            su_zhiwei: {
              met: true,
              affection: 80,
              stance: 'bonded',
              deceased: true,
              deceasedYear: 3058,
              stage: 4,
              chronicle: [],
            },
            cang_ming: { met: true, affection: 60, stance: 'confidant', stage: 3, chronicle: [] },
          },
        },
      ],
    ];

    const issues: string[] = [];
    for (const [label, templateState] of profiles) {
      for (const [act, sceneId] of openingScenes) {
        const baseForAct = stateForScene(templateState, act, sceneId);
        const s =
          label === 'suPartnerAlive' && (act === 'act4' || act === 'act5' || act === 'act6')
            ? { ...baseForAct, ageMonths: 90 * 12, year: 2996 + 90 }
            : baseForAct;
        const echo = getActTransitionEcho(s, sceneId, CONTENT_REGISTRY);
        if (!echo) continue;
        const txt = `${echo.actBanner}\n${echo.bullets.join('\n')}`;
        issues.push(...collectRuntimeTextIssues(`echo:${label}@${sceneId}`, txt));
        if (label === 'suPartnerAlive' && txt.includes('并肩迎向天门')) {
          issues.push(`echo:${label}@${sceneId}: 凡人道侣苏知微误写「并肩迎向天门」`);
        }
        if (
          label === 'suImmortalPartner' &&
          sceneId === 'act6_sky_gate' &&
          !txt.includes('医道长生道侣【苏知微】')
        ) {
          issues.push(`echo:${label}@${sceneId}: 青囊证道道侣苏知微未正确渲染同行余波`);
        }
        if (label === 'loneWolf' && /(?:沈清霜|谢无咎|苏知微|苍溟)/.test(txt)) {
          issues.push(`echo:${label}@${sceneId}: 孤狼零故人前尘余波凭空提及故人 -> ${txt}`);
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('L2A-8 枢纽/关口/终局门槛对齐与雅阁调度状态闭环', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

    // 1. 卷二/三/四 枢纽破境提示与真实关口灵石门槛严格对齐（220 / 420 / 520）
    const act2GateChoice = CONTENT_REGISTRY.scenes.act2_hub.choices.find(
      (c) => c.id === 'hub_foundation_gate'
    )!;
    const act2Short = {
      ...stateForScene(base, 'act2', 'act2_hub'),
      spiritStones: 200,
      mind: 55,
      tags: ['merchant_fame'],
      relics: [],
    };
    expect(resolveTextValue(act2GateChoice.subtext, act2Short) ?? '').not.toContain('当前筹备：');
    const act2Ready = { ...act2Short, spiritStones: 220 };
    expect(resolveTextValue(act2GateChoice.subtext, act2Ready) ?? '').toContain('220灵石齐备');

    const act3GateChoice = CONTENT_REGISTRY.scenes.act3_hub.choices.find(
      (c) => c.id === 'hub3_golden_core_gate'
    )!;
    const act3Short = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      spiritStones: 380,
      tags: ['merchant_fame'],
      relics: [],
    };
    expect(resolveTextValue(act3GateChoice.subtext, act3Short) ?? '').not.toContain('四百二十灵石齐备');
    const act3Ready = { ...act3Short, spiritStones: 420 };
    expect(resolveTextValue(act3GateChoice.subtext, act3Ready) ?? '').toContain('四百二十灵石齐备');

    const act4GateChoice = CONTENT_REGISTRY.scenes.act4_hub.choices.find(
      (c) => c.id === 'hub4_nascent_gate'
    )!;
    const act4Short = {
      ...stateForScene(base, 'act4', 'act4_hub'),
      spiritStones: 500,
      tags: ['merchant_fame'],
      relics: [],
    };
    expect(resolveTextValue(act4GateChoice.subtext, act4Short) ?? '').not.toContain('财力阵势充裕');
    const act4Ready = { ...act4Short, spiritStones: 520 };
    expect(resolveTextValue(act4GateChoice.subtext, act4Ready) ?? '').toContain('财力阵势充裕');

    // 2. 【万金通万界】百宝商网门槛与 act5_6.ts 统一为谢无咎好感 >= 30
    const gildedLowXie: GameState = {
      ...stateForScene(base, 'act6', 'act6_final_choice'),
      spiritStones: 200,
      relics: [],
      companions: {
        ...base.companions,
        xie_wujiu: { met: true, affection: 25, stance: 'stranger', stage: 2, chronicle: [] },
      },
    };
    expect(
      CONTENT_REGISTRY.endings.ending_gilded_realm.epilogue(gildedLowXie).join('\n')
    ).not.toContain('百宝商盟公契网');
    const gildedHighXie: GameState = {
      ...gildedLowXie,
      companions: {
        ...gildedLowXie.companions,
        xie_wujiu: { ...gildedLowXie.companions.xie_wujiu, affection: 30, stance: 'confidant' },
      },
    };
    expect(
      CONTENT_REGISTRY.endings.ending_gilded_realm.epilogue(gildedHighXie).join('\n')
    ).toContain('百宝商盟公契网');

    // 3. 调度器在卷一/卷六/同step决裂/未过M1/苏垂暮时不弹假「仙缘契机/结契契机」
    const act1Cross = applyEffect(
      {
        ...base,
        act: 'act1',
        companions: {
          ...base.companions,
          shen_qingshuang: { met: true, affection: 25, stance: 'stranger', stage: 1, chronicle: [] },
        },
      },
      { companionUpdates: { shen_qingshuang: { affectionDelta: 10 } } },
      CONTENT_REGISTRY
    ).state;
    expect(act1Cross.recentNotices.join('\n')).not.toContain('仙缘契机');

    const breakSameStep = applyEffect(
      {
        ...base,
        act: 'act2',
        companions: {
          ...base.companions,
          shen_qingshuang: { met: true, affection: 25, stance: 'stranger', stage: 1, chronicle: [] },
        },
      },
      { companionUpdates: { shen_qingshuang: { affectionDelta: 10, setStance: 'estranged' } } },
      CONTENT_REGISTRY
    ).state;
    expect(breakSameStep.recentNotices.join('\n')).not.toContain('仙缘契机');

    const skipM1Cross75 = applyEffect(
      {
        ...base,
        act: 'act2',
        companions: {
          ...base.companions,
          xie_wujiu: {
            met: true,
            affection: 70,
            stance: 'confidant',
            milestoneStage: 0,
            stage: 2,
            chronicle: [],
          },
        },
      },
      { companionUpdates: { xie_wujiu: { affectionDelta: 10 } } },
      CONTENT_REGISTRY
    ).state;
    expect(skipM1Cross75.recentNotices.join('\n')).not.toContain('结契契机');

    // 4. 非道侣 su_hearth_pulse 不静默涤血煞且通知精确为 +11
    const swornSuTainted: GameState = {
      ...base,
      act: 'act3',
      tags: ['blood_pill_tainted'],
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 82,
          stance: 'bonded',
          bondType: 'sworn',
          milestoneStage: 2,
          stage: 3,
          chronicle: [],
        },
      },
    };
    const pulseRes = performSanctuaryActivity(swornSuTainted, 'su_zhiwei', 'su_hearth_pulse');
    expect(pulseRes.ok).toBe(true);
    expect(pulseRes.state.tags).toContain('blood_pill_tainted');
    expect(pulseRes.notice).toContain('心境 +11');
    expect(pulseRes.notice).not.toContain('+15');

    // 5. 终局状态关闭雅阁；卷五高龄苏知微禁新结契但可寄驿札与远信赠礼
    const endedState: GameState = { ...swornSuTainted, endingId: 'ending_qingzhou_hearth' };
    expect(getSanctuaryActivities(endedState, 'su_zhiwei')).toHaveLength(0);
    expect(canTriggerMilestone1(endedState, 'su_zhiwei')).toBe(false);

    const act5SeniorSu: GameState = {
      ...base,
      act: 'act5',
      realm: 'nascent_soul_early',
      lifespanYears: 950,
      ageMonths: 100 * 12,
      year: 2996 + 100,
      flags: { su_zhiwei_saved_longlife: true },
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 82,
          stance: 'confidant',
          milestoneStage: 1,
          stage: 4,
          chronicle: [],
        },
      },
    };
    expect(canCommitBond(act5SeniorSu, 'su_zhiwei', 'dao_partner').ok).toBe(false);
    expect(getSanctuaryActivities(act5SeniorSu, 'su_zhiwei').length).toBeGreaterThan(0);

    // 6. 卷四高龄苏知微（95..135 岁）：未赴槐阴时为 farewell 态，已结案或错过槐阴后切为 senior 态（不引导不可达场景）
    const act4SuFarewell: GameState = {
      ...base,
      act: 'act4',
      realm: 'golden_core_early',
      lifespanYears: 480,
      ageMonths: 100 * 12,
      year: 2996 + 100,
      flags: { su_zhiwei_saved_longlife: true },
      activeThreads: ['thread_act4_mortal'],
      companions: {
        ...base.companions,
        su_zhiwei: { met: true, affection: 82, stance: 'bonded', milestoneStage: 1, stage: 4, chronicle: [], letters: [] },
      },
    };
    expect(isSuAct4FarewellStage(act4SuFarewell, 'su_zhiwei')).toBe(true);
    expect(isSuAct5SeniorStage(act4SuFarewell, 'su_zhiwei')).toBe(false);

    const act4SuAfterMortalDone: GameState = {
      ...act4SuFarewell,
      activeThreads: [],
      completedThreads: ['thread_act4_mortal'],
    };
    expect(isSuAct4FarewellStage(act4SuAfterMortalDone, 'su_zhiwei')).toBe(false);
    expect(isSuAct5SeniorStage(act4SuAfterMortalDone, 'su_zhiwei')).toBe(true);
    expect(getSanctuaryActivities(act4SuAfterMortalDone, 'su_zhiwei').length).toBeGreaterThan(0);

    // 7. 跨卷连续游玩临界态实测：苍溟 35~50 塑骨 / 沈清霜 rival 翻越 -5 / 卷三 77→78 临终 / 终局不弹契机 / 坐化场景区分 / 死手来源对齐
    const cmRebirthState: GameState = {
      ...stateForScene(base, 'act4', 'act4_arc_cangming_rebirth'),
      relics: ['soul_nourishing_wood', 'charred_jade_relic'],
      companions: {
        ...base.companions,
        cang_ming: { met: true, affection: 40, stance: 'confidant', stage: 4, chronicle: [] },
      },
    };
    const cmStep = advanceChoice(cmRebirthState, 'cm_rebirth_wood', CONTENT_REGISTRY).state;
    expect(cmStep.flags.cm_rebirth_mode).toBe('trusted');
    expect(cmStep.pendingTransition?.paragraphs.join('\n') ?? '').toContain('命归我自持');
    expect(cmStep.pendingTransition?.paragraphs.join('\n') ?? '').not.toContain('反客为主');

    const shenRivalState: GameState = {
      ...stateForScene(base, 'act4', 'act4_arc_zhantian_2'),
      alignment: { righteous: 10, worldly: 0 },
      companions: {
        ...base.companions,
        shen_qingshuang: { met: true, affection: -8, stance: 'rival', stage: 3, chronicle: [] },
      },
    };
    const ztStep = advanceChoice(shenRivalState, 'zt2_rebuild_alliance', CONTENT_REGISTRY).state;
    expect(ztStep.flags.zt2_shen_was_ally).toBe(false);
    expect(ztStep.pendingTransition?.paragraphs.join('\n') ?? '').toContain('仍必拦你前路');
    expect(ztStep.pendingTransition?.paragraphs.join('\n') ?? '').not.toContain('并肩立于坛侧');

    const suBoundaryState: GameState = {
      ...stateForScene(base, 'act3', 'act3_arc_hearth_1'),
      ageMonths: 77 * 12,
      year: 2996 + 77,
      flags: { su_zhiwei_saved_longlife: false },
      companions: {
        ...base.companions,
        su_zhiwei: { met: true, affection: 60, stance: 'confidant', stage: 3, chronicle: [] },
      },
    };
    const hearthStep1 = advanceChoice(suBoundaryState, 'hearth1_stay_companion', CONTENT_REGISTRY).state;
    const hearthScene2State = commitTransition(hearthStep1, CONTENT_REGISTRY).state;
    expect(hearthScene2State.currentSceneId).toBe('act3_arc_hearth_2');
    const hearth2Paras = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act3_arc_hearth_2.paragraphs,
      hearthScene2State
    ).join('\n');
    expect(hearth2Paras).toContain('人活一世，还能求什么');
    expect(hearth2Paras).not.toContain('绝笔');

    // 终局步不弹出假「仙缘契机 / 结契契机」
    const hearthEndingPre: GameState = {
      ...stateForScene(base, 'act3', 'act3_arc_hearth_2'),
      ageMonths: 45 * 12,
      year: 2996 + 45,
      flags: { su_zhiwei_saved_longlife: true },
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 26,
          stance: 'stranger',
          milestoneStage: 0,
          stage: 3,
          chronicle: [],
        },
      },
    };
    const hearthEndRes = advanceChoice(hearthEndingPre, 'hearth2_stay_ending', CONTENT_REGISTRY).state;
    const hearthEndNotices = [
      ...hearthEndRes.recentNotices,
      ...(hearthEndRes.pendingTransition?.notices ?? []),
    ].join('\n');
    expect(hearthEndNotices).not.toContain('仙缘契机');
    expect(hearthEndNotices).not.toContain('结契契机');

    // 闭死关枯坐坐化 → 坐化于闭关静室；非闭关游历坐化 → 气绝于问道途中（v2.0 炼气圆满寿元 135 载）
    const grindDeathPre: GameState = {
      ...stateForScene(base, 'act2', 'act2_foundation_gate'),
      realm: 'qi_peak',
      lifespanYears: 135,
      ageMonths: 125 * 12,
      year: 2996 + 125,
      relics: [],
    };
    const grindDeathRes = advanceChoice(grindDeathPre, 'found_slow_grind', CONTENT_REGISTRY).state;
    expect(grindDeathRes.historyLog[grindDeathRes.historyLog.length - 1]?.summary).toContain(
      '坐化于闭关静室'
    );

    const errandDeathPre: GameState = {
      ...stateForScene(base, 'act2', 'act2_action_commission'),
      realm: 'qi_peak',
      lifespanYears: 135,
      ageMonths: 134 * 12 + 10,
      year: 2996 + 134,
      might: 50,
      relics: [],
    };
    const errandDeathRes = advanceChoice(errandDeathPre, 'a2_job_beast', CONTENT_REGISTRY).state;
    expect(errandDeathRes.historyLog[errandDeathRes.historyLog.length - 1]?.summary).toContain(
      '气绝于问道途中'
    );

    // 卷三总账堂纯越阶战力胁迫（无死手）不幻觉「暗桩先手 / 死手暗网」
    const purePowerChamber: GameState = {
      ...stateForScene(base, 'act3', 'act3_arc_chamber_2'),
      might: 140,
      tags: ['sword_intent_seed', 'demonic_sovereign'],
      relics: ['severing_sword_embryo', 'broken_sky_seal'],
      flags: { act3_chamber_mode: 'solo', foundation_grade: 'sword_ancient', overmatch_drill_act3: true },
    };
    const chamberStep = advanceChoice(
      purePowerChamber,
      'chamber2_seize_ledger_deal',
      CONTENT_REGISTRY
    ).state;
    const chamberText = [
      ...(chamberStep.pendingTransition?.paragraphs ?? []),
      chamberStep.lastBridgeNote ?? '',
      chamberStep.historyLog[chamberStep.historyLog.length - 1]?.summary ?? '',
    ].join('\n');
    expect(chamberStep.flags.chamber2_coercion_result).toBe('success');
    expect(chamberStep.flags.chamber2_used_switch).toBe(false);
    expect(chamberText).not.toContain('暗桩先手');
    expect(chamberText).not.toContain('死手暗网');
    expect(chamberText).not.toContain('凭死手');
  });

  it('L2A-9 Slice 10 七大 React UI 组件实渲染守卫：闭关零百分比、闭阁零结契徽章、零周目万象志去剧透与边界交互一致性', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const stripTags = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const emptyMeta = {
      schemaVersion: 2,
      totalRuns: 0,
      unlockedEndings: [],
      unlockedTruthClues: [],
      seenTags: [],
      seenRelics: [],
      metCompanions: [],
      companionBestStance: {},
    };
    const noop = () => {};

    // 1. CompanionSanctuary 闭关模式（tianjiInsight = false）：纯文本零 %、零 30/75 刻度、负好感标心存芥蒂
    const blindSanctState: GameState = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      companions: {
        ...base.companions,
        shen_qingshuang: { met: true, affection: 48, stance: 'confidant', milestoneStage: 0, stage: 2, chronicle: [], letters: [] },
        xie_wujiu: { met: true, affection: -8, stance: 'stranger', milestoneStage: 0, stage: 1, chronicle: [], letters: [] },
      },
    };
    const blindShenHtml = renderToStaticMarkup(
      React.createElement(CompanionSanctuary, {
        state: blindSanctState,
        registry: CONTENT_REGISTRY,
        tianjiInsight: false,
        initialCompanionId: 'shen_qingshuang',
        onUpdateState: noop,
      })
    );
    const blindShenText = stripTags(blindShenHtml);
    expect(blindShenText).not.toMatch(/\d+\s*%/);
    expect(blindShenText).not.toContain('30 ·');
    expect(blindShenText).not.toContain('75 ·');
    expect(blindShenText).not.toContain('48 / 100');

    const negXieHtml = renderToStaticMarkup(
      React.createElement(CompanionSanctuary, {
        state: blindSanctState,
        registry: CONTENT_REGISTRY,
        tianjiInsight: false,
        initialCompanionId: 'xie_wujiu',
        onUpdateState: noop,
      })
    );
    expect(stripTags(negXieHtml)).toContain('心存芥蒂');
    expect(stripTags(negXieHtml)).not.toContain('渐生默契');

    // 2. 凡人道侣苏知微（卷三在世）显示通用表述、零「双修共鸣已启」
    const suPartnerAct3: GameState = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      ageMonths: 40 * 12,
      year: 2996 + 40,
      daoPartnerId: 'su_zhiwei',
      flags: { su_zhiwei_saved_longlife: true },
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 90,
          stance: 'bonded',
          bondType: 'dao_partner',
          milestoneStage: 2,
          stage: 3,
          chronicle: [],
          letters: [],
        },
      },
    };
    const suPartnerHtml = renderToStaticMarkup(
      React.createElement(CompanionSanctuary, {
        state: suPartnerAct3,
        registry: CONTENT_REGISTRY,
        tianjiInsight: true,
        initialCompanionId: 'su_zhiwei',
        onUpdateState: noop,
      })
    );
    expect(stripTags(suPartnerHtml)).toContain('此生唯一 · 专属雅叙已启');
    expect(stripTags(suPartnerHtml)).not.toContain('双修共鸣已启');

    // 3. 卷六 / 早期终局：CompanionSanctuary、DrawerPanels(故人志)、TopStatusBar 全面闭阁且零「可定结契」与红点
    const act6ClosedState: GameState = {
      ...stateForScene(base, 'act6', 'act6_sky_gate'),
      daoPartnerId: 'shen_qingshuang',
      companions: {
        ...base.companions,
        shen_qingshuang: {
          met: true,
          affection: 92,
          stance: 'bonded',
          bondType: 'dao_partner',
          milestoneStage: 2,
          stage: 4,
          chronicle: [],
          letters: [],
        },
        xie_wujiu: {
          met: true,
          affection: 85,
          stance: 'bonded',
          bondType: 'none',
          milestoneStage: 1,
          stage: 4,
          chronicle: [],
          letters: [],
        },
        su_zhiwei: {
          met: true,
          affection: 80,
          stance: 'bonded',
          deceased: true,
          deceasedYear: 3060,
          stage: 4,
          chronicle: [],
          letters: [],
        },
      },
    };
    expect(getCompanionStatusBadge(act6ClosedState, 'xie_wujiu').subLabel).toBeUndefined();
    const act6SanctHtml = renderToStaticMarkup(
      React.createElement(CompanionSanctuary, {
        state: act6ClosedState,
        registry: CONTENT_REGISTRY,
        tianjiInsight: true,
        initialCompanionId: 'xie_wujiu',
        onUpdateState: noop,
      })
    );
    const act6SanctText = stripTags(act6SanctHtml);
    expect(act6SanctText).toContain('雅阁暂闭');
    expect(act6SanctText).toContain('沈清霜');
    expect(act6SanctText).not.toContain('可定结契');
    expect(act6SanctText).not.toContain('择定此生名分');

    const act6DeadSuSanctHtml = renderToStaticMarkup(
      React.createElement(CompanionSanctuary, {
        state: act6ClosedState,
        registry: CONTENT_REGISTRY,
        tianjiInsight: true,
        initialCompanionId: 'su_zhiwei',
        onUpdateState: noop,
      })
    );
    expect(stripTags(act6DeadSuSanctHtml)).not.toContain('仍可于此焚香追思');

    const act6DrawerCompHtml = renderToStaticMarkup(
      React.createElement(DrawerPanels, {
        activeTab: 'companions',
        state: act6ClosedState,
        registry: CONTENT_REGISTRY,
        meta: emptyMeta,
        checkpoints: [],
        manualSlots: [],
        tianjiInsight: true,
        instantText: true,
        onOpenSanctuary: noop,
        onUpdateState: noop,
        onToggleInstantText: noop,
        onClose: noop,
        onCreateManualSave: noop,
        onDeleteManualSave: noop,
        onLoadSave: noop,
        onImportState: noop,
      })
    );
    const act6DrawerCompText = stripTags(act6DrawerCompHtml);
    expect(act6DrawerCompText).not.toContain('可定结契');
    expect(act6DrawerCompText).not.toContain('可赴仙缘雅阁定契');
    expect(act6DrawerCompText).toContain('览旧信 / 编年');

    const act6TopBarHtml = renderToStaticMarkup(
      React.createElement(TopStatusBar, {
        state: act6ClosedState,
        registry: CONTENT_REGISTRY,
        prefs: { tianjiInsight: true, theme: 'parchment', instantText: true },
        activeDrawer: null,
        onOpenDrawer: noop,
        onToggleTianji: noop,
        onToggleTheme: noop,
        onGoTitle: noop,
      })
    );
    expect(act6TopBarHtml).not.toContain('nav-dot');
    const act6TopBarText = stripTags(act6TopBarHtml);
    expect(act6TopBarText).toContain('推演:开');
    expect(act6TopBarText).toContain('洞府');
    expect(act6TopBarText).not.toContain('天机:');
    expect(act6TopBarText).not.toContain('天机洞见');

    const blindTopBarText = stripTags(
      renderToStaticMarkup(
        React.createElement(TopStatusBar, {
          state: act6ClosedState,
          registry: CONTENT_REGISTRY,
          prefs: { tianjiInsight: false, theme: 'parchment', instantText: true },
          activeDrawer: null,
          onOpenDrawer: noop,
          onToggleTianji: noop,
          onToggleTheme: noop,
          onGoTitle: noop,
        })
      )
    );
    expect(blindTopBarText).toContain('闭关');
    expect(blindTopBarText).not.toContain('天机:');
    expect(blindTopBarText).not.toContain('天机洞见');

    // 4. 卷四苏垂暮（道侣，95..135 岁）：顶部横幅不写「专属雅叙已启」，不出现「可定结契」
    const act4SuPartnerFarewell: GameState = {
      ...stateForScene(base, 'act4', 'act4_hub'),
      ageMonths: 100 * 12,
      year: 2996 + 100,
      daoPartnerId: 'su_zhiwei',
      flags: { su_zhiwei_saved_longlife: true },
      activeThreads: ['thread_act4_mortal'],
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 95,
          stance: 'bonded',
          bondType: 'dao_partner',
          milestoneStage: 2,
          stage: 4,
          chronicle: [],
          letters: [],
        },
      },
    };
    const act4SuFarewellHtml = renderToStaticMarkup(
      React.createElement(CompanionSanctuary, {
        state: act4SuPartnerFarewell,
        registry: CONTENT_REGISTRY,
        tianjiInsight: true,
        initialCompanionId: 'su_zhiwei',
        onUpdateState: noop,
      })
    );
    expect(stripTags(act4SuFarewellHtml)).toContain('已入暮年 · 请赴青州槐阴');
    expect(stripTags(act4SuFarewellHtml)).not.toContain('专属雅叙已启');

    // 5. 零周目万象志与行囊命格：终局录启用迷雾提示，奇物来源表零剧透，且遵循「天机」三分原则
    const statusDrawerText = stripTags(
      renderToStaticMarkup(
        React.createElement(DrawerPanels, {
          activeTab: 'status',
          state: base,
          registry: CONTENT_REGISTRY,
          meta: emptyMeta,
          checkpoints: [],
          manualSlots: [],
          tianjiInsight: false,
          instantText: true,
          onToggleInstantText: noop,
          onClose: noop,
          onCreateManualSave: noop,
          onDeleteManualSave: noop,
          onLoadSave: noop,
          onImportState: noop,
        })
      )
    );
    expect(statusDrawerText).toContain('九州秘闻录');
    expect(statusDrawerText).toContain('随身奇物');
    for (const banned of ['天机勘验录', '具名奇物', '天时筹度', '占一席天时大势']) {
      expect(statusDrawerText).not.toContain(banned);
    }

    const metaDrawerHtml = renderToStaticMarkup(
      React.createElement(DrawerPanels, {
        activeTab: 'meta',
        state: base,
        registry: CONTENT_REGISTRY,
        meta: emptyMeta,
        checkpoints: [],
        manualSlots: [],
        tianjiInsight: false,
        instantText: true,
        onToggleInstantText: noop,
        onClose: noop,
        onCreateManualSave: noop,
        onDeleteManualSave: noop,
        onLoadSave: noop,
        onImportState: noop,
      })
    );
    const metaDrawerText = stripTags(metaDrawerHtml);
    expect(metaDrawerText).toContain('初通任一终局后显线索');
    expect(metaDrawerText).toContain('秘闻残卷');
    expect(metaDrawerText).not.toContain('天机残卷');
    for (const sp of ['逆吞天门', '假死隐世', '谢无咎', '古脉逆阵', '飞升碑背', '沧溟星海', '归航星阵']) {
      expect(metaDrawerText).not.toContain(sp);
    }
    const allRelicHints = Object.values(RELIC_ORIGIN_HINTS).join('\n');
    for (const sp of ['谢无咎', '古脉逆阵', '飞升碑背', '牧灵', '收割', '沧溟星海', '归航星阵', '斩天会']) {
      expect(allRelicHints).not.toContain(sp);
    }
    const allFogHints = Object.values(FOG_ENDING_HINTS).join('\n');
    for (const sp of ['逆吞天门', '假死', '收割', '牧灵', '铁证', '沧溟星海', '归航星阵']) {
      expect(allFogHints).not.toContain(sp);
    }

    // 5b. 卷一故人志不误标「结契」；早期终局（endingId）同步关闭 TopStatusBar 红点与雅阁
    const act1CompDrawerHtml = renderToStaticMarkup(
      React.createElement(DrawerPanels, {
        activeTab: 'companions',
        state: {
          ...base,
          act: 'act1',
          companions: {
            ...base.companions,
            shen_qingshuang: { met: true, affection: 80, stance: 'bonded', milestoneStage: 0, stage: 1, chronicle: [], letters: [] },
          },
        },
        registry: CONTENT_REGISTRY,
        meta: emptyMeta,
        checkpoints: [],
        manualSlots: [],
        tianjiInsight: true,
        instantText: true,
        onOpenSanctuary: noop,
        onUpdateState: noop,
        onToggleInstantText: noop,
        onClose: noop,
        onCreateManualSave: noop,
        onDeleteManualSave: noop,
        onLoadSave: noop,
        onImportState: noop,
      })
    );
    const act1CompDrawerText = stripTags(act1CompDrawerHtml);
    expect(act1CompDrawerText).toContain('入仙缘雅阁 · 雅叙 / 赠礼');
    expect(act1CompDrawerText).not.toContain('雅叙 / 赠礼 / 结契');
    expect(act1CompDrawerText).not.toContain('可定结契');

    const earlyEndingState: GameState = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      endingId: 'ending_qingzhou_hearth',
      companions: {
        ...base.companions,
        shen_qingshuang: { met: true, affection: 85, stance: 'bonded', milestoneStage: 1, stage: 3, chronicle: [], letters: [] },
      },
    };
    const earlyEndTopBarHtml = renderToStaticMarkup(
      React.createElement(TopStatusBar, {
        state: earlyEndingState,
        registry: CONTENT_REGISTRY,
        prefs: { tianjiInsight: true, theme: 'parchment', instantText: true },
        activeDrawer: null,
        onOpenDrawer: noop,
        onToggleTianji: noop,
        onToggleTheme: noop,
        onGoTitle: noop,
      })
    );
    expect(earlyEndTopBarHtml).not.toContain('nav-dot');

    // 6. EndingView 至交故人包含仅经雅阁升至 affection >= 30 的故人
    const endingState: GameState = {
      ...stateForScene(base, 'act6', 'act6_final_choice'),
      endingId: 'ending_sever_sky_solo',
      companions: {
        ...base.companions,
        xie_wujiu: { met: true, affection: 36, stance: 'stranger', stage: 2, chronicle: [] },
      },
    };
    const endingHtml = renderToStaticMarkup(
      React.createElement(EndingView, {
        state: endingState,
        registry: CONTENT_REGISTRY,
        onRewindSaves: noop,
        onStartNewRun: noop,
        onOpenMeta: noop,
        onGoTitle: noop,
      })
    );
    const endingText = stripTags(endingHtml);
    expect(endingText).toContain('谢无咎');
    expect(endingText).toContain('此世秘闻');
    expect(endingText).toContain('随身奇物');
    expect(endingText).not.toContain('此世天机');
    expect(endingText).not.toContain('具名奇物');

    // 7. WorldStatusPanel 灵脉 aria-label 零 %
    const worldHtml = renderToStaticMarkup(
      React.createElement(WorldStatusPanel, {
        state: base,
        registry: CONTENT_REGISTRY,
        tianjiInsight: false,
      })
    );
    expect(worldHtml).toContain('aria-label="九州灵脉：灵潮缓退（约余五成半）"');
    expect(worldHtml).not.toMatch(/aria-label="[^"]*%/);

    // 8. ReaderView 卷一枢纽去双括号 & 单选项显单键 1（非 1-1）
    const act1HubHtml = renderToStaticMarkup(
      React.createElement(ReaderView, {
        state: { ...base, currentSceneId: 'act1_qinglan_arrival' },
        scene: CONTENT_REGISTRY.scenes.act1_qinglan_arrival,
        registry: CONTENT_REGISTRY,
        tianjiInsight: false,
        instantText: true,
        drawerOpen: false,
        loadNonce: 0,
        onSelectChoice: noop,
        onCommitTransition: noop,
        onUpdateState: noop,
      })
    );
    expect(stripTags(act1HubHtml)).toContain('破境机缘 · 引气入体（炼气）：');
    expect(stripTags(act1HubHtml)).not.toContain('破境机缘（引气入体（炼气））');

    const singleChoiceHtml = renderToStaticMarkup(
      React.createElement(ReaderView, {
        state: stateForScene(base, 'act6', 'act6_sky_gate'),
        scene: CONTENT_REGISTRY.scenes.act6_sky_gate,
        registry: CONTENT_REGISTRY,
        tianjiInsight: false,
        instantText: true,
        drawerOpen: false,
        loadNonce: 0,
        onSelectChoice: noop,
        onCommitTransition: noop,
        onUpdateState: noop,
      })
    );
    expect(stripTags(singleChoiceHtml)).toContain('可按数字键 1 快速抉择');
    expect(stripTags(singleChoiceHtml)).not.toContain('1-1');

    // 9. MarketPanel 卷五清仓无货且奇物皆已持有时准确提示已悉数易主且零「末法」旧词
    const emptyAct5MarketState: GameState = {
      ...stateForScene(base, 'act5', 'act5_market'),
      relics: ['broken_sky_seal', 'severing_sword_embryo', 'nascent_lotus'],
      market: { ...base.market, holdings: {} },
    };
    const marketHtml = renderToStaticMarkup(
      React.createElement(MarketPanel, {
        config: CONTENT_REGISTRY.scenes.act5_market.market!,
        state: emptyAct5MarketState,
        registry: CONTENT_REGISTRY,
        onUpdateState: noop,
      })
    );
    const marketText = stripTags(marketHtml);
    expect(marketText).toContain('本坊奇物亦已悉数易主');
    expect(marketText).not.toContain('可径直选购下方稀缺奇物');
    expect(marketText).not.toContain('末法');

    // 10. CavePanel SSR 守卫：推演:开（showHints=true）vs 闭关（showHints=false）零原始门槛/增减号/百分比泄露，及凡胎/圆满/卷六边界态
    const mortalCaveText = stripTags(
      renderToStaticMarkup(
        React.createElement(CavePanel, {
          state: base,
          registry: CONTENT_REGISTRY,
          tianjiInsight: false,
          onUpdateState: noop,
        })
      )
    );
    expect(mortalCaveText).toContain('洞府未辟');
    expect(mortalCaveText).toContain('尚未引气入体');

    const qiMidCaveState: GameState = {
      ...stateForScene(base, 'act2', 'act2_hub'),
      realm: 'qi_mid',
      lifespanYears: 120,
      spiritStones: 200,
      might: 20,
      mind: 15,
      cave: { retreatCount: 0, totalRetreatMonths: 0, alchemyCount: 0, relicNurtures: {} },
    };
    const hintsCaveText = stripTags(
      renderToStaticMarkup(
        React.createElement(CavePanel, {
          state: qiMidCaveState,
          registry: CONTENT_REGISTRY,
          tianjiInsight: true,
          onUpdateState: noop,
        })
      )
    );
    expect(hintsCaveText).toContain('小阶叩关 · 炼气后期');
    expect(hintsCaveText).toContain('门槛：修为 34 · 心境 24 · 灵石 45');
    expect(hintsCaveText).toContain('预期：修为 +');
    expect(hintsCaveText).toContain('本卷余');
    expect(hintsCaveText).toContain('修为火候尚差少许（需 34，当前 20）');
    for (const banned of ['天机:', '天机：', '天机洞见', '具名奇物', '末法', '无灵者']) {
      expect(hintsCaveText).not.toContain(banned);
    }

    const blindCaveText = stripTags(
      renderToStaticMarkup(
        React.createElement(CavePanel, {
          state: qiMidCaveState,
          registry: CONTENT_REGISTRY,
          tianjiInsight: false,
          onUpdateState: noop,
        })
      )
    );
    expect(blindCaveText).toContain('待丹田灵气与心境俱臻充盈');
    expect(blindCaveText).toContain('静坐吐纳、沉淀岁华');
    expect(blindCaveText).toContain('修为火候尚差少许');
    expect(blindCaveText).not.toMatch(/\d+\s*%/);
    expect(blindCaveText).not.toMatch(/[+-]\d+/);
    expect(blindCaveText).not.toMatch(/\d+\s*\/\s*\d+/);
    expect(blindCaveText).not.toContain('门槛：');
    expect(blindCaveText).not.toContain('预期：');
    expect(blindCaveText).not.toContain('本卷余');
    expect(blindCaveText).not.toMatch(/(?:修为|心境)\s*\d+/);
    expect(blindCaveText).not.toMatch(/(?:需|当前)\s*\d+/);
    for (const banned of ['天机:', '天机：', '天机洞见', '具名奇物', '末法', '无灵者']) {
      expect(blindCaveText).not.toContain(banned);
    }

    const peakCaveText = stripTags(
      renderToStaticMarkup(
        React.createElement(CavePanel, {
          state: {
            ...stateForScene(base, 'act4', 'act4_hub'),
            realm: 'golden_core_peak',
            lifespanYears: 560,
          },
          registry: CONTENT_REGISTRY,
          tianjiInsight: false,
          onUpdateState: noop,
        })
      )
    );
    expect(peakCaveText).toContain('本境已臻圆满');
    expect(peakCaveText).toContain('可冲大关');

    const closedCaveText = stripTags(
      renderToStaticMarkup(
        React.createElement(CavePanel, {
          state: stateForScene(base, 'act6', 'act6_sky_gate'),
          registry: CONTENT_REGISTRY,
          tianjiInsight: false,
          onUpdateState: noop,
        })
      )
    );
    expect(closedCaveText).toContain('古天门洞开在即');
  });

  it('L2A-10 世界观跨卷因果守卫：归航古阵与藏息古法知识封漏、终局故人变体闭环', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

    // 1. 未获 clue_gate_weakness 时，卷五星夜长谈与卷六天门严禁提前预知「九座归航古阵 / 东侧三座 / 暗青星标 / 外围归航星标」
    const noPivotState: GameState = {
      ...stateForScene(base, 'act5', 'act5_arc_final_eve'),
      tags: ['cangming_reborn'],
      truthClues: [
        'clue_stele_gap',
        'clue_vein_drain',
        'clue_blood_pill_dust',
        'clue_mortal_blindspot',
        'clue_changming_night',
        'clue_furnace_cycle',
      ],
      companions: {
        ...base.companions,
        shen_qingshuang: { met: true, affection: 80, stance: 'bonded', stage: 4, chronicle: [] },
        xie_wujiu: { met: true, affection: 80, stance: 'bonded', stage: 4, chronicle: [] },
        cang_ming: { met: true, affection: 80, stance: 'bonded', stage: 4, chronicle: [] },
      },
    };
    const eveNoPivotText = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act5_arc_final_eve.paragraphs,
      noPivotState
    ).join('\n');
    expect(eveNoPivotText).not.toContain('九座归航古阵');
    expect(eveNoPivotText).not.toContain('东侧三座');
    expect(eveNoPivotText).not.toContain('九枢');

    const gateNoPivot: GameState = {
      ...noPivotState,
      act: 'act6',
      realm: 'deity_transform',
      lifespanYears: 2000,
      currentSceneId: 'act6_sky_gate',
    };
    const skyGateNoPivotText = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act6_sky_gate.paragraphs,
      gateNoPivot
    ).join('\n');
    expect(skyGateNoPivotText).not.toContain('九点沉眠的暗青星标');
    expect(skyGateNoPivotText).not.toContain('外围归航星标');
    expect(skyGateNoPivotText).not.toContain('九枢');

    const finalNoPivot: GameState = { ...gateNoPivot, currentSceneId: 'act6_final_choice' };
    const finalNoPivotParas = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act6_final_choice.paragraphs,
      finalNoPivot
    ).join('\n');
    expect(finalNoPivotParas).not.toContain('九道归航星标');
    expect(finalNoPivotParas).not.toContain('九州九大古脉');
    expect(finalNoPivotParas).not.toContain('九道逆枢');
    const finalNoPivotChoices = getResolvedChoices(
      finalNoPivot,
      CONTENT_REGISTRY.scenes.act6_final_choice,
      CONTENT_REGISTRY
    );
    expect(finalNoPivotChoices.some((c) => c.id === 'final_sever_sky_bonded')).toBe(false);
    expect(finalNoPivotChoices.some((c) => c.id === 'final_sever_sky_solo')).toBe(false);

    // 2. 未获青州古脉/医案线索且无【藏息古印】时，卷五化神归隐改用「枯石龟息秘术」；持有【藏息古印】则用「藏息古法」
    const noEarthTideBreakthrough: GameState = {
      ...stateForScene(base, 'act5', 'act5_deity_breakthrough'),
      mind: 320,
      relics: [],
      truthClues: [
        'clue_stele_gap',
        'clue_vein_drain',
        'clue_blood_pill_dust',
        'clue_tianji_portal',
      ],
    };
    const btParas = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act5_deity_breakthrough.paragraphs,
      noEarthTideBreakthrough
    ).join('\n');
    expect(btParas).toContain('枯石龟息秘术');
    expect(btParas).not.toContain('藏息古法');
    expect(btParas).not.toContain('无灵盲区');
    const sealChoice = getResolvedChoices(
      noEarthTideBreakthrough,
      CONTENT_REGISTRY.scenes.act5_deity_breakthrough,
      CONTENT_REGISTRY
    ).find((c) => c.id === 'deity_seal_earth_immortal');
    expect(sealChoice?.label).toContain('枯石龟息秘术');
    expect(sealChoice?.label).not.toContain('无灵盲区');

    const withSealBreakthrough: GameState = {
      ...noEarthTideBreakthrough,
      relics: ['mortal_hearth_talisman'],
    };
    const btSealParas = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act5_deity_breakthrough.paragraphs,
      withSealBreakthrough
    ).join('\n');
    expect(btSealParas).toContain('藏息古法');
    expect(btSealParas).not.toContain('枯石龟息秘术');

    // 3. v2.0 明亮终局故人变体：复生苍溟在【红尘逍遥仙】蹭茶酿；断玉苍溟在【双星通长明】分有/无实体同伴双分支
    const hiddenRebornCm: GameState = {
      ...stateForScene(base, 'act6', 'act6_final_choice'),
      tags: ['cangming_reborn'],
      companions: {
        ...base.companions,
        cang_ming: { met: true, affection: 80, stance: 'bonded', stage: 4, chronicle: [] },
      },
    };
    const hiddenEp = CONTENT_REGISTRY.endings.ending_earth_immortal
      .epilogue(hiddenRebornCm)
      .join('\n');
    expect(hiddenEp).toContain('重塑真身的苍溟');
    expect(hiddenEp).toContain('南岭茶摊蹭你的陈酿');
    expect(hiddenEp).not.toContain('替年轻剑修指点剑道');

    const jadePartnerWithShen: GameState = {
      ...stateForScene(base, 'act6', 'act6_final_choice'),
      daoPartnerId: 'cang_ming',
      companions: {
        ...base.companions,
        shen_qingshuang: { met: true, affection: 85, stance: 'bonded', stage: 4, chronicle: [] },
        cang_ming: {
          met: true,
          affection: 95,
          stance: 'bonded',
          bondType: 'dao_partner',
          stage: 4,
          chronicle: [],
        },
      },
    };
    const bondedWithShenEp = CONTENT_REGISTRY.endings.ending_sever_sky_bonded
      .epilogue(jadePartnerWithShen)
      .join('\n');
    expect(bondedWithShenEp).toContain('与沈清霜并肩立于星桥入口');
    expect(bondedWithShenEp).toContain('焦黑断玉里三千年前的老友回音终至');

    const jadeOnlyCangMing: GameState = {
      ...stateForScene(base, 'act6', 'act6_final_choice'),
      daoPartnerId: 'cang_ming',
      companions: {
        ...base.companions,
        cang_ming: {
          met: true,
          affection: 95,
          stance: 'bonded',
          bondType: 'dao_partner',
          stage: 4,
          chronicle: [],
        },
      },
    };
    const jadeOnlyEp = CONTENT_REGISTRY.endings.ending_sever_sky_bonded
      .epilogue(jadeOnlyCangMing)
      .join('\n');
    expect(jadeOnlyEp).toContain('焦黑断玉化作一缕清越青虹');
    expect(jadeOnlyEp).toContain('揣着这枚温热的断玉走下天柱峰');
    // 只是至交时，仍是你独自下山
    const jadeFriendEp = CONTENT_REGISTRY.endings.ending_sever_sky_bonded
      .epilogue({
        ...jadeOnlyCangMing,
        daoPartnerId: undefined,
        companions: {
          ...jadeOnlyCangMing.companions,
          cang_ming: { ...jadeOnlyCangMing.companions.cang_ming, bondType: 'sworn' },
        },
      })
      .join('\n');
    expect(jadeFriendEp).toContain('独步走下天柱峰');
  });

  it('L2A-11 苏知微隐藏【青囊证道】全链路守卫：洞府炼丹、卷三至卷六跨百年同行与全终局零禁词穿帮', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const issues: string[] = [];
    const forbiddenChecks = [
      '无灵者',
      '无灵医典',
      '无灵医案',
      '无灵归尘印',
      '无灵古碑',
      '无灵新世',
      '上古无灵纪',
      '末法',
      '仙炉',
      '牧灵',
      '收割',
      '伪天门',
      '假天门',
      '血丹',
    ];
    const checkCleanProse = (label: string, text: string) => {
      issues.push(...collectRuntimeTextIssues(label, text));
      for (const term of forbiddenChecks) {
        if (text.includes(term)) {
          issues.push(`${label}: 命中禁词「${term}」`);
        }
      }
    };

    // 1. 洞府炼制【星海青囊丹】
    const preAlchemyState: GameState = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      spiritStones: 300,
      relics: ['longevity_dew'],
      market: {
        ...base.market,
        holdings: {
          spirit_marrow_oil: { qty: 1, avgCost: 120 },
          qingxin_herb: { qty: 2, avgCost: 40 },
        },
      },
      companions: {
        ...base.companions,
        su_zhiwei: {
          met: true,
          affection: 82,
          stance: 'bonded',
          milestoneStage: 1,
          stage: 3,
          chronicle: [],
          letters: [],
        },
      },
    };
    const qingnangStatus = getCaveAlchemyStatuses(preAlchemyState, CONTENT_REGISTRY).find(
      (item) => item.recipe.id === 'elixir_qingnang_star'
    );
    expect(qingnangStatus?.visible).toBe(true);
    expect(qingnangStatus?.canCraft).toBe(true);

    const brewRes = performCaveAlchemy(preAlchemyState, 'elixir_qingnang_star', CONTENT_REGISTRY);
    expect(brewRes.ok).toBe(true);
    expect(brewRes.state.relics).toContain('star_qingnang_pill');
    expect(brewRes.state.flags.brewed_star_qingnang_pill).toBe(true);
    expect(brewRes.state.cave.alchemyCount).toBe(1);
    const brewText = `${brewRes.title}\n${brewRes.paragraphs.join('\n')}\n${brewRes.notice}`;
    expect(brewText).toContain('星海青囊丹');
    expect(brewText).toContain('草木生息');
    checkCleanProse('cave:elixir_qingnang_star', brewText);

    // 2. 卷三杏林：未服九转延寿露时锁定，服露后可启【青囊证道】并先写草木养息实象再落雅称
    const lockedHearth2: GameState = {
      ...brewRes.state,
      currentSceneId: 'act3_arc_hearth_2',
      flags: { ...brewRes.state.flags, su_zhiwei_saved_longlife: false },
    };
    const lockedChoice = getResolvedChoices(
      lockedHearth2,
      CONTENT_REGISTRY.scenes.act3_arc_hearth_2,
      CONTENT_REGISTRY
    ).find((c) => c.id === 'hearth2_qingnang_immortal_dao');
    expect(lockedChoice?.locked).toBe(true);
    expect(lockedChoice?.lockReason).toContain('九转延寿露');

    const readyHearth2: GameState = {
      ...lockedHearth2,
      flags: { ...lockedHearth2.flags, su_zhiwei_saved_longlife: true },
    };
    const readyChoice = getResolvedChoices(
      readyHearth2,
      CONTENT_REGISTRY.scenes.act3_arc_hearth_2,
      CONTENT_REGISTRY
    ).find((c) => c.id === 'hearth2_qingnang_immortal_dao');
    expect(readyChoice?.locked).toBe(false);

    const daoStep = advanceChoice(
      readyHearth2,
      'hearth2_qingnang_immortal_dao',
      CONTENT_REGISTRY
    ).state;
    expect(daoStep.flags.su_zhiwei_immortal_dao).toBe(true);
    expect(daoStep.tags).toContain('su_medical_dao');
    expect(daoStep.relics).toContain('mortal_hearth_talisman');
    expect(daoStep.relics).not.toContain('star_qingnang_pill');
    const daoOutcome = daoStep.pendingTransition?.paragraphs.join('\n') ?? '';
    expect(daoOutcome).toContain('没有灵根');
    expect(daoOutcome).toContain('草木百药');
    expect(daoOutcome).toContain('青囊生息');
    expect(daoOutcome).toContain('数百载');
    expect(daoStep.lastBridgeNote ?? '').toContain('青囊证道');
    checkCleanProse('act3:hearth2_qingnang_immortal_dao', `${daoOutcome}\n${daoStep.lastBridgeNote ?? ''}`);

    // 3. 卷四至卷六（130 / 260 / 390 岁）打破凡人寿限、面对面雅阁与剧情全程纯净无穿帮
    const immortalPartnerBase: GameState = {
      ...commitTransition(daoStep, CONTENT_REGISTRY).state,
      daoPartnerId: 'su_zhiwei',
      truthClues: [
        'clue_stele_gap',
        'clue_vein_drain',
        'clue_blood_pill_dust',
        'clue_mortal_blindspot',
        'clue_mortal_bloodline',
        'clue_furnace_cycle',
        'clue_gate_weakness',
      ],
      companions: {
        ...daoStep.companions,
        su_zhiwei: {
          ...daoStep.companions.su_zhiwei,
          met: true,
          affection: 95,
          stance: 'bonded',
          bondType: 'dao_partner',
          milestoneStage: 2,
          stage: 4,
        },
      },
    };

    const act4Immortal = stateForScene(immortalPartnerBase, 'act4', 'act4_arc_mortal_truth');
    expect(isCompanionDeceased(act4Immortal, 'su_zhiwei')).toBe(false);
    expect(isSuAct4FarewellStage(act4Immortal, 'su_zhiwei')).toBe(false);
    expect(isSuAct5SeniorStage(act4Immortal, 'su_zhiwei')).toBe(false);

    const act4SanctActs = getSanctuaryActivities(act4Immortal, 'su_zhiwei');
    expect(act4SanctActs.find((a) => a.id === 'su_brew_tea')?.label).toBe(
      '药庐灯下共校《青囊医典》'
    );
    const act4TeaRes = performSanctuaryActivity(act4Immortal, 'su_zhiwei', 'su_brew_tea');
    expect(act4TeaRes.ok).toBe(true);
    expect(act4TeaRes.paragraphs.join('\n')).toContain('医道长生');
    checkCleanProse('sanctuary:act4:su_immortal', act4TeaRes.paragraphs.join('\n'));

    const visitSuAct4 = { ...act4Immortal, currentSceneId: 'visit_su_zhiwei' };
    const visitSuText = resolveParagraphs(
      CONTENT_REGISTRY.scenes.visit_su_zhiwei.paragraphs,
      visitSuAct4
    ).join('\n');
    expect(visitSuText).toContain('星海青囊丹');
    expect(visitSuText).toContain('草木生息之道');
    checkCleanProse('visit_su_zhiwei:act4:immortal', visitSuText);

    const act4MortalText = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act4_arc_mortal_truth.paragraphs,
      act4Immortal
    ).join('\n');
    expect(act4MortalText).toContain('青囊证道的苏知微');
    expect(act4MortalText).not.toContain('衣冠冢');
    const act4MortalChoices = getResolvedChoices(
      act4Immortal,
      CONTENT_REGISTRY.scenes.act4_arc_mortal_truth,
      CONTENT_REGISTRY
    );
    expect(act4MortalChoices.some((c) => c.id === 'mortal_su_farewell_vow')).toBe(false);
    checkCleanProse('act4_arc_mortal_truth:immortal', act4MortalText);

    const act5ImmortalOpen = stateForScene(immortalPartnerBase, 'act5', 'act5_opening');
    expect(isCompanionDeceased(act5ImmortalOpen, 'su_zhiwei')).toBe(false);
    const act5OpenText = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act5_opening.paragraphs,
      act5ImmortalOpen
    ).join('\n');
    expect(act5OpenText).toContain('青囊证道的她');
    expect(act5OpenText).not.toContain('安然辞世');
    checkCleanProse('act5_opening:immortal', act5OpenText);

    const act5ImmortalEve = stateForScene(immortalPartnerBase, 'act5', 'act5_arc_final_eve');
    const act5EveText = resolveParagraphs(
      CONTENT_REGISTRY.scenes.act5_arc_final_eve.paragraphs,
      act5ImmortalEve
    ).join('\n');
    expect(act5EveText).toContain('青囊证道的苏知微');
    expect(act5EveText).not.toContain('先师临终');
    checkCleanProse('act5_arc_final_eve:immortal', act5EveText);

    const act6ImmortalChoice = stateForScene(immortalPartnerBase, 'act6', 'act6_final_choice');
    expect(isCompanionDeceased(act6ImmortalChoice, 'su_zhiwei')).toBe(false);
    const act6FinalChoices = getResolvedChoices(
      act6ImmortalChoice,
      CONTENT_REGISTRY.scenes.act6_final_choice,
      CONTENT_REGISTRY
    );
    const bondedStarChoice = act6FinalChoices.find((c) => c.id === 'final_sever_sky_bonded');
    expect(bondedStarChoice).toBeDefined();
    expect(bondedStarChoice?.label).toContain('道侣苏知微');

    const suCompDef = CONTENT_REGISTRY.companions.su_zhiwei;
    const suBioText = `${
      typeof suCompDef.title === 'function' ? suCompDef.title(act5ImmortalOpen) : suCompDef.title
    }\n${
      typeof suCompDef.bio === 'function' ? suCompDef.bio(act5ImmortalOpen) : suCompDef.bio
    }`;
    expect(suBioText).toContain('青囊证道');
    expect(suBioText).toContain('医道长生');
    checkCleanProse('companion:su_zhiwei:immortal', suBioText);

    const mortalFaction = getFactionStandings(act5ImmortalOpen).find(
      (f) => f.id === 'mortal_realm'
    );
    expect(mortalFaction?.standingLabel).toBe('青囊同道');
    expect(mortalFaction?.summary).toContain('医道长生');
    checkCleanProse(
      'worldview:mortal_realm:immortal',
      `${mortalFaction?.powerStatus ?? ''}\n${mortalFaction?.summary ?? ''}`
    );

    // 4. 七大终局均纯净且保留 G5 定稿名句
    for (const endingId of [
      'ending_sever_sky_bonded',
      'ending_sever_sky_solo',
      'ending_mortal_new_era',
      'ending_gilded_realm',
      'ending_demonic_devour',
      'ending_earth_immortal',
      'ending_false_ascension',
    ]) {
      const ep = CONTENT_REGISTRY.endings[endingId].epilogue(act6ImmortalChoice).join('\n');
      checkCleanProse(`ending:${endingId}:su_immortal`, ep);
      if (endingId === 'ending_mortal_new_era') {
        expect(ep).toContain('你可算能陪我一起慢慢老了');
        expect(ep).toContain('青囊证道');
        expect(ep).not.toContain('故去道侣碑前');
      }
      if (endingId === 'ending_sever_sky_bonded') {
        expect(ep).toContain('道侣苏知微');
        expect(ep).toContain('凭医道长生陪你走过数百载春秋的苏知微');
      }
    }

    expect(issues).toEqual([]);
  });

  it('L2A-12 闭关模式选项说明零属性数值：全场景逐项扫描，且定性提示与真实成败判定一致', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
    const attr = '(?:修为底蕴|修为|心境定力|心境|好感|情谊|正气|声望|越阶战力)';
    const leakPatterns = [
      /当前\s*\d/,
      /当前(?:修为|心境)/,
      new RegExp(`${attr}[^，。；、（）【】\\d]{0,6}\\d`),
      new RegExp(`${attr}[^，。；、（）【】]{0,6}[一二两三四五六七八九十百]+点`),
      /[≥≤]\s*-?\d/,
      /\d\s*\/\s*\d/,
      /%/,
    ];
    const issues = new Set<string>();
    const profiles = [
      { might: 8, mind: 8, affection: 10 },
      { might: 60, mind: 60, affection: 40 },
      { might: 400, mind: 400, affection: 95 },
    ];
    for (const scene of Object.values(CONTENT_REGISTRY.scenes)) {
      for (const p of profiles) {
        const s = stateForScene(base, scene.act, scene.id);
        s.might = p.might;
        s.mind = p.mind;
        for (const id of Object.keys(s.companions) as CompanionId[]) {
          s.companions[id] = { ...s.companions[id], met: true, affection: p.affection };
        }
        for (const choice of scene.choices) {
          const hint =
            resolveTextValue(choice.blindSubtext ?? choice.subtext, s) ?? '';
          const { lockReason } = evaluateChoiceRequirement(s, choice, CONTENT_REGISTRY);
          const lock = lockReason ? formatLockReasonForMode(lockReason, false) : '';
          for (const [kind, text] of [['说明', hint], ['锁定原因', lock]]) {
            if (leakPatterns.some((re) => re.test(text))) {
              issues.add(`${scene.id}/${choice.id} 闭关${kind}泄露数值：${text}`);
            }
          }
        }
      }
    }
    expect([...issues]).toEqual([]);

    // 推演开启仍给精确数值，阅读界面须真正按模式切换说明
    const gate = CONTENT_REGISTRY.scenes.act3_golden_core_gate;
    const gateState = { ...stateForScene(base, 'act3', gate.id), might: 200, mind: 187 };
    const renderGate = (tianjiInsight: boolean) =>
      renderToStaticMarkup(
        React.createElement(ReaderView, {
          state: gateState,
          scene: gate,
          registry: CONTENT_REGISTRY,
          tianjiInsight,
          instantText: true,
          drawerOpen: false,
          loadNonce: 0,
          onSelectChoice: () => {},
          onCommitTransition: () => {},
          onUpdateState: () => {},
        })
      );
    expect(renderGate(true)).toContain('当前 387');
    expect(renderGate(false)).not.toContain('387');
    expect(renderGate(false)).toContain('起手不致受伤');

    // 定性提示须与 effect 的真实成败一致，不得误导盲玩者送命
    const riskChoices: Array<[string, string, (s: GameState) => boolean]> = [
      ['act2_foundation_gate', 'found_blood_pill', (s) => Boolean(s.flags.found_blood_failed)],
      ['act2_foundation_gate', 'found_bare_force', (s) => Boolean(s.flags.found_bare_failed)],
      ['act3_golden_core_gate', 'core_blood_demon_shortcut', (s) => Boolean(s.flags.core_blood_failed)],
      ['act3_golden_core_gate', 'core_bare_force', (s) => Boolean(s.flags.core_bare_failed)],
      ['act4_nascent_gate', 'nascent_blood_demon', (s) => s.flags.nascent_method === 'blood_demon_fail'],
      ['act4_nascent_gate', 'nascent_bare_force', (s) => s.flags.nascent_method === 'bare_force_fail'],
      ['act5_deity_breakthrough', 'deity_pure_will', (s) => Boolean(s.flags.deity_pure_failed)],
    ];
    const mismatches: string[] = [];
    for (const [sceneId, choiceId, failed] of riskChoices) {
      const scene = CONTENT_REGISTRY.scenes[sceneId];
      const choice = scene.choices.find((c) => c.id === choiceId)!;
      const verdicts = new Set<boolean>();
      for (let mind = 0; mind <= 320; mind += 1) {
        const s = { ...stateForScene(base, scene.act, sceneId), might: mind, mind };
        const effect =
          typeof choice.effect === 'function' ? choice.effect(s) : choice.effect;
        const dies = failed({ ...s, flags: { ...s.flags, ...effect?.setFlags } } as GameState);
        const warns = /必致|必遭/.test(resolveTextValue(choice.blindSubtext, s) ?? '');
        verdicts.add(dies);
        if (dies !== warns) mismatches.push(`${choiceId} 修为=心境=${mind}: 实际败亡=${dies} 提示败亡=${warns}`);
      }
      expect(verdicts.size, `${choiceId} 应同时覆盖成与败`).toBe(2);
    }
    expect(mismatches).toEqual([]);
  });

  it('L2A-13 跨幕因果守卫：结局公契、终局编年、久别寒暄、玄霄旧事与星夜之约', () => {
    const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

    // 1. 未在卷四与谢无咎共立公契，结局不得凭空立碑
    const final = stateForScene(base, 'act6', 'act6_final_choice');
    final.companions.xie_wujiu = {
      ...final.companions.xie_wujiu,
      met: true,
      stance: 'confidant',
      affection: 60,
    };
    const bridge = CONTENT_REGISTRY.endings.ending_sever_sky_bonded;
    expect(bridge.epilogue(final).join('\n')).not.toContain('与你共立的仁商公契');
    expect(bridge.epilogue(final).join('\n')).toContain('谢无咎重整九州商路');
    expect(
      bridge
        .epilogue({ ...final, flags: { ...final.flags, act4_chamber_collapsed: true } })
        .join('\n')
    ).toContain('与你共立的仁商公契');

    // 2. 编年轴：故人离世、历次大境界与后期大局不得被早年琐事挤掉
    const sceneTitles = new Set(
      Object.values(CONTENT_REGISTRY.scenes).map((sc) => sc.title)
    );
    for (const title of CHRONICLE_MAJOR_ARC_TITLES) {
      expect(sceneTitles.has(title), `编年轴大局场景名失效：${title}`).toBe(true);
    }
    const log: Array<[number, string, string]> = [
      [3012, '初临尘世', '以【寒门采药人】出身踏入青岚界域，心怀「护一人周全」。'],
      [3012, '杏林春雨', '于青州杏林重逢苏知微，获赠杏林银针匣，得知青州城北异症端倪。'],
      [3014, '闭关引气', '借残缺聚灵阵盘之力仅耗一载便引气入体，一举稳固炼气中期。'],
      [3015, '问途三岔口', '炼气成道后拜入青云剑宗外门，卷入试剑失踪案与残烬丹暗流。'],
      [3018, '飞升碑背', '于飞升崖暗拓反文并冷静脱身，与沈清霜结成隐秘同盟。'],
      [3021, '坊市翻盘夜', '凭死手暗桩反挟天机分号筑基管事，逼出二百四十灵石与【上品筑基丹】。'],
      [3023, '筑基天堑', '静室吞服【上品筑基丹】闭关一载余，铸就无瑕道基雏形，直面筑基问心劫。'],
      [3028, '问心幻境', '于筑基问心劫稳守道基，踏入【筑基初期】！'],
      [3029, '筑基入九州', '筑基五载稳固道基，御剑南下青州府，正式踏入九州大势棋局。'],
      [3050, '二十载重归', '多年重归青州杏林，卸剑陪伴苏知微小住一载，助其誊清《青囊医典》。'],
      [3050, '青囊传灯', '伴苏知微走完最后一程，葬之于青州杏树下，携【藏息古印】独行长生。'],
      [3063, '秘阁破枷', '夜闯云岭仙盟秘阁夺得【长明古剑胚】与【仙盟封脉旧议】。'],
      [3068, '叩关 · 筑基中期', '于洞府苦修4载，顺遂踏入【筑基中期】，寿元上限达255载。'],
      [3075, '筑基凝液', '于青州静室水磨潜修六载，灵液沉凝踏入【筑基后期】。'],
      [3076, '结丹大关', '无丹无阵硬磨灵液聚成无垢丹胚，步入丹火炼劫。'],
      [3089, '问心定品', '以九州秘闻照彻丹心，三劫皆稳，凝成上品无瑕金丹踏入【金丹初期】！'],
      [3094, '金丹问九州', '金丹初成出关，潜修五载稳固丹元，正式踏入九州风云棋局。'],
      [3106, '青州古碑', '于槐阴古村揭开【太古灵潮盛衰碑】生息之理，布阵护村承接守灯遗志。'],
      [3131, '第五代之约', '于断魂绝渊重建第五代问星同盟，承接古阵遗宝与四代观星暗驿。'],
      [3140, '雅阁立誓', '与【沈清霜】定下此生唯一道侣之契。'],
      [3141, '古潭塑骨', '于寒渊古潭以【千年养魂木】助苍溟重塑真身，古剑尊再临九州。'],
      [3190, '碎丹成婴', '得至交故人结阵护法碎丹引雷，安稳迎向元婴第二劫。'],
      [3214, '神魂凝婴', '观想九州星图定婴成功，上品无瑕证就【元婴初期】老祖之尊！'],
      [3219, '星潮将起', '元婴出关目睹九霄星潮，启程谋划归航大局。'],
      [3249, '九州群雄会', '于天柱残峰群雄会廓清三千年飞升迷雾，合全天门星枢残印。'],
      [3264, '风雪长谈', '星夜前夕与生死挚友围炉长谈，立下共启两界星路、并肩同行之约。'],
      [3330, '化神问道', '得道侣挚交护法于问道绝巅引动星潮，迎向九霄罡雷之劫。'],
      [3360, '问道长明', '以三千年秘闻印证大道，上品无瑕渡过化神大劫踏入【化神问道】！'],
      [3360, '叩问天门', '携道侣挚交齐燃九州九座归航古阵，重通两界星路。'],
    ];
    const ended: GameState = {
      ...final,
      year: 3360,
      endingId: 'ending_sever_sky_bonded',
      historyLog: log.map(([year, title, summary]) => ({
        year,
        season: '冬',
        ageYears: year - 2996,
        title,
        summary,
      })),
    };
    const timeline = buildChronicleTimeline(ended, CONTENT_REGISTRY);
    const titles = timeline.map((it) => it.title);
    for (const must of [
      '初临尘世',
      '问心幻境',
      '青囊传灯',
      '问心定品',
      '雅阁立誓',
      '神魂凝婴',
      '问道长明',
      '叩问天门',
      ...log.map(([, title]) => title).filter((title) => CHRONICLE_MAJOR_ARC_TITLES.includes(title)),
    ]) {
      expect(titles, `编年轴缺少「${must}」`).toContain(must);
    }
    expect(titles).not.toContain('筑基凝液');
    expect(timeline.find((it) => it.title === '青囊传灯')?.tag).toBe('故人');
    // 大事不多时，寻常行迹仍补足编年轴
    const shortLife = buildChronicleTimeline(
      { ...ended, historyLog: ended.historyLog.slice(0, 9) },
      CONTENT_REGISTRY
    );
    expect(shortLife.map((it) => it.title)).toContain('杏林春雨');
    const years = timeline.map((it) => it.year);
    expect(years).toEqual([...years].sort((a, b) => a - b));

    // 3. 同卷再访：隔年不得再说「才隔几月」；瘟疫无人插手时苏知微须是病容
    const visitText = (sceneId: string, s: GameState) =>
      resolveParagraphs(CONTENT_REGISTRY.scenes[sceneId].paragraphs, s).join('\n');
    const revisit = (
      act: ActId,
      sceneId: string,
      companion: 'su_zhiwei' | 'xie_wujiu',
      actionKey: string,
      monthsAgo: number
    ): GameState => {
      const s = stateForScene(base, act, sceneId);
      s.actionUses = { ...s.actionUses, [`${act}:${actionKey}`]: 1 };
      s.companions[companion] = {
        ...s.companions[companion],
        met: true,
        stance: 'confidant',
        affection: 40,
        lastSeenAgeMonths: s.ageMonths - monthsAgo,
      };
      return s;
    };
    const suSoon = visitText('visit_su_zhiwei', revisit('act2', 'visit_su_zhiwei', 'su_zhiwei', 'visit_su', 3));
    const suLater = visitText('visit_su_zhiwei', revisit('act2', 'visit_su_zhiwei', 'su_zhiwei', 'visit_su', 21));
    expect(suSoon).toContain('才隔几月');
    expect(suLater).not.toContain('才隔几月');
    expect(suLater).toContain('又过了一年');
    const suIll = revisit('act2', 'visit_su_zhiwei', 'su_zhiwei', 'visit_su', 21);
    suIll.flags = { ...suIll.flags, missed_thread_qingzhou_plague: true };
    expect(visitText('visit_su_zhiwei', suIll)).toContain('身子尚虚');
    for (const [act, soon] of [
      ['act2', '才几天工夫'],
      ['act4', '才隔一阵'],
    ] as Array<[ActId, string]>) {
      expect(
        visitText('visit_xie_wujiu', revisit(act, 'visit_xie_wujiu', 'xie_wujiu', 'visit_xie', 3))
      ).toContain(soon);
      const later = visitText(
        'visit_xie_wujiu',
        revisit(act, 'visit_xie_wujiu', 'xie_wujiu', 'visit_xie', 40)
      );
      expect(later).not.toContain(soon);
      expect(later).toContain('一别三载');
    }

    // 4. 玄霄送别的始终是同一位师兄；5. 约期不得写死，其后光阴由玩家支配
    const act56 = ts.sys.readFile(`${SRC_ROOT}/content/act5_6.ts`) ?? '';
    expect(act56).toContain('亲送师兄登门');
    expect(act56).not.toContain('亲送恩师登门');
    const eveStart = act56.indexOf("id: 'act5_arc_final_eve'");
    const eveEnd = act56.indexOf('\n  act5_action_cultivate: {');
    expect(eveStart).toBeGreaterThan(0);
    expect(eveEnd).toBeGreaterThan(eveStart);
    const eve = act56.slice(eveStart, eveEnd);
    expect(eve).toContain('来日');
    expect(eve).not.toMatch(/明日|明朝|明天|最后一夜/);
    const act2 = ts.sys.readFile(`${SRC_ROOT}/content/act2.ts`) ?? '';
    expect(act2).not.toContain('下一个月晦之夜');
  });
});

describe('《长生烬》三层防线 · Layer 2B 固定种子多路径六幕蒙特卡洛通关跑图', () => {
  it('L2B-1 40 条确定性随机游玩轨迹：历法恒等式、数值合法、零异常渲染且可达多元结局', () => {
    const origins = CONTENT_REGISTRY.origins.map((o) => o.id);
    const daoHearts = CONTENT_REGISTRY.daoHearts.map((d) => d.id);
    const genders: Gender[] = ['male', 'female', 'other'];
    const openEvents = CONTENT_REGISTRY.openingEvents.map((e) => e.id);

    const issues: string[] = [];
    const reachedActs = new Set<ActId>();
    const reachedEndings = new Set<string>();
    let totalStepsExecuted = 0;

    for (let runIdx = 0; runIdx < 40; runIdx++) {
      const rng = mulberry32(20261126 + runIdx * 997);
      const originId = origins[runIdx % origins.length];
      const daoHeartId = daoHearts[Math.floor(runIdx / origins.length) % daoHearts.length];
      const gender = genders[runIdx % genders.length];
      const ev1 = openEvents[runIdx % openEvents.length];
      const ev2 = openEvents[(runIdx * 3 + 1) % openEvents.length];
      const openingEventIds = ev1 === ev2 ? [ev1] : [ev1, ev2];

      let state = createInitialState(
        makeProfile({ originId, daoHeartId, gender, openingEventIds }),
        CONTENT_REGISTRY
      );

      for (let step = 0; step < 180; step++) {
        reachedActs.add(state.act);

        const ageYears = Math.floor(state.ageMonths / 12);
        if (state.year - ageYears !== 2996) {
          issues.push(
            `run#${runIdx}@step${step}: 历法漂移 year=${state.year}, ageYears=${ageYears}`
          );
          break;
        }
        if (
          Number.isNaN(state.might) ||
          Number.isNaN(state.mind) ||
          Number.isNaN(state.renown) ||
          Number.isNaN(state.spiritStones) ||
          state.spiritStones < 0
        ) {
          issues.push(`run#${runIdx}@step${step}: 数值异常 stones=${state.spiritStones}`);
          break;
        }
        if (isCompanionSealed(state, 'cang_ming') && state.daoPartnerId === 'cang_ming') {
          issues.push(`run#${runIdx}@step${step}: 苍溟永封后仍保留 daoPartnerId`);
          break;
        }

        if (state.endingId) {
          reachedEndings.add(state.endingId);
          const ending = CONTENT_REGISTRY.endings[state.endingId];
          if (!ending) {
            issues.push(`run#${runIdx}: 未知结局 ID ${state.endingId}`);
          } else {
            const ep = ending.epilogue(state).join('\n');
            if (!ep.trim()) issues.push(`run#${runIdx}: 结局 ${state.endingId} 正文为空`);
            issues.push(...collectRuntimeTextIssues(`run#${runIdx}:ending:${state.endingId}`, ep));
          }
          break;
        }

        const scene = CONTENT_REGISTRY.scenes[state.currentSceneId];
        if (!scene) {
          issues.push(`run#${runIdx}@step${step}: 悬空场景 ${state.currentSceneId}`);
          break;
        }

        const paras = resolveParagraphs(scene.paragraphs, state);
        if (paras.length === 0) {
          issues.push(`run#${runIdx}@step${step}(${scene.id}): 正文为空`);
        }
        issues.push(...collectRuntimeTextIssues(`run#${runIdx}@${scene.id}`, paras.join('\n')));
        const pulse = recalculateMarketPulse(state);
        issues.push(...collectRuntimeTextIssues(`run#${runIdx}@rumor`, pulse.rumorText));

        const resolved = getResolvedChoices(state, scene, CONTENT_REGISTRY);
        const unlocked = resolved.filter((c) => !c.locked);
        if (unlocked.length === 0) {
          issues.push(`run#${runIdx}@step${step}(${scene.id}): 所有选项均被锁定，发生死锁`);
          break;
        }

        const weightedPool: string[] = [];
        for (const ch of unlocked) {
          const w =
            ch.category === 'breakthrough'
              ? 6
              : ch.category === 'story'
              ? 4
              : ch.category === 'market'
              ? 1
              : 2;
          for (let k = 0; k < w; k++) weightedPool.push(ch.id);
        }
        const pickedId = weightedPool[Math.floor(rng() * weightedPool.length)];
        const suWasDead = isCompanionDeceased(state, 'su_zhiwei');

        const stepRes = advanceChoice(state, pickedId, CONTENT_REGISTRY);
        totalStepsExecuted += 1;

        if (stepRes.state.pendingTransition) {
          const outText = stepRes.state.pendingTransition.paragraphs.join('\n');
          issues.push(
            ...collectRuntimeTextIssues(`run#${runIdx}@${scene.id}/${pickedId}:out`, outText)
          );
        }

        const allNotices = [
          ...stepRes.state.recentNotices,
          ...(stepRes.state.pendingTransition?.notices ?? []),
        ].join('\n');
        if (suWasDead && /苏知微[^\n]*(?:心生亲近|默契渐深)/.test(allNotices)) {
          issues.push(`run#${runIdx}@${scene.id}/${pickedId}: 已故苏知微弹出亲近通知`);
        }
        issues.push(
          ...collectRuntimeTextIssues(`run#${runIdx}@${scene.id}/${pickedId}:notice`, allNotices)
        );

        state = stepRes.state.pendingTransition
          ? commitTransition(stepRes.state, CONTENT_REGISTRY).state
          : stepRes.state;
      }
    }

    expect(issues).toEqual([]);
    expect(totalStepsExecuted).toBeGreaterThan(500);
    expect(reachedActs.size).toBeGreaterThanOrEqual(4);
    expect(reachedEndings.size).toBeGreaterThanOrEqual(2);
  });
});

describe('《长生烬》再访文本 · 枢纽只显示变化、再访开场变短', () => {
  const HUB_IDS = [
    'act1_qinglan_arrival',
    'act2_hub',
    'act3_hub',
    'act4_hub',
    'act5_hub',
  ];
  const scenes = CONTENT_REGISTRY.scenes;
  const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
  const step = (s: GameState, choiceId: string): GameState => {
    const next = advanceChoice(s, choiceId, CONTENT_REGISTRY).state;
    return next.pendingTransition ? commitTransition(next, CONTENT_REGISTRY).state : next;
  };
  /** 走真实流程：从卷一枢纽逛一趟南市再回来 */
  const backFromMarket = (): GameState =>
    step(
      step({ ...base, currentSceneId: 'act1_qinglan_arrival' }, 'go_first_market'),
      'leave_first_market'
    );
  const renderReader = (state: GameState): string =>
    renderToStaticMarkup(
      React.createElement(ReaderView, {
        state,
        scene: scenes[state.currentSceneId],
        registry: CONTENT_REGISTRY,
        tianjiInsight: false,
        instantText: true,
        drawerOpen: false,
        loadNonce: 0,
        onSelectChoice: () => {},
        onCommitTransition: () => {},
        onUpdateState: () => {},
      })
    );

  it('首次进枢纽给全文；再访只留年岁与新的承接余韵，未变段落收起且可重看', () => {
    const first = { ...base, currentSceneId: 'act1_qinglan_arrival' };
    const firstProse = resolveSceneProse(scenes.act1_qinglan_arrival, first);
    expect(firstProse.folded).toBe(false);
    expect(firstProse.shown).toEqual(firstProse.full);
    expect(firstProse.shown.join('')).toContain('青岚城青石长街两侧');
    expect(renderReader(first)).not.toContain('其余局势如旧');

    const back = backFromMarket();
    expect(back.currentSceneId).toBe('act1_qinglan_arrival');
    const prose = resolveSceneProse(scenes.act1_qinglan_arrival, back);
    expect(prose.folded).toBe(true);
    expect(prose.shown[0]).toBe('你收起坊市账目走出南市，青岚城各处仍在运转。');
    expect(prose.shown[1]).toMatch(/^[^，]+，你年方[^，。]+岁。$/);
    expect(prose.shown).toHaveLength(2);
    expect(prose.full.join('')).toContain('青岚城青石长街两侧');
    expect(prose.full.join('')).toContain('你尚未引气入体');

    const html = renderReader(back);
    expect(html).toContain('其余局势如旧');
    expect(html).toContain('重看全文');
    expect(html).not.toContain('你尚未引气入体');
  });

  it('五大枢纽：变了的段落照常展示，没变的才收起', () => {
    const acts: ActId[] = ['act1', 'act2', 'act3', 'act4', 'act5'];
    HUB_IDS.forEach((hubId, i) => {
      const s = { ...stateForScene(base, acts[i], hubId), lastBridgeNote: undefined };
      const full = resolveSceneProse(scenes[hubId], s).full;
      const again: GameState = { ...s, hubSeen: { sceneId: hubId, lines: full } };

      const same = resolveSceneProse(scenes[hubId], again);
      expect(same.shown, hubId).toHaveLength(1);
      expect(same.shown[0], hubId).toMatch(/岁。$/);
      expect(same.folded, hubId).toBe(true);

      const moved = resolveSceneProse(scenes[hubId], {
        ...again,
        market: { ...again.market, rumorText: '南来的商队今晨才到。' },
      });
      expect(moved.shown, hubId).toHaveLength(2);
      expect(moved.shown[1], hubId).toMatch(/^【[^】]+】南来的商队今晨才到。$/);
    });
  });

  it('原地往返只剩年岁一行；换了枢纽则重新给全文', () => {
    const twice = step(step(backFromMarket(), 'go_first_market'), 'leave_first_market');
    const same = resolveSceneProse(scenes.act1_qinglan_arrival, twice);
    expect(same.shown).toHaveLength(1);
    expect(same.shown[0]).toMatch(/^[^，]+，你年方[^，。]+岁。$/);
    expect(same.folded).toBe(true);

    const nextAct = { ...stateForScene(base, 'act2', 'act2_hub'), hubSeen: twice.hubSeen };
    const prose = resolveSceneProse(scenes.act2_hub, nextAct);
    expect(prose.folded).toBe(false);
    expect(prose.shown).toEqual(prose.full);
  });

  it('选定行动后，上方留下的原文与刚才所见一致', () => {
    const back = backFromMarket();
    const shown = resolveSceneProse(scenes.act1_qinglan_arrival, back).shown;
    const withOutcome = scenes.act1_qinglan_arrival.choices.find(
      (c) =>
        c.outcome &&
        getResolvedChoices(back, scenes.act1_qinglan_arrival, CONTENT_REGISTRY).some(
          (r) => r.id === c.id && !r.locked
        )
    );
    if (withOutcome) {
      const pending = advanceChoice(back, withOutcome.id, CONTENT_REGISTRY).state.pendingTransition;
      expect(pending?.originParagraphs).toEqual(shown);
    }

    const market = step(back, 'go_first_market');
    const cultivate = { ...market, currentSceneId: 'act1_action_cultivate' };
    const seenOnce = {
      ...cultivate,
      completedScenes: [...cultivate.completedScenes, 'act1_action_cultivate'],
    };
    const pick = getResolvedChoices(
      seenOnce,
      scenes.act1_action_cultivate,
      CONTENT_REGISTRY
    ).find(
      (r) =>
        !r.locked && scenes.act1_action_cultivate.choices.find((c) => c.id === r.id)?.outcome
    );
    expect(pick).toBeDefined();
    const pending = advanceChoice(seenOnce, pick!.id, CONTENT_REGISTRY).state.pendingTransition;
    expect(pending?.originParagraphs).toEqual(['你合上木栓，在蒲团上坐定，把呼吸一点点放缓。']);
  });

  it('坊市、委托、闭关、访友、打探与破境关口：首次给全文，再访换短开场', () => {
    const withAgain = Object.values(scenes).filter((scene) =>
      scene.paragraphs.some((p) => typeof p === 'object' && p.again !== undefined)
    );
    expect(withAgain.map((scene) => scene.id).sort()).toEqual(
      [
        ...HUB_IDS,
        'act1_first_market',
        'act2_market_grand',
        'act3_market',
        'act4_market',
        'act5_market',
        'act1_action_commission',
        'act2_action_commission',
        'act3_action_commission',
        'act4_action_commission',
        'act1_action_cultivate',
        'act2_action_cultivate',
        'act3_action_cultivate',
        'act4_action_cultivate',
        'act5_action_cultivate',
        'act1_companion_visit',
        'act2_companion_visit',
        'act3_companion_visit',
        'act4_companion_visit',
        'act1_action_intel',
        'act2_action_intel',
        'act2_action_errands',
        'act1_breakthrough_prep',
        'act2_foundation_gate',
        'act3_golden_core_gate',
        'act4_nascent_gate',
        'act5_deity_breakthrough',
      ].sort()
    );
    for (const scene of withAgain.filter((x) => !x.isHub)) {
      const s = stateForScene(base, scene.act, scene.id);
      const first = resolveSceneProse(scene, s);
      const again = resolveSceneProse(scene, { ...s, completedScenes: [scene.id] });
      expect(first.shown, scene.id).toEqual(first.full);
      expect(again.folded, scene.id).toBe(false);
      expect(again.shown.length, scene.id).toBeGreaterThan(0);
      expect(again.shown[0], scene.id).not.toBe(first.shown[0]);
      expect(again.shown.join('').length, scene.id).toBeLessThan(first.shown.join('').length);
      expect(collectRuntimeTextIssues(scene.id, again.shown.join('\n'))).toEqual([]);
    }
  });

  it('再访坊市仍说清铁令折让与否；段落逐条都比首次短', () => {
    const token = 'baibao_token';
    for (const id of ['act1_first_market', 'act2_market_grand', 'act3_market', 'act4_market', 'act5_market']) {
      const scene = scenes[id];
      for (const stance of ['confidant', 'rival'] as const) {
        const s: GameState = {
          ...stateForScene(base, scene.act, id),
          relics: [token, 'spirit_vein_deed'],
          spiritStones: 9999,
          flags: { ...base.flags, ev_merchant_manual: true, act4_chamber_collapsed: true },
          completedScenes: [id],
          companions: {
            ...base.companions,
            xie_wujiu: { ...base.companions.xie_wujiu, met: true, stance },
          },
        };
        const again = resolveSceneProse(scene, s).shown;
        const line = again.find((p) => p.includes('【百宝斋玄铁令】'));
        expect(line, `${id}/${stance}`).toBeDefined();
        if (stance === 'rival' && id !== 'act1_first_market') {
          expect(line, id).toMatch(/照(?:市价|原价)算/);
        } else {
          expect(line, id).toContain('折让一成半');
        }
        for (const block of scene.paragraphs) {
          const [long] = resolveParagraphs([block], s);
          const [short = ''] = resolveParagraphs([block], s, true);
          if (long) expect(short.length, `${id}: ${short}`).toBeLessThan(long.length);
        }
      }
    }
  });

  it('存档：枢纽记忆随档保留；旧存档或损坏字段按首次到访给全文', () => {
    const back = backFromMarket();
    const reload = (raw: unknown) =>
      validateAndNormalizeState(JSON.parse(JSON.stringify(raw)), CONTENT_REGISTRY)!;
    const hub = scenes.act1_qinglan_arrival;

    expect(reload(back).hubSeen).toEqual(back.hubSeen);
    expect(resolveSceneProse(hub, reload(back)).shown).toEqual(resolveSceneProse(hub, back).shown);

    const { hubSeen: _dropped, ...oldSave } = back;
    for (const raw of [
      oldSave,
      { ...back, hubSeen: 'x' },
      { ...back, hubSeen: { lines: ['x'] } },
    ]) {
      const loaded = reload(raw);
      expect(loaded.hubSeen).toBeUndefined();
      const prose = resolveSceneProse(hub, loaded);
      expect(prose.shown).toEqual(prose.full);
    }
    expect(reload({ ...back, hubSeen: { sceneId: hub.id, lines: 7 } }).hubSeen?.lines).toEqual([]);
  });
});

describe('《长生烬》渡劫 · 劫象应对与末劫取舍', () => {
  const scenes = CONTENT_REGISTRY.scenes;
  const OMENS: TribulationOmen[] = ['blaze', 'crack', 'echo'];
  const GATE_CASES = [
    {
      gate: 'golden_core',
      act: 'act3',
      gateScene: 'act3_golden_core_gate',
      second: 'act3_core_trib_2',
      last: 'act3_core_trib_3',
      settle: 'core_trib3_dao_heart',
      strive: ['core_trib3_strive', 'core_trib3_truth'],
      retreat: 'core_trib3_retreat',
      hub: 'act3_hub',
    },
    {
      gate: 'nascent_soul',
      act: 'act4',
      gateScene: 'act4_nascent_gate',
      second: 'act4_nascent_trib_2',
      last: 'act4_nascent_trib_3',
      settle: 'nascent_trib3_calm',
      strive: ['nascent_trib3_strive', 'nascent_trib3_star'],
      retreat: 'nascent_trib3_retreat',
      hub: 'act4_hub',
    },
    {
      gate: 'deity_transform',
      act: 'act5',
      gateScene: 'act5_deity_breakthrough',
      second: 'act5_deity_trib_2',
      last: 'act5_deity_trib_3',
      settle: 'deity_trib3_hearth',
      strive: ['deity_trib3_strive', 'deity_trib3_star_bridge'],
      retreat: 'deity_trib3_retreat',
      hub: 'act5_hub',
    },
  ] as const;
  type GateCase = (typeof GATE_CASES)[number];

  const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
  const at = (
    c: GateCase,
    sceneId: string,
    tribulation: Partial<TribulationState> = {},
    extra: Partial<GameState> = {}
  ): GameState => ({
    ...stateForScene(base, c.act, sceneId),
    might: 120,
    mind: 160,
    truthClues: Array.from({ length: 8 }, (_, i) => `clue_${i}`),
    tribulation: {
      gate: c.gate,
      step: sceneId === c.last ? 3 : 2,
      totalSteps: 3,
      stability: 40,
      notes: [],
      ...tribulation,
    },
    ...extra,
  });
  const choose = (s: GameState, choiceId: string) =>
    advanceChoice(s, choiceId, CONTENT_REGISTRY).state;
  const open = (s: GameState, insight: boolean) =>
    getResolvedChoices(s, scenes[s.currentSceneId], CONTENT_REGISTRY, insight).filter(
      (c) => !c.locked
    );
  const gradeOf = (s: GameState, c: GateCase): string =>
    s.breakthroughGrades?.[c.gate] ?? 'fatal';

  it('第二劫每种劫象都有不挑条件的对症之法；对症补得回所失稳度，不对症则补不回', () => {
    for (const c of GATE_CASES) {
      for (const omen of OMENS) {
        // 没有功法、奇物、同道与灵石的人，也要有路可走
        const poor = at(
          c,
          c.second,
          { omen },
          {
            spiritStones: 0,
            relics: [],
            cultivation: undefined,
            profile: { ...base.profile, cultivationMethodId: undefined },
          }
        );
        const choices = open(poor, true);
        const matched = choices.filter((x) => x.insightTags?.includes('正应此劫'));
        expect(matched.length, `${c.gate}/${omen}`).toBeGreaterThan(0);
        expect(matched.length, `${c.gate}/${omen}`).toBeLessThan(choices.length);
        for (const x of choices) {
          const after = choose(poor, x.id);
          const gain = (after.tribulation?.stability ?? 0) - 40;
          const label = `${c.gate}/${omen}/${x.id} ${gain}`;
          if (matched.includes(x)) expect(gain, label).toBeGreaterThanOrEqual(TRIBULATION_SHOCK[c.gate]);
          else expect(gain, label).toBeLessThan(TRIBULATION_SHOCK[c.gate]);
        }
      }
    }
  });

  it('选项文字不泄露哪一项对症，线索只在正文；应对之后的回响分得出对错', () => {
    for (const c of GATE_CASES) {
      const texts = OMENS.map((omen) =>
        open(at(c, c.second, { omen }), false).map((x) => `${x.id}|${x.label}|${x.subtext}`)
      );
      expect(texts[1]).toEqual(texts[0]);
      expect(texts[2]).toEqual(texts[0]);
      const proses = OMENS.map((omen) => {
        const s = at(c, c.second, { omen });
        return resolveParagraphs(scenes[c.second].paragraphs, s).join('\n');
      });
      expect(new Set(proses).size).toBe(OMENS.length);

      for (const omen of OMENS) {
        const s = at(c, c.second, { omen });
        const echoes = new Map<string, Set<string>>();
        for (const x of open(s, true)) {
          const hit = x.insightTags?.includes('正应此劫') ? '对症' : '不对症';
          const echo = choose(s, x.id).pendingTransition?.paragraphs[1] ?? '';
          echoes.set(hit, (echoes.get(hit) ?? new Set()).add(echo));
        }
        const [hit] = [...(echoes.get('对症') ?? [])];
        const [miss] = [...(echoes.get('不对症') ?? [])];
        expect(echoes.get('对症')?.size).toBe(1);
        expect(echoes.get('不对症')?.size).toBe(1);
        expect(hit).not.toBe(miss);
        expect(miss.startsWith('可')).toBe(true);
      }
    }
  });

  it('劫象由此世经历而定：起手方式、旧伤与故人各有其应，正文说得出来由', () => {
    const c = GATE_CASES[0];
    const rich: Partial<GameState> = {
      relics: ['golden_core_elixir', 'spirit_vein_deed'],
      spiritStones: 5000,
      tribulation: undefined,
    };
    const begin = (choiceId: string, extra: Partial<GameState> = {}) => {
      const s = { ...at(c, c.gateScene), ...rich, ...extra };
      const next = choose(s, choiceId);
      return next.pendingTransition ? commitTransition(next, CONTENT_REGISTRY).state : next;
    };
    const vein = begin('core_vein_array');
    const bare = begin('core_bare_force', { might: 200 }); // 无伤起手
    const estranged = begin('core_orthodox_elixir', {
      flags: { missed_thread_a: true, missed_thread_b: true, missed_thread_c: true, missed_thread_d: true, missed_thread_e: true },
      companions: {
        ...base.companions,
        shen_qingshuang: { ...base.companions.shen_qingshuang, met: true, stance: 'estranged' },
      },
    });
    expect(vein.tribulation?.omen).toBe('blaze');
    expect(bare.tribulation?.omen).toBe('crack');
    expect(estranged.tribulation?.omen).toBe('echo');
    const prose = (s: GameState) => resolveParagraphs(scenes[c.second].paragraphs, s).join('');
    expect(prose(vein)).toContain('灵潮太猛');
    expect(prose(bare)).toContain('没有借丹宝护持');
    expect(prose(estranged)).toMatch(/反目的故人|没来得及插手的旧事/);

    // 上回退关的人：旧伤成隙，却也摸清了关窍，起势更稳
    const again = begin('core_vein_array', { breakthroughGrades: { golden_core: 'retreated' } });
    expect(again.tribulation!.stability).toBeGreaterThan(vein.tribulation!.stability);
  });

  it('末劫：求稳至多平稳且绝不身陨；争上品四种结局皆可到达，稳度越高结局越好', () => {
    const rank = ['fatal', 'retreated', 'scarred', 'steady', 'flawless'];
    for (const c of GATE_CASES) {
      for (const choiceId of [c.settle, ...c.strive]) {
        const seen = new Map<string, string>();
        let last = -1;
        for (let stability = 0; stability <= 120; stability += 1) {
          const s = at(c, c.last, { stability });
          const after = choose(s, choiceId);
          const grade = gradeOf(after, c);
          expect(rank.indexOf(grade), `${choiceId}@${stability}`).toBeGreaterThanOrEqual(last);
          last = rank.indexOf(grade);
          seen.set(grade, after.pendingTransition?.paragraphs.join('\n') ?? '');
          const done = commitTransition(after, CONTENT_REGISTRY).state;
          expect(done.currentSceneId === c.hub, `${choiceId}@${stability}`).toBe(grade === 'retreated');

          // 身陨只发生在写明“必致身陨”之后，两种模式都要说
          for (const insight of [true, false]) {
            const shown = open(s, insight).find((x) => x.id === choiceId)?.subtext ?? '';
            expect(shown.includes('必致身陨'), `${choiceId}@${stability}`).toBe(grade === 'fatal');
            if (!insight) expect(shown).not.toMatch(/[0-9%]/);
            // 求稳本就不争上品，不能说成没争到
            if (choiceId === c.settle) expect(shown).not.toContain('争不到');
          }
        }
        const expected =
          choiceId === c.settle
            ? ['retreated', 'scarred', 'steady']
            : ['retreated', 'scarred', 'steady', 'flawless'];
        expect([...seen.keys()].filter((g) => g !== 'fatal')).toEqual(expected);
        if (choiceId === c.settle) expect(seen.has('fatal')).toBe(false);
        // 每种品阶各有各的演绎，不许带伤却写成平稳
        expect(new Set(seen.values()).size, choiceId).toBe(seen.size);
      }
      // 会身陨的时候，求稳与退关两条活路都还在
      const dire = open(at(c, c.last, { stability: 5 }), false).map((x) => x.id);
      expect(dire).toEqual(expect.arrayContaining([c.settle, c.retreat]));
    }
  });

  it('认准劫象才争得到上品：同一起手，对症可成上品，不对症再争只会带伤或退关', () => {
    const starts = {
      golden_core: 'core_vein_array',
      nascent_soul: 'nascent_wealth_array',
      deity_transform: 'deity_with_stones_array',
    } as const;
    for (const c of GATE_CASES) {
      const s0 = {
        ...at(c, c.gateScene),
        relics: ['spirit_vein_deed'],
        spiritStones: 5000,
        mind: 264, // 心境深厚，但没有秘闻可借
        truthClues: [],
        tribulation: undefined,
      };
      const commit = (s: GameState) =>
        s.pendingTransition ? commitTransition(s, CONTENT_REGISTRY).state : s;
      const s1 = commit(choose(s0, starts[c.gate]));
      const grades: Record<'hit' | 'miss', Set<string>> = { hit: new Set(), miss: new Set() };
      for (const x of open(s1, true)) {
        const s2 = commit(choose(s1, x.id));
        const key = x.insightTags?.includes('正应此劫') ? 'hit' : 'miss';
        grades[key].add(gradeOf(choose(s2, c.strive[0]), c));
      }
      expect(grades.hit.has('flawless'), c.gate).toBe(true);
      expect([...grades.miss].every((g) => g === 'scarred' || g === 'retreated'), c.gate).toBe(true);
    }
  });

  it('旧存档停在第二劫而无劫象记录时照常可渡；劫象存取一致，写坏的值会被丢弃', () => {
    for (const c of GATE_CASES) {
      const reload = (s: unknown) =>
        validateAndNormalizeState(JSON.parse(JSON.stringify(s)), CONTENT_REGISTRY)!;
      const old = reload(at(c, c.second, { stability: 70, approach: 'lotus' }));
      expect(old.tribulation?.stability).toBe(70);
      expect(old.tribulation?.omen).toBeUndefined();
      const [hit] = open(old, true).filter((x) => x.insightTags?.includes('正应此劫'));
      const next = choose(old, hit.id);
      expect(next.tribulation?.omen).toBeDefined();
      expect(next.tribulation!.stability).toBeGreaterThan(70);

      expect(reload(at(c, c.second, { omen: 'echo' })).tribulation?.omen).toBe('echo');
      const broken = at(c, c.second, { omen: 'zzz' as TribulationOmen });
      expect(reload(broken).tribulation?.omen).toBeUndefined();
    }
  });
});

describe('《长生烬》第二次试玩回归 · 兄长下落、道侣名分、谜底先后与仙缘闲谈', () => {
  const scenes = CONTENT_REGISTRY.scenes;
  const base = createInitialState(makeProfile(), CONTENT_REGISTRY);
  const ALL_IDS: CompanionId[] = ['shen_qingshuang', 'xie_wujiu', 'su_zhiwei', 'cang_ming'];
  const TALK_ACTS: ActId[] = ['act2', 'act3', 'act4', 'act5'];
  const FINALES = {
    sky_broken: 'ending_sever_sky_bonded',
    sky_broken_solo: 'ending_sever_sky_solo',
    mortal_era: 'ending_mortal_new_era',
    gilded: 'ending_gilded_realm',
    demonic: 'ending_demonic_devour',
    hidden: 'ending_earth_immortal',
    ascended: 'ending_false_ascension',
  } as const;

  const withCompanion = (
    s: GameState,
    id: CompanionId,
    patch: Partial<GameState['companions'][CompanionId]> = {}
  ): GameState => ({
    ...s,
    companions: {
      ...s.companions,
      [id]: {
        met: true,
        affection: 90,
        stance: 'bonded',
        milestoneStage: 2,
        stage: 4,
        chronicle: [],
        letters: [],
        ...patch,
      },
    },
  });
  const asPartner = (s: GameState, id: CompanionId): GameState => ({
    ...withCompanion(s, id, { bondType: 'dao_partner' }),
    daoPartnerId: id,
  });
  const epilogue = (s: GameState, context: keyof typeof FINALES): string =>
    CONTENT_REGISTRY.endings[FINALES[context]]
      .epilogue(stateForScene(s, 'act6', 'act6_final_choice'))
      .join('\n');
  const outcomeOf = (s: GameState, sceneId: string, choiceId: string): string => {
    const after = advanceChoice({ ...s, currentSceneId: sceneId }, choiceId, CONTENT_REGISTRY).state;
    return (after.pendingTransition?.paragraphs ?? []).join('\n');
  };

  it('渡劫稳度的几个词不带「泄 / 养 / 守」，免得被当成第二劫该选哪一招的提示', () => {
    const labels = new Set<string>();
    for (let stability = 0; stability <= 100; stability += 1) {
      labels.add(getTribulationStabilityPhrase(stability).label);
    }
    expect(labels.size).toBe(5);
    for (const label of labels) expect(label).not.toMatch(/[泄养守]/);
  });

  it('谢无咎兄长：前因一路说得通，七种终局各有下落；没听说过或已反目则只字不提', () => {
    const coup = outcomeOf(
      stateForScene(withCompanion(base, 'xie_wujiu'), 'act4', 'act4_arc_world_war_2'),
      'act4_arc_world_war_2',
      'war2_back_xie_coup'
    );
    expect(coup).toContain('避走东海');
    expect(coup).toContain('往星海去');

    // 深谈时不得再说他已遭灭口
    for (const known of [
      {},
      { truthClues: ['clue_tianji_portal'] },
      { flags: { ...base.flags, xie_new_order_founded: true } },
    ]) {
      const talk = triggerMilestone1(
        {
          ...withCompanion(stateForScene(base, 'act4', 'act4_hub'), 'xie_wujiu', {
            milestoneStage: 0,
          }),
          ...known,
        },
        'xie_wujiu'
      );
      expect(talk.ok).toBe(true);
      expect(talk.paragraphs.join('\n')).not.toMatch(/灭口|遇害|惨死/);
    }

    const stranger = withCompanion(base, 'xie_wujiu', { milestoneStage: 0 });
    const known: GameState = { ...stranger, truthClues: ['clue_tianji_portal'] };
    const foe = withCompanion(known, 'xie_wujiu', { stance: 'rival', affection: -20 });
    const lines = new Set<string>();
    for (const context of Object.keys(FINALES) as Array<keyof typeof FINALES>) {
      expect(epilogue(stranger, context), context).not.toContain('兄长');
      expect(epilogue(foe, context), context).not.toContain('兄长');
      for (const s of [known, asPartner(known, 'xie_wujiu')]) {
        const text = epilogue(s, context);
        expect(text, context).toContain('兄长');
        lines.add(text.match(/[^。]*兄长[^。]*。/)![0]);
      }
    }
    // 天门重开的终局须真正重逢
    for (const context of ['sky_broken', 'gilded'] as const) {
      expect(epilogue(known, context), context).toMatch(/兄弟俩|弟弟/);
    }
    expect(lines.size).toBeGreaterThanOrEqual(Object.keys(FINALES).length);
  });

  it('道侣登门、传讯与归宿：不当客人招待，也不各奔东西', () => {
    const guestRe =
      /稀客|赏光|驾临|又登门|贵为金丹真人|难得你还记得|蹭我一壶|跟熟客谈买卖|抽空上山坐坐|分你一半干股/;
    const visits: Array<[CompanionId, string, string]> = [
      ['shen_qingshuang', 'visit_shen_qingshuang', 'visit_shen'],
      ['xie_wujiu', 'visit_xie_wujiu', 'visit_xie'],
      ['su_zhiwei', 'visit_su_zhiwei', 'visit_su'],
      ['cang_ming', 'visit_cang_ming', 'visit_cm'],
    ];
    for (const [id, sceneId, useKey] of visits) {
      for (const act of ['act2', 'act3', 'act4'] as ActId[]) {
        const flagSets: Array<GameState['flags']> = [
          {},
          { act4_chamber_collapsed: true },
          { act4_mortal_truth_found: true },
          { su_zhiwei_immortal_dao: true },
          { shen_left_sect: true },
        ];
        for (const flags of flagSets) {
          for (const visited of [0, 1]) {
            const s: GameState = {
              ...asPartner(stateForScene(base, act, sceneId), id),
              flags: { ...base.flags, ...flags },
              actionUses: { [`${act}:${useKey}`]: visited },
            };
            const text = resolveParagraphs(scenes[sceneId].paragraphs, s).join('\n');
            expect(text, `${sceneId}/${act}/${visited}`).not.toMatch(guestRe);
          }
        }
      }
    }

    const act5 = stateForScene(base, 'act5', 'act5_companion_parley');
    const asFriend = outcomeOf(
      withCompanion(act5, 'xie_wujiu'),
      'act5_companion_parley',
      'parley_xie'
    );
    const asMate = outcomeOf(asPartner(act5, 'xie_wujiu'), 'act5_companion_parley', 'parley_xie');
    expect(asMate).not.toMatch(guestRe);
    expect(asMate).not.toBe(asFriend);
    // 一去六载，正文须交代这六载
    for (const text of [asFriend, asMate]) expect(text).toContain('六载');

    const apartRe = /飘然御剑而去|往南岭捎去|茶摊蹭你|头一份分红全算你的/;
    for (const id of ['shen_qingshuang', 'xie_wujiu', 'cang_ming'] as CompanionId[]) {
      const mate = asPartner({ ...base, tags: [...base.tags, 'cangming_reborn'] }, id);
      const friend: GameState = {
        ...withCompanion(mate, id, { bondType: 'sworn' }),
        daoPartnerId: undefined,
      };
      expect(epilogue(mate, 'hidden'), id).not.toMatch(apartRe);
      expect(epilogue(mate, 'hidden'), id).not.toBe(epilogue(friend, 'hidden'));
    }
    for (const context of ['gilded', 'sky_broken', 'sky_broken_solo'] as const) {
      expect(epilogue(asPartner(base, 'xie_wujiu'), context), context).not.toMatch(apartRe);
    }
  });

  it('卷五开卷：早已知情便不再“发现”谜底，勘验未足也绝不提前揭底', () => {
    const at = (truthClues: string[]): GameState => ({
      ...stateForScene(base, 'act5', 'act5_opening'),
      truthClues,
    });
    const fillers = ['clue_stele_gap', 'clue_blood_pill_dust', 'clue_alliance_split'];
    // 开卷正文里，故人也不得抢先说破
    for (const extra of [
      withCompanion(at(fillers.slice(0, 2)), 'cang_ming'),
      withCompanion(
        { ...at(fillers.slice(0, 2)), tags: [...base.tags, 'cangming_reborn'] },
        'cang_ming'
      ),
      withCompanion(
        {
          ...at(fillers.slice(0, 2)),
          flags: { ...base.flags, su_zhiwei_immortal_dao: true, su_zhiwei_saved_longlife: true },
        },
        'su_zhiwei'
      ),
    ]) {
      const blind = resolveParagraphs(scenes.act5_opening.paragraphs, extra).join('\n');
      expect(blind).toMatch(/苍溟|苏知微/);
      expect(blind).not.toMatch(/长生烬|家书|星海|归书|归航|灵墨/);
      const told = resolveParagraphs(scenes.act5_opening.paragraphs, {
        ...extra,
        truthClues: fillers,
      }).join('\n');
      expect(told).toMatch(/归航/);
    }
    for (const choiceId of ['act5_open_sword_resolve', 'act5_open_calm_watch']) {
      const discover = outcomeOf(at(fillers), 'act5_opening', choiceId);
      expect(discover, choiceId).toContain('所谓长生烬，原是');
      for (const known of ['clue_changming_night', 'clue_tianji_portal', 'clue_zhantian_remnant']) {
        const recall = outcomeOf(at([...fillers, known]), 'act5_opening', choiceId);
        expect(recall, `${choiceId}/${known}`).not.toContain('所谓长生烬，原是');
        expect(recall, `${choiceId}/${known}`).toContain('家书');
      }
      for (const few of [[], fillers.slice(0, 2)]) {
        expect(outcomeOf(at(few), 'act5_opening', choiceId), choiceId).not.toMatch(
          /长生烬|家书|星海|归书/
        );
      }
    }
  });

  it('仙缘雅叙：同一位故人卷二到卷五，每卷说的话都不重样，也不提前揭底', () => {
    const spoilerRe = /沧溟星海|归航|归书|家书|残笺|长生烬/;
    const issues: string[] = [];
    let walks = 0;
    for (const id of ALL_IDS) {
      for (const bond of ['dao_partner', 'sworn'] as const) {
        for (const variant of [false, true]) {
          // variant：苏知微已得长生 / 苍溟于卷四重塑真身
          let uses: Record<string, number> = {};
          const seen = new Map<string, string>();
          for (const act of TALK_ACTS) {
            const scene = stateForScene(base, act, `${act}_hub`);
            const elder = id === 'su_zhiwei' && !variant && (act === 'act4' || act === 'act5');
            const s: GameState = {
              ...withCompanion(scene, id, { bondType: bond }),
              ageMonths: elder ? (act === 'act4' ? 80 : 90) * 12 : scene.ageMonths,
              daoPartnerId: bond === 'dao_partner' ? id : undefined,
              truthClues: [],
              flags: {
                ...base.flags,
                su_zhiwei_saved_longlife: true,
                ...(variant ? { su_zhiwei_immortal_dao: true } : {}),
              },
              tags:
                variant && (act === 'act4' || act === 'act5')
                  ? [...base.tags, 'cangming_reborn']
                  : base.tags,
              actionUses: uses,
            };
            const defs = getSanctuaryActivities(s, id);
            expect(defs, `${id}/${act}`).toHaveLength(2);
            for (const def of defs) {
              const res = performSanctuaryActivity({ ...s, actionUses: uses }, id, def.id);
              expect(res.ok, `${id}/${act}/${def.id}`).toBe(true);
              uses = res.state.actionUses;
              for (const p of res.paragraphs) {
                const where = `${id}/${bond}/${variant}/${act}/${def.id}`;
                if (seen.has(p)) issues.push(`${where} 与 ${seen.get(p)} 重复`);
                if (spoilerRe.test(p)) issues.push(`${where} 提前揭底：${p.match(spoilerRe)![0]}`);
                issues.push(...collectRuntimeTextIssues(where, p));
                seen.set(p, where);
              }
            }
          }
          walks += 1;
        }
      }
    }
    expect(walks).toBe(16);
    expect(issues).toEqual([]);
  });

  it('仙缘雅叙：涤尽残烬暗伤的那一回，换了新话也要照实写出', () => {
    const s: GameState = {
      ...asPartner(stateForScene(base, 'act3', 'act3_hub'), 'su_zhiwei'),
      tags: [...base.tags, 'blood_pill_tainted'],
      actionUses: { 'act2:sanctuary_bond_su_zhiwei': 1 },
    };
    const res = performSanctuaryActivity(s, 'su_zhiwei', 'su_hearth_pulse');
    expect(res.state.tags).not.toContain('blood_pill_tainted');
    expect(res.paragraphs.join('\n')).toContain('暗伤竟悄然褪尽');
    expect(res.paragraphs.join('\n')).toContain('竹榻');
  });

  it('集市小注只列买得到的东西；功法未修到家便不写成毕生精研', () => {
    const markets: Array<[ActId, string, string, string]> = [
      ['act1', 'act1_qinglan_arrival', 'go_first_market', 'act1_first_market'],
      ['act2', 'act2_hub', 'hub_open_market', 'act2_market_grand'],
      ['act4', 'act4_hub', 'hub4_market', 'act4_market'],
    ];
    for (const [act, hub, choiceId, marketId] of markets) {
      const offers = scenes[marketId].market!.relicOffers.map((o) => o.relicId);
      for (const owned of [...offers.map((id) => [id]), offers, []]) {
        const s: GameState = { ...stateForScene(base, act, hub), relics: owned };
        const choice = getResolvedChoices(s, scenes[hub], CONTENT_REGISTRY, false).find(
          (c) => c.id === choiceId
        )!;
        const note = `${choice.subtext ?? ''}${(choice.insightTags ?? []).join('')}`;
        for (const id of owned) {
          const name = CONTENT_REGISTRY.relics[id].name.replace(/^九转/, '');
          expect(note, `${choiceId}/${id}`).not.toContain(name);
        }
      }
    }

    const cultivated = (stage: number): GameState => ({
      ...createInitialState(makeProfile({ cultivationMethodId: 'qingyun_sword' }), CONTENT_REGISTRY),
      cultivation: { methodId: 'qingyun_sword', stage },
    });
    for (const stage of [1, 2, 3, 4]) {
      const s = cultivated(stage);
      expect(/终生专修/.test(epilogue(s, 'gilded')), `传记/${stage}`).toBe(stage >= 3);
      const trib: GameState = {
        ...stateForScene(s, 'act5', 'act5_deity_trib_2'),
        cultivation: { methodId: 'qingyun_sword', stage },
        tribulation: { gate: 'deity_transform', step: 2, totalSteps: 3, stability: 50, notes: [] },
      };
      const label =
        getResolvedChoices(trib, scenes.act5_deity_trib_2, CONTENT_REGISTRY, true).find(
          (c) => c.id === 'deity_trib2_method'
        )?.label ?? '';
      expect(label).toContain('解招');
      expect(label.includes('至境'), `解招/${stage}`).toBe(stage === 4);
      expect(
        outcomeOf(trib, 'act5_deity_trib_2', 'deity_trib2_method').includes('数百载参悟'),
        `演绎/${stage}`
      ).toBe(stage >= 3);
    }
  });
});

describe('《长生烬》第三次试玩回归 · 硬闯提示、退关交代、故人行迹与耗时明示', () => {
  const scenes = CONTENT_REGISTRY.scenes;
  const base = createInitialState(makeProfile(), CONTENT_REGISTRY);

  const met = (
    s: GameState,
    id: CompanionId,
    patch: Partial<GameState['companions'][CompanionId]> = {}
  ): GameState => ({
    ...s,
    companions: {
      ...s.companions,
      [id]: { ...s.companions[id], met: true, affection: 40, stance: 'confidant', stage: 2, ...patch },
    },
  });
  const agedTo = (s: GameState, ageYears: number): GameState => ({
    ...s,
    ageMonths: ageYears * 12,
    year: 2996 + ageYears,
  });
  const play = (s: GameState, choiceId: string) => {
    const after = advanceChoice(s, choiceId, CONTENT_REGISTRY, () => 0.99).state;
    const committed = after.pendingTransition
      ? commitTransition(after, CONTENT_REGISTRY).state
      : after;
    return { after, committed, outcome: (after.pendingTransition?.paragraphs ?? []).join('\n') };
  };
  const hubText = (s: GameState): string =>
    resolveParagraphs(scenes[s.currentSceneId].paragraphs, s).join('\n');
  const text = (v: Parameters<typeof resolveTextValue>[0], s: GameState): string =>
    resolveTextValue(v, s) ?? '';

  it('硬闯提示按次劫压过之后的稳度说话，不再把险境说成稳健', () => {
    const cases = [
      ['act3', 'act3_golden_core_gate', 'core_bare_force', 'golden_core', 'core_bare_injured',
        [{}, { cave_ningdan_ready: true }, { studied_core_failure: true, cave_ningdan_ready: true }]],
      ['act4', 'act4_nascent_gate', 'nascent_bare_force', 'nascent_soul', 'nascent_bare_injured',
        [{}, { read_thunder_notes: true }]],
      ['act5', 'act5_deity_breakthrough', 'deity_pure_will', 'deity_transform', 'deity_pure_injured', [{}]],
    ] as const;
    const tones = new Set<string>();
    for (const [act, sceneId, choiceId, gate, injuredFlag, prep] of cases) {
      const choice = scenes[sceneId].choices.find((c) => c.id === choiceId)!;
      for (const flags of prep) {
        for (const retried of [false, true]) {
          const s: GameState = {
            ...stateForScene(base, act, sceneId),
            might: 330,
            mind: 330,
            flags: { ...base.flags, ...flags },
            breakthroughGrades: retried ? { [gate]: 'retreated' } : {},
          };
          const started = play(s, choiceId).committed;
          const tag = `${choiceId}/${JSON.stringify(flags)}/重来=${retried}`;
          expect(started.flags[injuredFlag], tag).toBe(false);
          const { tone } = getTribulationStabilityPhrase(started.tribulation!.stability);
          tones.add(tone);
          const hint = text(choice.blindSubtext, s);
          expect(hint, tag).not.toContain('稳健');
          expect(hint, tag).toContain('起手不致受伤');
          expect(hint.includes('险境'), tag).toBe(tone === 'danger');
          expect(hint.includes('撑得住'), tag).toBe(tone === 'warm');
          expect(text(choice.subtext, s), tag).toContain(`稳度先折 ${TRIBULATION_SHOCK[gate]}`);
        }
      }
    }
    expect([...tones].sort()).toEqual(['danger', 'warm']);
  });

  it('末劫无论自己收手还是被逼退，回到居所都有一句交代；成境则不带这句', () => {
    const finales = [
      ['act3', 'act3_core_trib_3', 'golden_core', 'act3_hub'],
      ['act4', 'act4_nascent_trib_3', 'nascent_soul', 'act4_hub'],
      ['act5', 'act5_deity_trib_3', 'deity_transform', 'act5_hub'],
    ] as const;
    for (const [act, sceneId, gate, hub] of finales) {
      let retreats = 0;
      for (const choice of scenes[sceneId].choices) {
        for (let stability = 0; stability <= 120; stability += 5) {
          const s: GameState = {
            ...stateForScene(base, act, sceneId),
            might: 120,
            mind: 160,
            lastBridgeNote: undefined,
            truthClues: Array.from({ length: 8 }, (_, i) => `clue_${i}`),
            tribulation: { gate, step: 3, totalSteps: 3, stability, notes: [] },
          };
          if (choice.visible && !choice.visible(s)) continue;
          const done = play(s, choice.id).committed;
          const tag = `${choice.id}@${stability}`;
          if (done.currentSceneId === hub) {
            retreats += 1;
            expect(done.lastBridgeNote ?? '', tag).toMatch(/带伤退/);
            expect(hubText(done), tag).toContain(done.lastBridgeNote!);
          } else {
            expect(done.lastBridgeNote ?? '', tag).toBe('');
          }
        }
      }
      expect(retreats, gate).toBeGreaterThan(4);
    }
  });

  it('苏知微寿终：没有专写她的故事接手时，回到居所或出关必有交代，且只说一次', () => {
    const NEWS = '故人【苏知微】已安然辞世';
    const told = (s: GameState) => s.companions.su_zhiwei.chronicle.filter((c) => /安然合眼/.test(c));
    const spec: Array<[string, Record<string, boolean>, number, string]> = [
      ['寻常寿数', {}, 78, '长明三千零七十四年'],
      ['沉疴未愈', { su_zhiwei_fading: true }, 58, '长明三千零五十四年'],
    ];
    for (const [tag, flags, lastAge, deathYear] of spec) {
      const alive: GameState = {
        ...agedTo(met(stateForScene(base, 'act3', 'act3_action_commission'), 'su_zhiwei'), lastAge),
        might: 200,
        flags: { ...base.flags, ...flags },
        activeThreads: [],
      };
      expect(isCompanionDeceased(alive, 'su_zhiwei'), tag).toBe(false);
      const first = play(alive, 'a3_job_mine_beast');
      expect(first.after.pendingTransition!.notices.join(''), tag).not.toContain(NEWS);
      const back = play({ ...first.committed, currentSceneId: 'act3_action_commission' }, 'a3_job_mine_beast');
      expect(isCompanionDeceased(back.committed, 'su_zhiwei'), tag).toBe(true);
      expect(back.after.pendingTransition!.notices.join(''), tag).toContain(NEWS);
      expect(hubText(back.committed), tag).toContain('苏知微已走完凡人一生');
      expect(told(back.committed), tag).toHaveLength(1);
      expect(told(back.committed)[0], tag).toContain(deathYear);

      const later = play({ ...back.committed, currentSceneId: 'act3_action_commission', actionUses: {} }, 'a3_job_mine_beast');
      expect(later.after.pendingTransition!.notices.join(''), tag).not.toContain(NEWS);
      expect(hubText(later.committed), tag).not.toContain('走完凡人一生');
      expect(told(later.committed), tag).toHaveLength(1);

      // 专写她的那条线还开着，就留给那段故事去说；一旦错过，仍要补上
      const pending: GameState = {
        ...agedTo(alive, lastAge + 1),
        activeThreads: ['thread_act3_hearth'],
      };
      const quiet = play(pending, 'a3_job_mine_beast');
      expect(quiet.after.pendingTransition!.notices.join(''), tag).not.toContain(NEWS);
      const missed = play(
        { ...pending, completedThreads: ['thread_act3_sect', 'thread_act3_soul'] },
        'a3_job_mine_beast'
      );
      expect(missed.after.pendingTransition!.notices.join(''), tag).toContain(NEWS);
    }

    // 洞府闭关间寿终：出关那一页就说，回到居所不再重复
    const inCave: GameState = {
      ...agedTo(met(stateForScene(base, 'act3', 'act3_hub'), 'su_zhiwei'), 78),
      activeThreads: [],
      spiritStones: 5000,
    };
    const out = performCaveRetreat(inCave, 'long');
    expect(out.ok).toBe(true);
    expect(out.paragraphs.join('')).toContain('苏知微已走完凡人一生');
    expect(out.state.recentNotices.join('')).toContain(NEWS);
    expect(told(out.state)).toHaveLength(1);
    const after = play({ ...out.state, currentSceneId: 'act3_action_commission', might: 200 }, 'a3_job_mine_beast');
    expect(after.after.pendingTransition!.notices.join('')).not.toContain(NEWS);
    expect(told(after.committed)).toHaveLength(1);

    // 素不相识、已证医道长生的人，都不会收到这封信
    const stranger = play(
      { ...agedTo(stateForScene(base, 'act3', 'act3_action_commission'), 90), might: 200 },
      'a3_job_mine_beast'
    );
    expect(stranger.after.pendingTransition!.notices.join('')).not.toContain('苏知微');
    const immortal = play(
      {
        ...agedTo(met(stateForScene(base, 'act3', 'act3_action_commission'), 'su_zhiwei'), 90),
        might: 200,
        flags: { ...base.flags, su_zhiwei_immortal_dao: true },
      },
      'a3_job_mine_beast'
    );
    expect(immortal.after.pendingTransition!.notices.join('')).not.toContain('辞世');
  });

  it('苏知微：稳住沉疴不许诺短寿；卷三去看过她，就不再写成没回去过', () => {
    const plague: GameState = {
      ...met(stateForScene(base, 'act2', 'act2_arc_plague_2'), 'su_zhiwei'),
      spiritStones: 500,
    };
    const saved = play(plague, 'plague2_spend_stones_medicine').committed;
    const promised = [
      text(scenes.act2_arc_plague_2.choices.find((c) => c.id === 'plague2_spend_stones_medicine')!.subtext, plague),
      ...saved.historyLog.map((h) => h.summary),
    ].join('');
    expect(promised).not.toMatch(/十余载/);
    // 那之后又过三十年，她仍健在
    expect(isCompanionDeceased(agedTo(saved, 54), 'su_zhiwei')).toBe(false);

    const missedHearth: GameState = {
      ...met(stateForScene(base, 'act3', 'act3_hub'), 'su_zhiwei'),
      completedThreads: ['thread_act3_sect', 'thread_act3_soul'],
      activeThreads: [],
    };
    expect(hubText(missedHearth)).toContain('未能重返青州杏林');
    const visited: GameState = { ...missedHearth, actionUses: { 'act3:visit_su': 1 } };
    expect(hubText(visited)).not.toContain('未能重返');
    expect(hubText(visited)).toContain('抽空回去坐过');
    const pending: GameState = { ...missedHearth, completedThreads: [], activeThreads: ['thread_act3_hearth'] };
    expect(hubText(pending)).toContain('不知已成何等模样');
    expect(hubText({ ...pending, actionUses: { 'act3:visit_su': 1 } })).not.toContain('不知已成何等模样');
  });

  it('沈清霜：卷二闯出禁地只算暂避，卷三仍被留置云岭，真正离宗之后才换称号与小传', () => {
    const shen = CONTENT_REGISTRY.companions.shen_qingshuang;
    const card = (act: ActId, flags: Record<string, boolean>) => {
      const s: GameState = {
        ...met(stateForScene(base, act, `${act}_hub`), 'shen_qingshuang', { affection: 60 }),
        flags: { ...base.flags, ...flags },
        truthClues: ['clue_stele_gap'],
      };
      return {
        title: text(shen.title, s),
        bio: text(shen.bio, s),
        place: text(scenes.visit_shen_qingshuang.location, s),
      };
    };
    const hiding = card('act2', { shen_saved_from_sect: true });
    expect(hiding.title).toContain('青云首座');
    expect(hiding.bio).not.toMatch(/多年游历|沧溟|仙盟封脉旧议/);
    expect(hiding.place).toContain('松崖');
    const held = card('act3', { shen_saved_from_sect: true });
    expect(held.title).toContain('首座');
    expect(held.place).toContain('云岭偏亭');
    const freed = card('act3', { shen_saved_from_sect: true, shen_left_sect: true });
    expect(freed.title).toBe('寻星剑客 · 拓荒独行者');
    expect(freed.bio).not.toMatch(/多年游历|沧溟/);
    expect(freed.place).toContain('剑庐');
    expect(card('act4', { shen_saved_from_sect: true }).title).toBe('寻星剑客 · 拓荒独行者');
  });

  it('得罪过谁，去处与差事都要跟着变', () => {
    const lodging = (hostile: boolean) =>
      text(scenes.act2_hub.location, {
        ...stateForScene(base, 'act2', 'act2_hub'),
        flags: { act2_primary_route: 'qingyun', qingyun_elders_hostile: hostile },
      });
    expect(lodging(false)).toContain('青云山麓');
    expect(lodging(true)).not.toContain('青云');

    const job = (wanted: boolean) =>
      play(
        {
          ...stateForScene(base, 'act3', 'act3_action_commission'),
          might: 200,
          completedThreads: wanted ? ['thread_act3_sect'] : [],
          flags: { ...base.flags, qingyun_elders_hostile: wanted },
        },
        'a3_job_mine_beast'
      ).outcome;
    expect(job(false)).toContain('客卿录');
    expect(job(true)).not.toContain('客卿录');
    expect(job(true)).toContain('斥逐榜');
  });

  it('一次耗去五年以上的选择，推演开闭两种模式下都要写明年数', () => {
    const silent = new Set<string>();
    const SPAN = /[一二两三四五六七八九十百廿数]+余?[载年]|\d+\s*[载年]/;
    for (const scene of Object.values(scenes)) {
      for (const power of [60, 200, 400]) {
        for (const known of [true, false]) {
          let s: GameState = {
            ...stateForScene(base, scene.act, scene.id),
            might: power,
            mind: power,
            spiritStones: 5000,
          };
          if (known) for (const id of Object.keys(s.companions) as CompanionId[]) s = met(s, id);
          for (const choice of scene.choices) {
            const effect = typeof choice.effect === 'function' ? choice.effect(s) : choice.effect;
            if ((effect?.timeMonths ?? 0) < 60) continue;
            // 小注只在推演开启时显示，年数须写在两种模式都看得到的标题或说明里
            for (const note of [choice.subtext, choice.blindSubtext ?? choice.subtext]) {
              const shown = `${text(choice.label, s)}|${text(note, s)}`;
              if (!SPAN.test(shown)) silent.add(`${scene.id}/${choice.id}：${effect!.timeMonths} 个月`);
            }
          }
        }
      }
    }
    expect([...silent]).toEqual([]);

    // 封宴还在三年之后，居所里就不能写成今夜
    const waiting: GameState = {
      ...stateForScene(base, 'act3', 'act3_hub'),
      activeThreads: ['thread_act3_sect'],
      flags: { ...base.flags, act3_sect_step1: true },
    };
    expect(hubText(waiting)).toContain('三年之后');
    expect(hubText(waiting)).not.toMatch(/今宵|今夜/);
  });

  it('纪事与洞府正文不写阿拉伯数字；旧存档的纪事读档时一并换成汉字', () => {
    const s: GameState = {
      ...met(stateForScene(base, 'act3', 'act3_hub'), 'su_zhiwei'),
      might: 500,
      mind: 500,
      spiritStones: 9000,
      cultivation: { methodId: 'qingyun_sword', stage: 1 },
    };
    const results = [
      ...(['short', 'medium', 'long'] as const).map((id) => performCaveRetreat(s, id)),
      performCaveMinorBreakthrough(s, CONTENT_REGISTRY),
      performCaveAdvanceMethod(s, CONTENT_REGISTRY),
      ...getCaveAlchemyStatuses(s, CONTENT_REGISTRY).map((r) =>
        performCaveAlchemy(s, r.recipe.id, CONTENT_REGISTRY)
      ),
    ].filter((r) => r.ok);
    expect(results.length).toBeGreaterThanOrEqual(5);
    for (const r of results) {
      expect(r.paragraphs.join(''), r.title).not.toMatch(/\d/);
      expect(r.state.historyLog.at(-1)?.summary, r.title).not.toMatch(/\d/);
    }

    const noted = applyEffect(
      s,
      { companionUpdates: { su_zhiwei: { chronicle: '共饮一盏桂花茶。' } } },
      CONTENT_REGISTRY
    ).state;
    expect(noted.companions.su_zhiwei.chronicle.at(-1)).toBe(
      `长明${toChineseYearNumber(noted.year)}年 · 共饮一盏桂花茶。`
    );
    const old = met(s, 'su_zhiwei', { chronicle: ['长明3012年 · 初识杏林。', '长明3040年 · 共饮一盏桂花茶。'] });
    const loaded = validateAndNormalizeState(JSON.parse(JSON.stringify(old)), CONTENT_REGISTRY)!;
    expect(loaded.companions.su_zhiwei.chronicle).toEqual([
      '长明三千零一十二年 · 初识杏林。',
      '长明三千零四十年 · 共饮一盏桂花茶。',
    ]);
  });

  it('未见过的结局不提前报名字；行文不用「枢纽」指代居所', () => {
    const names = Object.values(CONTENT_REGISTRY.endings).map((e) => `【${e.title}】`);
    for (const ember of Object.values(PAST_LIFE_EMBERS)) {
      for (const n of names) expect(ember.unlockHint, ember.name).not.toContain(n);
    }
    for (const choice of scenes.act5_arc_final_eve.choices) {
      const s = stateForScene(base, 'act5', 'act5_arc_final_eve');
      for (const n of names) expect(text(choice.subtext, s), choice.id).not.toContain(n);
    }
    // 坊市、星阵本就是枢纽；旧档提示说的是场景节点，这几处照旧
    const kept = ['消息与货殖枢纽', '归航星阵的枢纽', '接回本卷枢纽'];
    const stray = extractAllLiterals()
      .filter((l) => l.text.includes('枢纽') && !kept.some((k) => l.text.includes(k)))
      .map((l) => `${l.relPath}:${l.line} ${l.text.slice(0, 40)}`);
    expect(stray).toEqual([]);
  });

  it('双星通长明：道侣排在同伴之后，读来只有一位道侣', () => {
    const ids: CompanionId[] = ['shen_qingshuang', 'xie_wujiu', 'cang_ming'];
    for (const partner of ids) {
      let s: GameState = {
        ...stateForScene(base, 'act6', 'act6_final_choice'),
        tags: [...base.tags, 'cangming_reborn'],
        daoPartnerId: partner,
      };
      for (const id of ids) {
        s = met(s, id, {
          affection: 90,
          stance: 'bonded',
          stage: 4,
          bondType: id === partner ? 'dao_partner' : 'none',
        });
      }
      const lines = CONTENT_REGISTRY.endings.ending_sever_sky_bonded.epilogue(s).join('\n');
      const name = CONTENT_REGISTRY.companions[partner].name;
      expect(lines, partner).toContain(`、道侣${name}合力`);
      expect(lines, partner).not.toContain(`道侣${name}、`);
    }
  });

  it('秘闻进度、奇物用途与药棚所得，都照实际情形说', () => {
    const clueLine = (n: number) =>
      hubText({
        ...stateForScene(base, 'act5', 'act5_hub'),
        truthClues: Array.from({ length: n }, (_, i) => `clue_${i}`),
      });
    expect(clueLine(6)).not.toContain('近乎拼全');
    expect(clueLine(11)).toContain('近乎拼全');

    const dew = CONTENT_REGISTRY.relics.longevity_dew;
    const alive = met(stateForScene(base, 'act2', 'act2_hub'), 'su_zhiwei');
    expect(getRelicUseHint(alive, dew)).toContain('苏知微');
    expect(getRelicUseHint(agedTo(alive, 90), dew)).not.toContain('苏知微');

    for (const [realm, crossed] of [['qi_mid', true], ['qi_peak', false]] as const) {
      for (const relics of [[], ['qingzhou_silver_needle']]) {
        const s: GameState = {
          ...met(stateForScene(base, 'act2', 'act2_arc_plague_1'), 'su_zhiwei'),
          realm,
          relics,
        };
        const { outcome } = play(s, 'plague1_help_labor');
        expect(/跨过/.test(outcome), `${realm}/${relics.length}`).toBe(crossed);
      }
    }
  });
});

describe('《长生烬》第四、五次试玩回归 · 道侣名分、登门见闻、决裂提示与终局归宿', () => {
  const scenes = CONTENT_REGISTRY.scenes;
  const base = createInitialState(makeProfile({ openingEventIds: [] }), CONTENT_REGISTRY);
  const ALL_IDS: CompanionId[] = ['shen_qingshuang', 'xie_wujiu', 'su_zhiwei', 'cang_ming'];

  const met = (
    s: GameState,
    id: CompanionId,
    patch: Partial<GameState['companions'][CompanionId]> = {}
  ): GameState => ({
    ...s,
    companions: {
      ...s.companions,
      [id]: { ...s.companions[id], met: true, affection: 60, stance: 'confidant', stage: 2, ...patch },
    },
  });
  const wed = (s: GameState, id: CompanionId): GameState => ({
    ...met(s, id, { affection: 90, stance: 'bonded', bondType: 'dao_partner', milestoneStage: 2 }),
    daoPartnerId: id,
  });
  const play = (s: GameState, sceneId: string, choiceId: string) => {
    const after = advanceChoice(
      { ...s, currentSceneId: sceneId },
      choiceId,
      CONTENT_REGISTRY,
      () => 0.99
    ).state;
    const committed = after.pendingTransition
      ? commitTransition(after, CONTENT_REGISTRY).state
      : after;
    return { after, committed, outcome: (after.pendingTransition?.paragraphs ?? []).join('\n') };
  };
  const prose = (s: GameState, sceneId: string): string =>
    resolveParagraphs(scenes[sceneId].paragraphs, s).join('\n');
  const openIds = (s: GameState, sceneId: string): string[] =>
    getResolvedChoices({ ...s, currentSceneId: sceneId }, scenes[sceneId], CONTENT_REGISTRY, false).map(
      (c) => c.id
    );

  it('苏知微的死讯已经说过，卷五开卷与回顾便不再说第二回；没说过的照旧交代', () => {
    for (const told of [false, true]) {
      const s: GameState = {
        ...met(stateForScene(base, 'act5', 'act5_opening'), 'su_zhiwei'),
        ageMonths: 219 * 12,
        year: 2996 + 219,
        flags: { ...base.flags, su_zhiwei_saved_longlife: true, su_passing_told: told },
      };
      expect(prose(s, 'act5_opening').includes('安然辞世'), `开卷/${told}`).toBe(!told);
      const echo = getActTransitionEcho(s, 'act5_opening', CONTENT_REGISTRY);
      expect((echo?.bullets ?? []).join('\n').includes('故人追思'), `回顾/${told}`).toBe(!told);
      const { committed } = play(s, 'act5_opening', 'act5_open_sword_resolve');
      const deaths = committed.companions.su_zhiwei.chronicle.filter((l) => l.includes('安然辞世'));
      expect(deaths.length, `纪事/${told}`).toBe(told ? 0 : 1);
      expect(isCompanionDeceased(committed, 'su_zhiwei')).toBe(true);
    }
  });

  it('已有此生唯一道侣，便不再有与苏知微共守白头的选项；道侣是她、无道侣或契约已断则照旧', () => {
    const cases = [
      ['act2', 'act2_arc_plague_2', 'plague2_stay_forever_ending', {}],
      ['act3', 'act3_arc_hearth_2', 'hearth2_stay_ending', { su_zhiwei_saved_longlife: true, hearth1_met_alive: true }],
    ] as const;
    for (const [act, sceneId, choiceId, flags] of cases) {
      const s: GameState = {
        ...met(stateForScene(base, act, sceneId), 'su_zhiwei'),
        flags: { ...base.flags, ...flags },
      };
      expect(openIds(s, sceneId), choiceId).toContain(choiceId);
      expect(openIds(wed(s, 'su_zhiwei'), sceneId), choiceId).toContain(choiceId);
      for (const id of ALL_IDS.filter((x) => x !== 'su_zhiwei')) {
        const ids = openIds(wed(s, id), sceneId);
        expect(ids, `${choiceId}/${id}`).not.toContain(choiceId);
        expect(ids.length, `${choiceId}/${id}`).toBeGreaterThan(0);
      }
      const broken = met(s, 'xie_wujiu', { stance: 'rival', affection: -20, bondType: 'none' });
      expect(openIds(broken, sceneId), `${choiceId}/反目`).toContain(choiceId);
    }
  });

  it('卷三、卷四开卷都提到道侣，且只多出道侣那几句；反目或辞世之后不提', () => {
    for (const [act, sceneId] of [['act3', 'act3_opening'], ['act4', 'act4_opening']] as const) {
      for (const id of ALL_IDS) {
        // 服过延寿露，卷四时她才还在世
        const s: GameState = {
          ...met(stateForScene(base, act, sceneId), id),
          flags: { ...base.flags, su_zhiwei_saved_longlife: true },
        };
        const friend = prose(s, sceneId);
        const partner = prose(wed(s, id), sceneId);
        expect(partner.length, `${sceneId}/${id}`).toBeGreaterThan(friend.length + 20);
        const foe = prose({ ...met(s, id, { stance: 'rival', affection: -20 }), daoPartnerId: id }, sceneId);
        expect(foe.length, `${sceneId}/${id}/反目`).toBeLessThanOrEqual(friend.length);
      }
      const late: GameState = { ...wed(stateForScene(base, act, sceneId), 'su_zhiwei'), ageMonths: 200 * 12, year: 3196 };
      expect(prose(late, sceneId), `${sceneId}/辞世`).not.toMatch(/阿芸代笔|夹袄|家书/);
    }
  });

  it('谢无咎成了道侣，商变、公契与登门的话便不再是对外人说的', () => {
    const cases = [
      ['act3', 'act3_arc_chamber_1', 'chamber1_team_xie', {}, /客套/],
      ['act3', 'act3_arc_chamber_2', 'chamber2_smash_ladder', { act3_chamber_step1: true, act3_chamber_mode: 'with_xie' }, /谢某|与君共持/],
      ['act4', 'act4_arc_world_war_2', 'war2_back_xie_coup', { act4_war_step1: true, act4_war_intel: 'xie' }, /谢某|淡然道/],
      ['act4', 'act4_arc_world_war_2', 'war2_broker_truce', { act4_war_step1: true, act4_war_intel: 'truce' }, /街头擦肩/],
    ] as const;
    for (const [act, sceneId, choiceId, flags, distant] of cases) {
      const s: GameState = {
        ...met(stateForScene(base, act, sceneId), 'xie_wujiu'),
        spiritStones: 2000,
        flags: { ...base.flags, ...flags },
      };
      expect(play(s, sceneId, choiceId).outcome, choiceId).toMatch(distant);
      const partner = play(wed(s, 'xie_wujiu'), sceneId, choiceId).outcome;
      expect(partner, choiceId).toContain('谢无咎');
      expect(partner, choiceId).not.toMatch(distant);
    }
    const visit = met(stateForScene(base, 'act3', 'visit_xie_wujiu'), 'xie_wujiu');
    const back = (s: GameState) =>
      getResolvedChoices(s, scenes.visit_xie_wujiu, CONTENT_REGISTRY, false).find((c) => c.id === 'v_xie_back')!.label;
    expect(back(visit)).toContain('寒暄');
    expect(back(wed(visit, 'xie_wujiu'))).not.toContain('寒暄');
  });

  it('背弃谢无咎：断契的话只在当回说；反目之后不再住他家的院子', () => {
    const cases = [
      ['act3', 'act3_arc_chamber_2', 'chamber2_ruthless_cut', '那道契', { act3_chamber_step1: true }],
      ['act4', 'act4_arc_world_war_2', 'war2_warlord_seize', '同你结契', { act4_war_step1: true }],
    ] as const;
    for (const [act, sceneId, choiceId, line, flags] of cases) {
      const s: GameState = {
        ...met(stateForScene(base, act, sceneId), 'xie_wujiu'),
        flags: { ...base.flags, ...flags },
      };
      expect(play(s, sceneId, choiceId).outcome, choiceId).not.toContain(line);
      const broke = play(wed(s, 'xie_wujiu'), sceneId, choiceId);
      expect(broke.outcome, choiceId).toContain(line);
      expect(broke.committed.daoPartnerId, choiceId).toBeUndefined();
      const longAgo: GameState = {
        ...met(s, 'xie_wujiu', { stance: 'rival', affection: -20 }),
        flags: { ...s.flags, former_dao_partner: 'xie_wujiu' },
      };
      expect(play(longAgo, sceneId, choiceId).outcome, `${choiceId}/旧怨`).not.toContain(line);
    }
    const homes: Array<[ActId, string, Partial<GameState>]> = [
      ['act2', 'act2_hub', { flags: { ...base.flags, act2_primary_route: 'darkmarket' } }],
      ['act3', 'act3_hub', { tags: [...base.tags, 'dark_market_broker'] }],
    ];
    for (const [act, hub, patch] of homes) {
      const s: GameState = { ...met(stateForScene(base, act, hub), 'xie_wujiu'), ...patch };
      expect(resolveTextValue(scenes[hub].location, s), hub).toContain('百宝');
      for (const stance of ['rival', 'estranged'] as const) {
        expect(resolveTextValue(scenes[hub].location, met(s, 'xie_wujiu', { stance })), hub).not.toContain('百宝');
      }
    }
  });

  it('立孤舟誓与孤舟启程，都认得道侣', () => {
    for (const id of ['shen_qingshuang', 'xie_wujiu'] as const) {
      const name = CONTENT_REGISTRY.companions[id].name;
      const eve = met(stateForScene(base, 'act5', 'act5_arc_eve'), id);
      const eveScene = Object.values(scenes).find((x) => x.choices.some((c) => c.id === 'eve_vow_solo'))!.id;
      expect(play(eve, eveScene, 'eve_vow_solo').outcome, id).toContain(`笑着送走${name}`);
      expect(play(wed(eve, id), eveScene, 'eve_vow_solo').outcome, id).toContain(`道侣${name}迟迟没有起身`);

      const gate: GameState = {
        ...met(stateForScene(base, 'act6', 'act6_final_choice'), id, { affection: 90, stance: 'bonded' }),
        might: 400,
        mind: 400,
        truthClues: ['clue_gate_weakness', 'a', 'b', 'c', 'd', 'e'],
        flags: { ...base.flags, act5_final_vow: 'solo' },
      };
      expect(play(gate, 'act6_final_choice', 'final_sever_sky_solo').outcome, id).not.toContain('道侣');
      expect(play(wed(gate, id), 'act6_final_choice', 'final_sever_sky_solo').outcome, id).toContain(`道侣${name}`);
    }
  });

  it('有丹宝、护法或大阵打底，第二劫压下来不标成险境；霸道煞法与带伤硬闯才是', () => {
    const gates = [
      ['act3', 'act3_golden_core_gate', ['core_orthodox_elixir', 'core_vein_array', 'core_cangming_soulwood']],
      ['act4', 'act4_nascent_gate', ['nascent_lotus', 'nascent_companion', 'nascent_wealth_array']],
      ['act5', 'act5_deity_breakthrough', ['deity_with_lotus', 'deity_with_companion', 'deity_with_stones_array']],
    ] as const;
    const starts = (sceneId: string): Array<[string, number]> => {
      const rich: GameState = {
        ...ALL_IDS.filter((id) => id !== 'su_zhiwei').reduce(
          (s, id) => met(s, id, { affection: 90, stance: 'bonded', bondType: 'sworn' }),
          stateForScene(base, scenes[sceneId].act, sceneId)
        ),
        might: 700,
        mind: 700,
        spiritStones: 9000,
        tags: [...base.tags, 'cangming_reborn', 'merchant_fame', 'sword_intent_seed'],
        relics: [
          ...base.relics,
          'golden_core_elixir',
          'spirit_vein_deed',
          'soul_nourishing_wood',
          'severing_sword_embryo',
          'nascent_lotus',
        ],
      };
      return getResolvedChoices(rich, scenes[sceneId], CONTENT_REGISTRY, false)
        .filter((c) => !c.locked)
        .flatMap((c): Array<[string, number]> => {
          const t = play(rich, sceneId, c.id).committed.tribulation;
          return t?.approach ? [[t.approach, t.stability]] : [];
        });
    };
    const seen = new Set<string>();
    for (const [, sceneId] of gates) {
      for (const [approach, stability] of starts(sceneId)) {
        const { tone } = getTribulationStabilityPhrase(stability);
        if (/bare|pure|demon/.test(approach)) continue;
        seen.add(approach);
        expect(tone, `${sceneId}/${approach}/${stability}`).not.toBe('danger');
      }
    }
    expect([...seen].sort()).toEqual([
      'cangming_sword_core',
      'companion',
      'companion_guard',
      'lotus',
      'orthodox_elixir',
      'stones_array',
      'vein_array',
      'wealth_array',
    ]);
    // 带伤硬闯与玄渊煞法压过之后，仍要如实示警
    for (const stability of [34 - 28, 34 - 24, 32 - 20, 48 - 24, 46 - 20]) {
      expect(getTribulationStabilityPhrase(stability).tone, String(stability)).toBe('danger');
    }
  });

  it('孤舟渡沧溟：双向星路既已点亮，终局便不再写成等候灵潮', () => {
    const s = stateForScene(base, 'act6', 'act6_final_choice');
    const lines = CONTENT_REGISTRY.endings.ending_sever_sky_solo.epilogue(s).join('\n');
    expect(lines).not.toMatch(/静候灵潮|灵潮盛起之日|期盼着/);
    expect(lines).toContain('归航星路');
  });

  it('坊市风声不自相矛盾；初念、初见、旧友与阵盘都照实情写', () => {
    const market = (flags: GameState['flags']): string =>
      recalculateMarketPulse({
        ...stateForScene(base, 'act2', 'act2_hub'),
        flags: { ...base.flags, ...flags },
      }).rumorText;
    const both = market({ arc_plague_active: true, arc_blood_pill_active: true });
    expect(both).toContain('一药难求');
    expect(both).not.toContain('反被冷落');
    expect(market({ arc_blood_pill_active: true })).toContain('反被冷落');

    const stray = extractAllLiterals().filter((l) => /掌财(借势|立信)/.test(l.text));
    expect(stray).toEqual([]);

    const clinic = { ...stateForScene(base, 'act2', 'act2_arc_plague_1'), spiritStones: 300 };
    expect(play(clinic, 'act2_arc_plague_1', 'plague1_fund_clinic').outcome).not.toContain('依旧年轻如昔');
    expect(
      play(met(clinic, 'su_zhiwei'), 'act2_arc_plague_1', 'plague1_fund_clinic').outcome
    ).toContain('依旧年轻如昔');

    const threat = scenes.act2_arc_blood_2.choices.find((c) => c.id === 'blood2_blackmail_chamber')!;
    const act2 = stateForScene(base, 'act2', 'act2_hub');
    expect(resolveTextValue(threat.bridgeNote, act2)).not.toContain('正道故人');
    expect(resolveTextValue(threat.bridgeNote, met(act2, 'shen_qingshuang'))).toContain('正道故人');

    const tea = stateForScene(base, 'act1', 'act1_crossroads_incident');
    expect(play(tea, 'act1_crossroads_incident', 'cover_for_darkmarket').outcome).toContain('购阵盘');
    const owned = { ...tea, relics: [...tea.relics, 'broken_gathering_array'] };
    expect(play(owned, 'act1_crossroads_incident', 'cover_for_darkmarket').outcome).not.toContain('购阵盘');
  });

  const wedJade = (s: GameState): GameState => wed(s, 'cang_ming');
  const wedReborn = (s: GameState): GameState => ({
    ...wed(s, 'cang_ming'),
    tags: [...s.tags, 'cangming_reborn'],
  });
  const vowed = (s: GameState, vow: string): GameState => ({
    ...s,
    flags: { ...s.flags, act5_final_vow: vow },
  });

  it('七个终局都认得道侣：四人结为道侣后的归宿，与寻常至交各不相同', () => {
    const finals = [
      'ending_sever_sky_bonded',
      'ending_sever_sky_solo',
      'ending_mortal_new_era',
      'ending_gilded_realm',
      'ending_demonic_devour',
      'ending_earth_immortal',
      'ending_false_ascension',
    ];
    const fate = (s: GameState, id: string): string =>
      CONTENT_REGISTRY.endings[id].epilogue(s).find((l) => l.startsWith('【故人归宿】')) ?? '';
    const act6 = stateForScene(base, 'act6', 'act6_final_choice');
    const cases: Array<[string, CompanionId, Partial<GameState>]> = [
      ['沈清霜', 'shen_qingshuang', {}],
      ['谢无咎', 'xie_wujiu', {}],
      ['苏知微/长生', 'su_zhiwei', { flags: { ...base.flags, su_zhiwei_immortal_dao: true } }],
      ['苍溟/真身', 'cang_ming', { tags: [...base.tags, 'cangming_reborn'] }],
      ['苍溟/断玉', 'cang_ming', {}],
    ];
    for (const [label, cid, patch] of cases) {
      const s: GameState = { ...act6, ...patch };
      const friend = met(s, cid, { affection: 90, stance: 'bonded', bondType: 'sworn' });
      for (const id of finals) {
        // 只有断玉同行的双星终局，他的归宿写在正文里
        const jadeOnly = label === '苍溟/断玉' && id === 'ending_sever_sky_bonded';
        const read = (x: GameState) =>
          jadeOnly ? CONTENT_REGISTRY.endings[id].epilogue(x).join('\n') : fate(x, id);
        expect(read(wed(s, cid)).length, `${label}/${id}`).toBeGreaterThan(20);
        expect(read(wed(s, cid)), `${label}/${id}`).not.toBe(read(friend));
      }
    }
    const throne = fate(wedReborn(act6), 'ending_demonic_devour');
    expect(throne).not.toMatch(/一亩三分地|大笑着御剑远游/);
    const solo: GameState = { ...act6, flags: { ...base.flags, su_zhiwei_immortal_dao: true } };
    expect(fate(met(solo, 'su_zhiwei', { affection: 90 }), 'ending_sever_sky_solo')).not.toContain('他日双向星路重通');
  });

  it('卷五雪夜到卷六开门：道侣就在身边，不写成登门的客人，也不写成知己', () => {
    const eve = 'act5_arc_final_eve';
    const guest = /叩门声|按前日约好的时辰|坐到火盆对面|替众人续上/;
    const cases: Array<[CompanionId, Partial<GameState>]> = [
      ['shen_qingshuang', {}],
      ['xie_wujiu', {}],
      ['cang_ming', { tags: [...base.tags, 'cangming_reborn'] }],
      ['su_zhiwei', { flags: { ...base.flags, su_zhiwei_immortal_dao: true } }],
    ];
    for (const [id, patch] of cases) {
      const name = CONTENT_REGISTRY.companions[id].name;
      const s: GameState = { ...stateForScene(base, 'act5', eve), ...patch };
      expect(prose(met(s, id), eve), id).toMatch(guest);
      expect(prose(wed(s, id), eve), id).toContain(name);
      expect(prose(wed(s, id), eve), id).not.toMatch(guest);

      const label = (x: GameState) =>
        getResolvedChoices(x, scenes[eve], CONTENT_REGISTRY, false).find((c) => c.id === 'eve_vow_bonded')!.label;
      expect(label(met(s, id)), id).toContain('与知己立誓');
      expect(label(wed(s, id)), id).toContain(`道侣${name}`);
      expect(play(wed(s, id), eve, 'eve_vow_bonded').outcome, id).not.toContain('会师');

      const gate: GameState = {
        ...stateForScene(base, 'act6', 'act6_final_choice'),
        ...patch,
        truthClues: ['clue_gate_weakness', 'a', 'b', 'c', 'd', 'e'],
      };
      const opened = play(vowed(wed(gate, id), 'bonded'), 'act6_final_choice', 'final_sever_sky_bonded').outcome;
      expect(opened, id).toContain(`道侣${name}相视而笑`);
    }
    const jade = stateForScene(base, 'act5', eve);
    expect(prose(wedJade(jade), eve)).not.toBe(prose(met(jade, 'cang_ming', { affection: 90, stance: 'bonded' }), eve));
  });

  it('雪夜了断的是旧怨：身边还有人时，不说再无牵绊、断尽牵挂', () => {
    const eve = 'act5_arc_final_eve';
    const severedRe = /再无半分牵绊|断尽牵挂|断尽前尘|最后一丝余念/;
    const foe = met(stateForScene(base, 'act5', eve), 'shen_qingshuang', { stance: 'estranged', affection: -60 });
    const tell = (s: GameState): string => {
      const { outcome, committed } = play(s, eve, 'eve_confront_rival');
      const echo = getActTransitionEcho(
        { ...committed, act: 'act6', currentSceneId: 'act6_sky_gate' },
        'act6_sky_gate',
        CONTENT_REGISTRY
      );
      return [outcome, committed.lastBridgeNote ?? '', ...committed.historyLog.map((l) => l.summary), ...(echo?.bullets ?? [])].join('\n');
    };
    expect(tell(foe)).toMatch(/再无半分牵绊/);
    expect(tell(foe)).toMatch(/断尽牵挂/);
    for (const s of [
      wedReborn(foe),
      wedJade(foe),
      wed(foe, 'xie_wujiu'),
      met(foe, 'xie_wujiu'),
      met(foe, 'su_zhiwei'),
    ]) {
      expect(tell(s)).not.toMatch(severedRe);
      expect(tell(s)).toContain('草庐窗上还亮着灯');
    }
  });

  it('登门见面，认得自己下的帖子，也记得刚听说的变故', () => {
    const xie = 'visit_xie_wujiu';
    const act1 = stateForScene(base, 'act1', xie);
    expect(prose(act1, xie)).toContain('面生得很');
    const invited = prose({ ...act1, flags: { ...base.flags, xie_invited_player: true } }, xie);
    expect(invited).toContain('拜帖');
    expect(invited).not.toContain('面生得很');

    const miss = (s: GameState, thread: string): GameState => ({
      ...s,
      flags: { ...s.flags, [`missed_${thread}`]: true },
    });
    const su = 'visit_su_zhiwei';
    const act2 = stateForScene(base, 'act2', su);
    expect(prose(act2, su)).not.toContain('病容');
    expect(prose(miss(act2, 'thread_qingzhou_plague'), su)).toContain('病容');

    const cases: Array<[ActId, string, CompanionId, string, RegExp]> = [
      ['act3', xie, 'xie_wujiu', 'thread_act3_chamber', /矿权丢了/],
      ['act4', xie, 'xie_wujiu', 'thread_act4_war', /谁也没落着好/],
      ['act3', 'visit_shen_qingshuang', 'shen_qingshuang', 'thread_act3_sect', /禁阁/],
    ];
    for (const [act, sceneId, id, thread, news] of cases) {
      for (const s of [met(stateForScene(base, act, sceneId), id), wed(stateForScene(base, act, sceneId), id)]) {
        expect(prose(s, sceneId), thread).not.toMatch(news);
        expect(prose(miss(s, thread), sceneId), thread).toMatch(news);
      }
    }
  });

  it('决裂只报一回：当回说破，往后只说旧怨更深', () => {
    const hit = (s: GameState, stance?: 'rival' | 'estranged'): string[] =>
      applyEffect(
        { ...s, recentNotices: [] },
        { companionUpdates: { shen_qingshuang: { affectionDelta: -12, setStance: stance } } },
        CONTENT_REGISTRY
      ).state.recentNotices;
    const friend = met(stateForScene(base, 'act4', 'act4_hub'), 'shen_qingshuang');
    const foe = met(friend, 'shen_qingshuang', { stance: 'estranged', affection: -50 });
    const rival = met(friend, 'shen_qingshuang', { stance: 'rival', affection: -20 });
    expect(hit(friend).join()).toContain('心生芥蒂');
    expect(hit(friend, 'estranged').join()).toContain('就此决裂');
    expect(hit(rival, 'estranged').join()).toContain('就此决裂');
    expect(hit(friend, 'rival').join()).toContain('道途相左');
    for (const lines of [hit(foe), hit(foe, 'estranged'), hit(rival), hit(rival, 'rival')]) {
      expect(lines.join()).toContain('旧怨更深');
      expect(lines.join()).not.toMatch(/心生芥蒂|决裂/);
    }
    const subtext = (s: GameState, sceneId: string, choiceId: string): string =>
      getResolvedChoices(s, scenes[sceneId], CONTENT_REGISTRY, false).find((c) => c.id === choiceId)!.subtext ?? '';
    expect(subtext(friend, 'act4_arc_zhantian_2', 'zt2_seize_hegemony')).toContain('彻底决裂');
    expect(subtext(foe, 'act4_arc_zhantian_2', 'zt2_seize_hegemony')).not.toContain('彻底决裂');
    const looter = stateForScene(base, 'act3', 'act3_arc_chamber_2');
    const xieFoe = met(looter, 'xie_wujiu', { stance: 'rival', affection: -40 });
    expect(subtext(met(looter, 'xie_wujiu'), 'act3_arc_chamber_2', 'chamber2_ruthless_cut')).toContain('彻底反目');
    expect(subtext(xieFoe, 'act3_arc_chamber_2', 'chamber2_ruthless_cut')).not.toMatch(/彻底反目|苏知微/);
    expect(play(xieFoe, 'act3_arc_chamber_2', 'chamber2_ruthless_cut').committed.lastBridgeNote).not.toContain('彻底反目');
  });

  it('境界、年月、旧物与行情，都照实情写', () => {
    for (const [realm, rose] of [['qi_mid', true], ['qi_peak', false]] as const) {
      const s: GameState = { ...stateForScene(base, 'act2', 'act2_arc_sword_1'), realm };
      for (const id of ['sword1_ally_shen', 'sword1_clash_shen']) {
        const { outcome, committed } = play(s, 'act2_arc_sword_1', id);
        expect(committed.realm !== realm, `${id}/${realm}`).toBe(rose);
        expect(/冲破一重炼气瓶颈|境界顺势再进一层/.test(outcome), `${id}/${realm}`).toBe(rose);
      }
    }

    const literals = extractAllLiterals().map((l) => l.text).join('\n');
    // 巡游动辄十余载，星河早已挂了多年；化神稳境也须数十载
    expect(literals).not.toMatch(/彩河挂了大半年|踏入化神境不过半月|玄渊煞雷金丹/);
    // 断下的半截衣袖当年已坠入深渊，不能再拿出来
    expect(literals).not.toMatch(/半截[^。]{0,16}旧素袖/);

    const dew = CONTENT_REGISTRY.relics.longevity_dew;
    const stranger = stateForScene(base, 'act2', 'act2_hub');
    expect(getRelicUseHint(stranger, dew)).toContain('护命');
    for (const relic of [dew, CONTENT_REGISTRY.relics.star_qingnang_pill]) {
      expect(getRelicUseHint(stranger, relic)).not.toContain('苏知微');
      expect(getRelicUseHint({ ...stranger, ageMonths: 240 * 12 }, relic)).not.toMatch(/苏知微|相赠|或许用得上/);
    }

    const tip = (flags: GameState['flags']): string =>
      recalculateMarketPulse({
        ...met(stateForScene(base, 'act2', 'act2_hub'), 'xie_wujiu'),
        flags: { ...base.flags, xie_market_tip: true, ...flags },
      }).rumorText;
    expect(tip({})).toContain('趁贱囤货');
    const tights: Array<GameState['flags']> = [{ arc_plague_active: true }, { blood_pill_exposed: true }];
    for (const tight of tights) {
      expect(tip(tight)).toContain('百宝斋私信');
      expect(tip(tight)).not.toContain('趁贱囤货');
    }
  });
});
