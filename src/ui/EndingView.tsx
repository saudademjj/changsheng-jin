import React, { useEffect, useRef, useState } from 'react';
import {
  CompanionId,
  ContentRegistry,
  GameState,
  TribulationGateId,
  TribulationGrade,
} from '../engine/types';
import { getAgeYears, toChineseYearNumber } from '../engine/time';
import {
  isActiveDaoPartner,
  isCompanionDeceased,
  isCompanionHostile,
  isCompanionSealed,
  isDaoPartner,
} from '../engine/systems';
import {
  buildChronicleTimeline,
  formatChroniclePlainText,
  getCultivationMethodDef,
  getMethodStage,
  TRIBULATION_GATE_NAMES,
  TRIBULATION_GRADE_LABELS,
} from '../engine/cultivation';
import { AppIcon } from './Icon';

interface EndingViewProps {
  state: GameState;
  registry: ContentRegistry;
  onRewindSaves: () => void;
  onStartNewRun: () => void;
  onOpenMeta: () => void;
  onGoTitle: () => void;
}

export function formatEndingBadge(subtitle: string, tier: string): string {
  return subtitle.includes(tier) ? subtitle : `${subtitle} · ${tier}`;
}

export const EndingView: React.FC<EndingViewProps> = ({
  state,
  registry,
  onRewindSaves,
  onStartNewRun,
  onOpenMeta,
  onGoTitle,
}) => {
  const ending = state.endingId ? registry.endings[state.endingId] : undefined;
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [copiedChronicle, setCopiedChronicle] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCopiedChronicle(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) {
        titleRef.current?.focus({ preventScroll: true });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [state.endingId, state.runId]);

  if (!ending) return null;

  const paragraphs = ending.epilogue(state);
  const realmName = registry.realms[state.realm]?.shortName ?? state.realm;
  const ageYears = getAgeYears(state.ageMonths);
  const totalClues = Object.keys(registry.truthClues).length;
  const isDeceasedEnding = ending.tier === '陨落';
  const methodDef = getCultivationMethodDef(state);
  const methodStage = getMethodStage(state);
  const stageCn = ['一', '二', '三', '四'][Math.max(0, methodStage - 1)] ?? '一';
  const timeline = buildChronicleTimeline(state, registry);
  const gradeEntries = Object.entries(state.breakthroughGrades ?? {}) as Array<
    [TribulationGateId, TribulationGrade]
  >;

  const closeCompanions = (Object.keys(state.companions) as CompanionId[])
    .filter((cid) => {
      const c = state.companions[cid];
      if (!c.met || isCompanionHostile(state, cid) || isCompanionSealed(state, cid)) {
        return false;
      }
      return (
        c.bondType === 'dao_partner' ||
        c.bondType === 'sworn' ||
        c.stance === 'bonded' ||
        c.stance === 'confidant' ||
        c.affection >= 30
      );
    })
    .map((cid) => {
      const baseName = registry.companions[cid].name;
      const deceased = isCompanionDeceased(state, cid);
      const partner = deceased
        ? isDaoPartner(state, cid)
        : isActiveDaoPartner(state, cid);
      if (deceased && partner) return `${baseName}（故去道侣）`;
      if (deceased) return `${baseName}（已辞世）`;
      if (partner) return `${baseName}（道侣）`;
      if (state.companions[cid].bondType === 'sworn') return `${baseName}（挚交）`;
      return baseName;
    });

  const handleCopyChronicle = () => {
    const text = formatChroniclePlainText(state, registry);
    const markCopied = () => {
      setCopiedChronicle(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedChronicle(false);
        copyTimerRef.current = null;
      }, 2600);
    };
    const fallbackCopy = () => {
      if (typeof document === 'undefined') return;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        if (document.execCommand('copy')) {
          markCopied();
        }
      } finally {
        document.body.removeChild(ta);
      }
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(markCopied)
        .catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  };

  return (
    <main className="ending-container">
      <h1 className="ending-title" ref={titleRef} tabIndex={-1}>
        {ending.title}
      </h1>

      <blockquote className="ending-poem">{ending.poem}</blockquote>

      <div className="prose-flow" style={{ cursor: 'default' }}>
        {paragraphs.map((p, idx) => (
          <p className="prose-paragraph" key={idx}>
            {p}
          </p>
        ))}
      </div>

      <section className="ending-summary-grid" aria-label="此世命盘印记">
        <div className="ending-summary-cell">
          <div className="ending-summary-label">
            {isDeceasedEnding ? '享寿 · 终境' : '时年 · 终境'}
          </div>
          <div className="ending-summary-val">
            {ageYears}岁 · {realmName}
          </div>
        </div>
        <div className="ending-summary-cell">
          <div className="ending-summary-label">此世秘闻</div>
          <div className="ending-summary-val">
            {state.truthClues.length} / {totalClues}
          </div>
        </div>
        <div className="ending-summary-cell">
          <div className="ending-summary-label">随身奇物</div>
          <div className="ending-summary-val">{state.relics.length} 件</div>
        </div>
        <div className="ending-summary-cell">
          <div className="ending-summary-label">至交故人</div>
          <div className="ending-summary-val">
            {closeCompanions.length > 0 ? closeCompanions.join('、') : '独行求道'}
          </div>
        </div>
      </section>

      {timeline.length > 0 && (
        <section className="ending-chronicle" aria-label="此生编年轴">
          <div className="ending-chronicle-head">
            <h2 className="ending-chronicle-title">此生编年轴</h2>
            <button
              type="button"
              className="mini-btn mini-btn-surface"
              onClick={handleCopyChronicle}
            >
              <AppIcon name={copiedChronicle ? 'check' : 'copy'} />
              <span>{copiedChronicle ? '已复制长生志' : '复制长生志'}</span>
            </button>
          </div>

          {(methodDef || gradeEntries.length > 0) && (
            <div className="ending-chronicle-badges">
              {methodDef && (
                <span className="stance-badge warm">
                  《{methodDef.name}》第{stageCn}重
                </span>
              )}
              {gradeEntries.map(([gate, grade]) => (
                <span
                  key={gate}
                  className={`stance-badge ${grade === 'flawless' ? 'accent' : 'muted'}`}
                >
                  {TRIBULATION_GATE_NAMES[gate]} · {TRIBULATION_GRADE_LABELS[grade]}
                </span>
              ))}
            </div>
          )}

          <ol className="ending-chronicle-list">
            {timeline.map((item) => (
              <li
                key={item.id}
                className={`ending-chronicle-row ${item.highlight ? 'highlight' : ''}`}
              >
                <div className="ending-chronicle-date">
                  <span>长明{toChineseYearNumber(item.year)}年 · {item.season}</span>
                  <span>{item.ageYears}岁</span>
                </div>
                <div className="ending-chronicle-body">
                  <div className="ending-chronicle-row-head">
                    <strong>{item.title}</strong>
                    <span className="stance-badge muted">{item.tag}</span>
                  </div>
                  <div className="overmatch-row">{item.summary}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="ending-actions">
        <button type="button" className="primary-btn" onClick={onRewindSaves}>
          <AppIcon name="archive" />
          <span>回溯命盘</span>
        </button>
        <button type="button" className="ghost-btn" onClick={onStartNewRun}>
          <AppIcon name="arrowRight" />
          <span>重开新世</span>
        </button>
        <button type="button" className="ghost-btn" onClick={onOpenMeta}>
          <AppIcon name="bookOpen" />
          <span>查阅万象志</span>
        </button>
        <button type="button" className="ghost-btn" onClick={onGoTitle}>
          <AppIcon name="home" />
          <span>返回封面</span>
        </button>
      </div>
    </main>
  );
};
