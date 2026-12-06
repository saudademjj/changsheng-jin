import React, { useState } from 'react';
import { ContentRegistry, GameState } from '../engine/types';
import { formatTimeSpan } from '../engine/time';
import {
  CaveActionResult,
  getCaveAlchemyStatuses,
  getCaveClosedReason,
  getCaveRelicNurtureStatuses,
  getCaveRetreatOptions,
  getMethodAdvancementPlan,
  getMinorBreakthroughPlan,
  isCaveClosed,
  performCaveAdvanceMethod,
  performCaveAlchemy,
  performCaveMinorBreakthrough,
  performCaveNurtureRelic,
  performCavePickLegacyMethod,
  performCaveRetreat,
} from '../engine/cave';
import {
  CULTIVATION_METHOD_LIST,
  getCultivationMethodDef,
  getMethodStage,
} from '../engine/cultivation';
import { isAtMajorRealmPeak } from '../engine/systems';
import { formatLockReasonForMode } from '../engine/template';
import { AppIcon } from './Icon';

interface CavePanelProps {
  state: GameState;
  registry: ContentRegistry;
  tianjiInsight: boolean;
  onUpdateState: (next: GameState) => void;
}

type CaveSubTab = 'meditate' | 'alchemy' | 'nurture';

export const CavePanel: React.FC<CavePanelProps> = ({
  state,
  registry,
  tianjiInsight,
  onUpdateState,
}) => {
  const [subTab, setSubTab] = useState<CaveSubTab>('meditate');
  const [lastOutcome, setLastOutcome] = useState<CaveActionResult | null>(null);

  const closed = isCaveClosed(state);
  const realmDef = registry.realms[state.realm];
  const minorPlan = getMinorBreakthroughPlan(state, registry);
  const methodDef = getCultivationMethodDef(state);
  const methodStage = getMethodStage(state);
  const methodPlan = getMethodAdvancementPlan(state, registry);
  const needsLegacyMethodPick = Boolean(
    state.cultivation?.legacyPendingPick &&
      !state.cultivation?.methodId &&
      !state.profile.cultivationMethodId
  );
  const stageCn = ['一', '二', '三', '四'][Math.max(0, methodStage - 1)] ?? '一';
  const retreatOptions = getCaveRetreatOptions(state);
  const alchemyList = getCaveAlchemyStatuses(state, registry).filter((item) => item.visible);
  const nurtureList = getCaveRelicNurtureStatuses(state, registry);

  const handleResult = (res: CaveActionResult) => {
    setLastOutcome(res);
    if (res.ok) {
      onUpdateState(res.state);
    }
  };

  if (state.realm === 'mortal') {
    return (
      <div className="world-panel-wrap">
        <div className="card-block">
          <div className="card-block-head">
            <strong>洞府未辟</strong>
            <span className="stance-badge muted">凡胎肉身</span>
          </div>
          <div className="overmatch-row">{getCaveClosedReason(state)}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="world-panel-wrap">
      <div className="world-climate-summary">
        <div className="card-block-head">
          <strong>{realmDef?.name ?? state.realm}</strong>
          <span className={`stance-badge ${minorPlan?.ready ? 'accent' : 'warm'}`}>
            {minorPlan
              ? minorPlan.ready
                ? `可叩 · ${minorPlan.nextRealmName}`
                : `待破 · ${minorPlan.nextRealmName}`
              : isAtMajorRealmPeak(state.realm)
              ? '本境圆满'
              : '大道已成'}
          </span>
        </div>
        <div className="meta-overview-row">
          <span>
            灵石 <strong>{state.spiritStones}</strong>
          </span>
          <span>
            闭关 <strong>{state.cave?.retreatCount ?? 0}</strong> 次
          </span>
          <span>
            成丹 <strong>{state.cave?.alchemyCount ?? 0}</strong> 炉
          </span>
        </div>
        {closed && (
          <div className="overmatch-row">{getCaveClosedReason(state)}</div>
        )}
      </div>

      <div className="sanctuary-subtabs world-subtabs" role="tablist" aria-label="洞府静室功能">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'meditate'}
          className={`mini-btn ${subTab === 'meditate' ? 'active-subtab' : ''}`}
          onClick={() => setSubTab('meditate')}
        >
          <AppIcon name="flame" />
          <span>静室闭关</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'alchemy'}
          className={`mini-btn ${subTab === 'alchemy' ? 'active-subtab' : ''}`}
          onClick={() => setSubTab('alchemy')}
        >
          <AppIcon name="flask" />
          <span>青铜丹炉</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'nurture'}
          className={`mini-btn ${subTab === 'nurture' ? 'active-subtab' : ''}`}
          onClick={() => setSubTab('nurture')}
        >
          <AppIcon name="gem" />
          <span>蕴灵石台</span>
        </button>
      </div>

      {lastOutcome && (
        <div className="card-block" role="status" aria-live="polite">
          <div className="card-block-head">
            <strong>{lastOutcome.title}</strong>
            <button
              type="button"
              className="mini-btn"
              onClick={() => setLastOutcome(null)}
            >
              收起
            </button>
          </div>
          {lastOutcome.paragraphs.map((p, idx) => (
            <div className="overmatch-row" key={idx}>
              {lastOutcome.ok ? p : formatLockReasonForMode(p, tianjiInsight)}
            </div>
          ))}
        </div>
      )}

      {subTab === 'meditate' && (
        <div className="world-section-list">
          {needsLegacyMethodPick && (
            <div className="card-block">
              <div className="card-block-head">
                <strong>择定本命功法</strong>
                <span className="stance-badge accent">旧档补选 · 终身定立</span>
              </div>
              <div className="overmatch-row">
                旧版命盘尚未定立终身主修功法，可于此补择一部，选定后伴随全世参悟。
              </div>
              <div className="pill-group">
                {CULTIVATION_METHOD_LIST.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="mini-btn"
                    disabled={closed}
                    onClick={() =>
                      handleResult(performCavePickLegacyMethod(state, m.id, registry))
                    }
                  >
                    <span>
                      《{m.name}》· {m.shortTitle}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {methodDef && (
            <div className="card-block">
              <div className="card-block-head">
                <strong>本命功法 · 《{methodDef.name}》</strong>
                <span className="stance-badge warm">
                  第{stageCn}重 · {methodDef.stageTitles[methodStage - 1]}
                </span>
              </div>
              <div className="overmatch-row">
                {tianjiInsight ? methodDef.effectSummary : methodDef.summary}
              </div>
              {methodPlan && (
                <>
                  <div className="overmatch-row">
                    {tianjiInsight
                      ? `参悟第${['一', '二', '三', '四'][methodPlan.nextStage - 1]}重「${methodPlan.nextStageTitle}」：耗时 ${formatTimeSpan(methodPlan.timeMonths)} · 灵石 ${methodPlan.spiritStonesCost} · 修为 +${methodPlan.mightGain} · 心境 +${methodPlan.mindGain}${methodPlan.lifespanGain > 0 ? ` · 寿元 +${methodPlan.lifespanGain} 载` : ''}`
                      : `下重参悟「${methodPlan.nextStageTitle}」：耗时 ${formatTimeSpan(methodPlan.timeMonths)} · 须备灵石 ${methodPlan.spiritStonesCost}`}
                  </div>
                  {!methodPlan.ready && methodPlan.lockReason && (
                    <div className="choice-lock">
                      <AppIcon name="lock" />
                      <span>
                        {formatLockReasonForMode(methodPlan.lockReason, tianjiInsight)}
                      </span>
                    </div>
                  )}
                  <div className="save-row-actions">
                    <button
                      type="button"
                      className={methodPlan.ready ? 'primary-btn' : 'mini-btn'}
                      disabled={!methodPlan.ready}
                      onClick={() =>
                        handleResult(performCaveAdvanceMethod(state, registry))
                      }
                    >
                      <AppIcon name="sparkle" />
                      <span>
                        参悟第{['一', '二', '三', '四'][methodPlan.nextStage - 1]}重
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {minorPlan && (
            <div className="card-block">
              <div className="card-block-head">
                <strong>小阶叩关 · {minorPlan.nextRealmName}</strong>
                <span className={`stance-badge ${minorPlan.ready ? 'accent' : 'muted'}`}>
                  耗时 {formatTimeSpan(minorPlan.timeMonths)}
                </span>
              </div>
              <div className="overmatch-row">
                {tianjiInsight
                  ? `门槛：修为 ${minorPlan.minMight} · 心境 ${minorPlan.minMind} · 灵石 ${minorPlan.spiritStonesCost}；破关后寿元达 ${minorPlan.nextLifespanYears} 载`
                  : `须备灵石 ${minorPlan.spiritStonesCost}；待丹田灵气与心境俱臻充盈，便可闭关叩开下一小阶，延展寿元与底蕴。`}
              </div>
              {!minorPlan.ready && minorPlan.lockReason && (
                <div className="choice-lock">
                  <AppIcon name="lock" />
                  <span>
                    {formatLockReasonForMode(minorPlan.lockReason, tianjiInsight)}
                  </span>
                </div>
              )}
              <div className="save-row-actions">
                <button
                  type="button"
                  className={minorPlan.ready ? 'primary-btn' : 'mini-btn'}
                  disabled={!minorPlan.ready}
                  onClick={() =>
                    handleResult(performCaveMinorBreakthrough(state, registry))
                  }
                >
                  <AppIcon name="sparkle" />
                  <span>叩开{minorPlan.nextRealmName}</span>
                </button>
              </div>
            </div>
          )}

          {!minorPlan && isAtMajorRealmPeak(state.realm) && (
            <div className="card-block">
              <div className="card-block-head">
                <strong>本境已臻圆满</strong>
                <span className="stance-badge warm">可冲大关</span>
              </div>
              <div className="overmatch-row">
                当前大境四小阶已尽数修至圆满，可于主线枢纽择机冲击下一大境天堑。
              </div>
            </div>
          )}

          {retreatOptions.map((opt) => (
            <div className="card-block" key={opt.id}>
              <div className="card-block-head">
                <strong>{opt.label}</strong>
                <span className="stance-badge muted">
                  {formatTimeSpan(opt.timeMonths)}
                  {opt.spiritStonesCost > 0 ? ` · ${opt.spiritStonesCost}石` : ''}
                </span>
              </div>
              <div className="overmatch-row">
                {tianjiInsight
                  ? `预期：修为 +${opt.mightGain} · 心境 +${opt.mindGain} · 本卷余 ${Math.max(0, opt.maxPerAct - opt.usedInAct)}/${opt.maxPerAct} 回`
                  : '静坐吐纳、沉淀岁华，稳步涵养修为与心境定力。'}
              </div>
              {opt.locked && opt.lockReason && (
                <div className="choice-lock">
                  <AppIcon name="lock" />
                  <span>{formatLockReasonForMode(opt.lockReason, tianjiInsight)}</span>
                </div>
              )}
              <div className="save-row-actions">
                <button
                  type="button"
                  className="mini-btn"
                  disabled={opt.locked}
                  onClick={() => handleResult(performCaveRetreat(state, opt.id))}
                >
                  <span>入静潜修</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'alchemy' && (
        <div className="world-section-list">
          {alchemyList.map(({ recipe, canCraft, lockReason }) => (
            <div className="card-block" key={recipe.id}>
              <div className="card-block-head">
                <strong>{recipe.name}</strong>
                <span className="stance-badge muted">
                  {formatTimeSpan(recipe.timeMonths)} · {recipe.spiritStonesCost}石
                </span>
              </div>
              <div className="overmatch-row">{recipe.flavorDesc}</div>
              <div className="overmatch-row">
                <strong>丹材：</strong>
                {recipe.ingredients
                  .map((ing) => {
                    const gName = registry.marketGoods[ing.goodId]?.name ?? ing.goodId;
                    const owned = state.market.holdings[ing.goodId]?.qty ?? 0;
                    return `${gName} ${owned}/${ing.qty}`;
                  })
                  .join(' · ')}
              </div>
              {tianjiInsight && (
                <div className="overmatch-row">
                  <strong>丹效：</strong>
                  {recipe.effectSummary}
                </div>
              )}
              {!canCraft && lockReason && (
                <div className="choice-lock">
                  <AppIcon name="lock" />
                  <span>{formatLockReasonForMode(lockReason, tianjiInsight)}</span>
                </div>
              )}
              <div className="save-row-actions">
                <button
                  type="button"
                  className={
                    canCraft && recipe.grantRelicId ? 'primary-btn' : 'mini-btn'
                  }
                  disabled={!canCraft}
                  onClick={() =>
                    handleResult(performCaveAlchemy(state, recipe.id, registry))
                  }
                >
                  <AppIcon name="flask" />
                  <span>开炉炼丹</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'nurture' && (
        <div className="world-section-list">
          {nurtureList.length === 0 ? (
            <div className="card-block">
              <div className="overmatch-row">
                行囊中暂未收得可置石台温养的随身奇物。待日后得【焦黑断玉】【残缺聚灵阵盘】【长明古剑胚】等奇物后，便可在此以光阴温养灵韵。
              </div>
            </div>
          ) : (
            nurtureList.map((item) => (
              <div className="card-block" key={item.relicId}>
                <div className="card-block-head">
                  <strong>【{item.relicName}】</strong>
                  <span
                    className={`stance-badge ${
                      item.level >= item.maxLevel
                        ? 'warm'
                        : item.level > 0
                        ? 'accent'
                        : 'muted'
                    }`}
                  >
                    {tianjiInsight
                      ? `${item.currentTitle}（${item.level}/${item.maxLevel}）`
                      : item.currentTitle}
                  </span>
                </div>
                {item.unlockedNote && (
                  <div className="overmatch-row">{item.unlockedNote}</div>
                )}
                {item.nextTitle && (
                  <div className="overmatch-row">
                    {tianjiInsight
                      ? `温养至「${item.nextTitle}」：耗时 ${formatTimeSpan(item.timeMonths)} · 灵石 ${item.spiritStonesCost} · 修为 +${item.mightGain} · 心境 +${item.mindGain} · 越阶战力 +4`
                      : `耗时 ${formatTimeSpan(item.timeMonths)} · 灵石 ${item.spiritStonesCost}，温养至「${item.nextTitle}」，令奇物灵韵更上一层。`}
                  </div>
                )}
                {!item.canNurture && item.lockReason && (
                  <div className="choice-lock">
                    <AppIcon name="lock" />
                    <span>{formatLockReasonForMode(item.lockReason, tianjiInsight)}</span>
                  </div>
                )}
                {item.level < item.maxLevel && (
                  <div className="save-row-actions">
                    <button
                      type="button"
                      className="mini-btn"
                      disabled={!item.canNurture}
                      onClick={() =>
                        handleResult(
                          performCaveNurtureRelic(state, item.relicId, registry)
                        )
                      }
                    >
                      <AppIcon name="gem" />
                      <span>置台温养</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
