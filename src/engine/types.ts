export type Season = '春' | '夏' | '秋' | '冬';
export type ActId = 'act1' | 'act2' | 'act3' | 'act4' | 'act5' | 'act6';
export type Gender = 'male' | 'female' | 'other';

export type RealmId =
  | 'mortal'
  | 'qi_early'
  | 'qi_mid'
  | 'qi_late'
  | 'qi_peak'
  | 'foundation_early'
  | 'foundation_mid'
  | 'foundation_late'
  | 'foundation_peak'
  | 'golden_core_early'
  | 'golden_core_mid'
  | 'golden_core_late'
  | 'golden_core_peak'
  | 'nascent_soul_early'
  | 'nascent_soul_mid'
  | 'nascent_soul_late'
  | 'nascent_soul_peak'
  | 'deity_transform';

export type CultivationMethodId =
  | 'qingyun_sword'
  | 'qingnang_breath'
  | 'baibao_vein'
  | 'changming_star'
  | 'ancient_hide';

export type EmberId =
  | 'ember_star_sword'
  | 'ember_merchant_ledger'
  | 'ember_apricot_hearth'
  | 'ember_star_chart'
  | 'ember_ancient_jade'
  | 'ember_hidden_years';

export type TribulationGateId =
  | 'foundation'
  | 'golden_core'
  | 'nascent_soul'
  | 'deity_transform';

export type TribulationGrade =
  | 'flawless'
  | 'steady'
  | 'scarred'
  | 'retreated';

/** 第二劫的劫象：势头过旺、根基有隙、旧念反噬 */
export type TribulationOmen = 'blaze' | 'crack' | 'echo';

export interface CultivationState {
  /** 创角择定的终身本命功法；旧 v1/v2 存档迁移时暂为空，可在洞府一次性补选锁定 */
  methodId?: CultivationMethodId;
  /** 功法参悟重数（1..4，对应炼气/筑基/金丹/元婴） */
  stage: number;
  /** 是否为旧存档待在洞府一次性补选本命功法 */
  legacyPendingPick?: boolean;
}

export interface TribulationState {
  gate: TribulationGateId;
  step: number;
  totalSteps: number;
  stability: number;
  approach?: string;
  /** 开劫时由此世经历定下的第二劫劫象 */
  omen?: TribulationOmen;
  notes: string[];
}

export interface CaveState {
  /** 洞府静室累计闭关次数 */
  retreatCount: number;
  /** 洞府累计闭关耗时（月） */
  totalRetreatMonths: number;
  /** 青铜丹炉累计成丹炉数 */
  alchemyCount: number;
  /** 蕴灵石台奇物温养阶次（0~3） */
  relicNurtures: Record<string, number>;
}

export type CompanionId =
  | 'shen_qingshuang'
  | 'xie_wujiu'
  | 'su_zhiwei'
  | 'cang_ming';

export type CompanionStance =
  | 'unmet'
  | 'stranger'
  | 'rival'
  | 'confidant'
  | 'bonded'
  | 'estranged';

export type CompanionBondType = 'none' | 'sworn' | 'dao_partner';

export interface CompanionLetter {
  id: string;
  year: number;
  title: string;
  body: string;
}

export type MarketCategory = 'elixir' | 'artifact' | 'curio';

export interface PlayerProfile {
  name: string;
  gender: Gender;
  honorific: string;
  originId: string;
  openingEventIds: string[];
  daoHeartId: string;
  cultivationMethodId?: CultivationMethodId;
  pastLifeEmberId?: EmberId;
}

export interface CompanionRuntimeState {
  met: boolean;
  metAtAgeMonths?: number;
  lastSeenAgeMonths?: number;
  affection: number;
  stance: CompanionStance;
  /** 叙事阶段留痕（仅写不参与分支门控，门控统一以 stance / affection / flags / bondType 为准） */
  stage: number;
  chronicle: string[];
  /** 是否已故（如苏知微辞世） */
  deceased?: boolean;
  deceasedYear?: number;
  /** 高阶关系定性：无 / 生死挚交 / 唯一结契道侣 */
  bondType?: CompanionBondType;
  /** 里程碑阶段：0=未启心结，1=已完成知交深谈，2=已完成结契（道侣或生死挚交） */
  milestoneStage?: number;
  /** 仙缘尺素来信 */
  letters?: CompanionLetter[];
}

export interface MarketHolding {
  qty: number;
  avgCost: number;
}

export interface MarketState {
  elixirIndex: number;
  artifactIndex: number;
  curioIndex: number;
  holdings: Record<string, MarketHolding>;
  rumorText: string;
}

export interface HistoryEntry {
  year: number;
  season: Season;
  ageYears: number;
  title: string;
  summary: string;
}

export interface PendingTransition {
  chosenLabel: string;
  originParagraphs: string[];
  paragraphs: string[];
  continueLabel: string;
  nextSceneId: string;
  notices: string[];
}

export interface GameState {
  schemaVersion: number;
  runId: string;
  profile: PlayerProfile;
  year: number;
  seasonIndex: number; // 0..3 -> 春夏秋冬
  ageMonths: number;
  lifespanYears: number;
  lifespanBonus: number;
  realm: RealmId;
  might: number;
  mind: number;
  renown: number;
  alignment: {
    righteous: number; // 正道(+) vs 魔煞(-)
    worldly: number;   // 入世(+) vs 出世(-)
  };
  tags: string[];
  flags: Record<string, boolean | number | string>;
  truthClues: string[];
  spiritStones: number;
  relics: string[];
  market: MarketState;
  cave: CaveState;
  /** 终身本命功法与参悟重数 */
  cultivation?: CultivationState;
  /** 当前所处多阶段渡劫破境状态（非渡劫时为 undefined） */
  tribulation?: TribulationState;
  /** 本世各大破境渡劫评定品阶（用于终局编年轴与越阶底蕴） */
  breakthroughGrades?: Partial<Record<TribulationGateId, TribulationGrade>>;
  companions: Record<CompanionId, CompanionRuntimeState>;
  /** 唯一结契道侣 ID（全世至多一位） */
  daoPartnerId?: CompanionId;
  /** 各幕已投入的重大大势主线 ID（每幕天时席位上限 2 条） */
  actMajorArcs?: Record<string, string[]>;
  act: ActId;
  actBeat: number;
  totalActions: number;
  actionUses: Record<string, number>;
  actionLastTurn: Record<string, number>;
  activeThreads: string[];
  completedThreads: string[];
  completedScenes: string[];
  seenRandomEvents: string[];
  currentSceneId: string;
  pendingReturnSceneId?: string;
  pendingTransition?: PendingTransition;
  lastBridgeNote?: string;
  /** 上次离开枢纽时的完整正文，再访时据此只展示有变化的段落 */
  hubSeen?: { sceneId: string; lines: string[] };
  recentNotices: string[];
  historyLog: HistoryEntry[];
  endingId?: string;
}

export interface CompanionUpdate {
  meet?: boolean;
  affectionDelta?: number;
  setStance?: CompanionStance;
  stageDelta?: number;
  setStage?: number;
  chronicle?: string;
  chronicleAtStartYear?: boolean;
  markSeen?: boolean;
  markDeceased?: boolean;
  setBondType?: CompanionBondType;
  setMilestoneStage?: number;
  addLetter?: { id: string; title: string; body: string };
  silentNotice?: boolean;
}

export interface ChoiceEffect {
  timeMonths?: number;
  spiritStones?: number;
  might?: number;
  mind?: number;
  renown?: number;
  righteous?: number;
  worldly?: number;
  lifespanBonus?: number;
  setRealm?: RealmId;
  setAct?: ActId;
  beatDelta?: number;
  addTags?: string[];
  removeTags?: string[];
  addRelics?: string[];
  removeRelics?: string[];
  grantMarketGoods?: Array<{ goodId: string; qty: number; unitCost: number }>;
  addTruthClues?: string[];
  setFlags?: Record<string, boolean | number | string>;
  activateThreads?: string[];
  completeThreads?: string[];
  /** 占用本幕天时大势席位（每幕上限 2 席，占满后未介入大势自行演进） */
  commitMajorArc?: { act: ActId; threadId: string };
  setDaoPartnerId?: CompanionId;
  companionUpdates?: Partial<Record<CompanionId, CompanionUpdate>>;
  notice?: string | string[];
  logSummary?: string;
  setReturnSceneId?: string;
  /** 记录本幕行动次数与冷却，用于防止行迹谋划台无限刷取 */
  trackActionKey?: string;
  /** 多阶段渡劫状态更新（置 null 清空当前渡劫态） */
  tribulationUpdate?:
    | null
    | {
        start?: {
          gate: TribulationGateId;
          totalSteps: number;
          initialStability: number;
          approach?: string;
          note?: string;
        };
        advanceStep?: number;
        stabilityDelta?: number;
        note?: string;
        recordGrade?: { gate: TribulationGateId; grade: TribulationGrade };
        clearAfterRecord?: boolean;
      };
}

export interface ChoiceRequirement {
  minSpiritStones?: number;
  hasRelic?: string;
  hasTag?: string;
  minMight?: number;
  minMind?: number;
  minRenown?: number;
  maxUsesInAct?: { key: string; max: number; reason?: string };
  cooldownTurns?: { key: string; turns: number; reason?: string };
  custom?: (state: GameState) => { ok: boolean; reason?: string };
  lockReason?: string;
}

export type ChoiceCategory =
  | 'story'
  | 'plan'
  | 'companion'
  | 'market'
  | 'breakthrough';

export interface ChoiceDefinition {
  id: string;
  category?: ChoiceCategory;
  label: string | ((state: GameState) => string);
  subtext?: string | ((state: GameState) => string);
  /** 闭关模式（推演关闭）下替代 subtext 的说明：不露属性门槛与当前数值，只给定性提示 */
  blindSubtext?: string | ((state: GameState) => string);
  insightTags?: string[] | ((state: GameState) => string[]);
  visible?: (state: GameState) => boolean;
  requirement?: ChoiceRequirement;
  effect?: ChoiceEffect | ((state: GameState) => ChoiceEffect);
  /** 做出选择后，在当前页面下方续写的专属剧情演绎与过渡段落 */
  outcome?: ParagraphBlock[];
  /** 演绎完毕后，翻页进入下一场景的按钮文字 */
  outcomeContinueLabel?: string | ((stateAfterEffect: GameState) => string);
  /** 进入下一场景（尤其是返回枢纽时）可回响的一句承接余韵 */
  bridgeNote?: string | ((stateAfterEffect: GameState) => string);
  next: string | ((stateAfterEffect: GameState) => string);
}

export type ParagraphBlock =
  | string
  | ((state: GameState) => string | string[] | null)
  | {
      when: (state: GameState) => boolean;
      text: string | string[] | ((state: GameState) => string | string[]);
      /** 再访同一场景时改用的简短文本；空串表示再访时略去本段 */
      again?: string | ((state: GameState) => string);
    };

export interface MarketSceneConfig {
  venueName: string;
  venueDesc: string;
  goodsIds: string[];
  relicOffers: Array<{
    relicId: string;
    basePrice: number;
    category: MarketCategory;
    when?: (state: GameState) => boolean;
  }>;
}

export interface SceneDefinition {
  id: string;
  act: ActId;
  title: string;
  subtitle?: string | ((state: GameState) => string);
  location: string | ((state: GameState) => string);
  checkpoint?: boolean;
  checkpointLabel?: string;
  isHub?: boolean;
  isRandomEvent?: boolean;
  isEndingTrigger?: string;
  market?: MarketSceneConfig;
  /** 若为多阶段渡劫破境场景，声明所属大关与阶段元信息，供 ReaderView 渲染扁平进程条 */
  tribulationStage?: {
    gate: TribulationGateId;
    step: number;
    totalSteps: number;
    stageLabel: string;
  };
  paragraphs: ParagraphBlock[];
  choices: ChoiceDefinition[];
}

export interface RandomEventDefinition {
  sceneId: string;
  act: ActId;
  weight: number | ((state: GameState) => number);
  once?: boolean;
  when?: (state: GameState) => boolean;
}

export interface RealmDefinition {
  id: RealmId;
  name: string;
  shortName: string;
  lifespanYears: number;
  order: number;
  desc: string;
}

export interface TagDefinition {
  id: string;
  name: string;
  category: 'origin' | 'destiny' | 'karma' | 'dao';
  desc: string;
}

export interface RelicDefinition {
  id: string;
  name: string;
  rarity: '凡珍' | '灵宝' | '秘藏';
  desc: string;
  storyUseHint: string;
}

export interface MarketGoodDefinition {
  id: string;
  name: string;
  category: MarketCategory;
  basePrice: number;
  desc: string;
}

export type TruthClueStage = 'anomaly' | 'verification' | 'testimony' | 'synthesis';

export interface TruthClueDefinition {
  id: string;
  title: string;
  act: ActId;
  stage?: TruthClueStage;
  sourceLabel: string;
  excerpt: string;
}

export interface CompanionDefinition {
  id: CompanionId;
  name: string;
  title: string | ((state: GameState) => string);
  genderLabel: '女' | '男';
  faction: string;
  encounterHint: string;
  bio: string | ((state: GameState) => string);
  truthPieceTitle: string;
}

export interface OriginDefinition {
  id: string;
  name: string;
  epithet: string;
  desc: string;
  startSceneId: string;
  initialStones: number;
  initialMight: number;
  initialMind: number;
  initialRenown: number;
  initialRighteous: number;
  initialWorldly: number;
  initialTags: string[];
  initialRelics?: string[];
  initialFlags?: Record<string, boolean | number | string>;
}

export interface OpeningEventDefinition {
  id: string;
  name: string;
  tagline: string;
  desc: string;
  effect: ChoiceEffect;
}

export interface DaoHeartDefinition {
  id: string;
  name: string;
  motto: string;
  desc: string;
  effect: ChoiceEffect;
}

export interface EndingDefinition {
  id: string;
  title: string;
  subtitle: string;
  tier: '陨落' | '红尘' | '商道' | '承前启后' | '飞升' | '真结局' | '魔道' | '隐世';
  poem: string;
  epilogue: (state: GameState) => string[];
}

export interface ContentRegistry {
  realms: Record<RealmId, RealmDefinition>;
  tags: Record<string, TagDefinition>;
  relics: Record<string, RelicDefinition>;
  marketGoods: Record<string, MarketGoodDefinition>;
  truthClues: Record<string, TruthClueDefinition>;
  companions: Record<CompanionId, CompanionDefinition>;
  origins: OriginDefinition[];
  openingEvents: OpeningEventDefinition[];
  daoHearts: DaoHeartDefinition[];
  scenes: Record<string, SceneDefinition>;
  randomEvents: RandomEventDefinition[];
  endings: Record<string, EndingDefinition>;
}

export interface SaveRecord {
  id: string;
  kind: 'auto' | 'manual';
  label: string;
  savedAt: number;
  summary: string;
  state: GameState;
}

export interface MetaArchive {
  schemaVersion: number;
  totalRuns: number;
  unlockedEndings: string[];
  unlockedTruthClues: string[];
  seenRelics: string[];
  seenTags: string[];
  companionBestStance: Partial<Record<CompanionId, CompanionStance>>;
  metCompanions: CompanionId[];
}

export interface ResolvedChoice {
  id: string;
  category?: ChoiceCategory;
  label: string;
  subtext?: string;
  insightTags?: string[];
  locked: boolean;
  lockReason?: string;
}
