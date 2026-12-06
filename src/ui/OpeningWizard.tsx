import React, { useEffect, useRef, useState } from 'react';
import {
  ContentRegistry,
  CultivationMethodId,
  EmberId,
  Gender,
  MetaArchive,
  PlayerProfile,
} from '../engine/types';
import {
  CULTIVATION_METHOD_LIST,
  getUnlockedEmbers,
} from '../engine/cultivation';
import { AppIcon } from './Icon';

interface OpeningWizardProps {
  registry: ContentRegistry;
  meta?: MetaArchive;
  hasActiveRun?: boolean;
  onCancel: () => void;
  onComplete: (profile: PlayerProfile) => void;
}

const DEFAULT_HONORIFICS: Record<Gender, string[]> = {
  male: ['公子', '道友', '少侠'],
  female: ['姑娘', '道友', '仙子'],
  other: ['道友', '先生', '阁下'],
};

export const OpeningWizard: React.FC<OpeningWizardProps> = ({
  registry,
  meta,
  hasActiveRun = false,
  onCancel,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState('陆云归');
  const [gender, setGender] = useState<Gender>('male');
  const [honorific, setHonorific] = useState('公子');
  const [originId, setOriginId] = useState(registry.origins[0].id);
  const [openingEventIds, setOpeningEventIds] = useState<string[]>([
    'ev_charred_jade',
    'ev_qingzhou_vow',
  ]);
  const [cultivationMethodId, setCultivationMethodId] =
    useState<CultivationMethodId>('qingyun_sword');
  const [daoHeartId, setDaoHeartId] = useState(registry.daoHearts[0].id);
  const [pastLifeEmberId, setPastLifeEmberId] = useState<EmberId | undefined>(
    undefined
  );
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const stepTitleRef = useRef<HTMLHeadingElement | null>(null);

  const unlockedEmbers = meta ? getUnlockedEmbers(meta) : [];

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    const timer = window.setTimeout(() => {
      if (step === 1 && nameInputRef.current) {
        nameInputRef.current.focus({ preventScroll: true });
      } else {
        stepTitleRef.current?.focus({ preventScroll: true });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [step]);

  const handleGenderChange = (nextGender: Gender) => {
    setGender(nextGender);
    if (!DEFAULT_HONORIFICS[nextGender].includes(honorific)) {
      setHonorific(DEFAULT_HONORIFICS[nextGender][0]);
    }
  };

  const toggleEvent = (id: string) => {
    setOpeningEventIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 2) {
        return [prev[1], id];
      }
      return [...prev, id];
    });
  };

  const canFinish = name.trim().length > 0 && openingEventIds.length === 2;

  return (
    <main className="wizard-container">
      <div className="wizard-header">
        <h1 className="wizard-title" ref={stepTitleRef} tabIndex={-1}>
          {step === 1
            ? '姓名与出身'
            : step === 2
            ? '择二桩宿缘'
            : step === 3
            ? '定本命功法'
            : '立最初道心'}
        </h1>
        <span className="wizard-step-count">{step} / 4</span>
      </div>

      {step === 1 && (
        <div>
          <div className="wizard-form-row">
            <label className="wizard-label" htmlFor="player-name-input">
              道号 / 姓名（{name.trim().length} / 12）
            </label>
            <input
              ref={nameInputRef}
              id="player-name-input"
              className="ink-input"
              value={name}
              maxLength={12}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim().length > 0) {
                  setStep(2);
                }
              }}
              placeholder="请输入姓名"
            />
          </div>

          <div className="wizard-inline-pair">
            <div className="wizard-form-row">
              <span className="wizard-label">身世性别</span>
              <div className="pill-group">
                {(
                  [
                    ['male', '男'],
                    ['female', '女'],
                    ['other', '不拘'],
                  ] as const
                ).map(([g, label]) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={gender === g}
                    className={`select-pill ${gender === g ? 'selected' : ''}`}
                    onClick={() => handleGenderChange(g)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="wizard-form-row">
              <span className="wizard-label">世人称谓</span>
              <div className="pill-group">
                {DEFAULT_HONORIFICS[gender].map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={honorific === h}
                    className={`select-pill ${honorific === h ? 'selected' : ''}`}
                    onClick={() => setHonorific(h)}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="wizard-form-row">
            <span className="wizard-label">出身</span>
            <div className="option-grid">
              {registry.origins.map((origin) => {
                const selected = originId === origin.id;
                return (
                  <button
                    key={origin.id}
                    type="button"
                    aria-pressed={selected}
                    className={`option-card ${selected ? 'selected' : ''}`}
                    onClick={() => setOriginId(origin.id)}
                  >
                    <div className="option-card-head">
                      <span className="option-card-title">{origin.name}</span>
                      {selected && <AppIcon name="check" />}
                    </div>
                    <div className="option-card-body">{origin.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <div className="wizard-label">
            已选 {openingEventIds.length} / 2
          </div>
          <div className="option-grid">
            {registry.openingEvents.map((ev) => {
              const selected = openingEventIds.includes(ev.id);
              return (
                <button
                  key={ev.id}
                  type="button"
                  aria-pressed={selected}
                  className={`option-card ${selected ? 'selected' : ''}`}
                  onClick={() => toggleEvent(ev.id)}
                >
                  <div className="option-card-head">
                    <span className="option-card-title">{ev.name}</span>
                    {selected && <AppIcon name="check" />}
                  </div>
                  <div className="option-card-body">{ev.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <div className="wizard-label">择一主修 · 终身不可转修</div>
          <div className="option-grid">
            {CULTIVATION_METHOD_LIST.map((method) => {
              const selected = cultivationMethodId === method.id;
              return (
                <button
                  key={method.id}
                  type="button"
                  aria-pressed={selected}
                  className={`option-card ${selected ? 'selected' : ''}`}
                  onClick={() => setCultivationMethodId(method.id)}
                >
                  <div className="option-card-head">
                    <span className="option-card-title">《{method.name}》</span>
                    <span className="option-card-epithet">
                      {selected ? <AppIcon name="check" /> : method.shortTitle}
                    </span>
                  </div>
                  <div className="option-card-body">{method.summary}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 4 && (
        <div>
          <div className="option-grid">
            {registry.daoHearts.map((heart) => {
              const selected = daoHeartId === heart.id;
              return (
                <button
                  key={heart.id}
                  type="button"
                  aria-pressed={selected}
                  className={`option-card ${selected ? 'selected' : ''}`}
                  onClick={() => setDaoHeartId(heart.id)}
                >
                  <div className="option-card-head">
                    <span className="option-card-title">{heart.name}</span>
                    {selected && <AppIcon name="check" />}
                  </div>
                  <div className="option-card-body">{heart.desc}</div>
                </button>
              );
            })}
          </div>

          {unlockedEmbers.length > 0 && (
            <div className="wizard-form-row">
              <span className="wizard-label">前世余烬（至多择一）</span>
              <div className="pill-group">
                <button
                  type="button"
                  aria-pressed={pastLifeEmberId === undefined}
                  className={`select-pill ${pastLifeEmberId === undefined ? 'selected' : ''}`}
                  onClick={() => setPastLifeEmberId(undefined)}
                >
                  素身轮回
                </button>
                {unlockedEmbers.map((ember) => {
                  const selected = pastLifeEmberId === ember.id;
                  return (
                    <button
                      key={ember.id}
                      type="button"
                      aria-pressed={selected}
                      className={`select-pill ${selected ? 'selected' : ''}`}
                      onClick={() => setPastLifeEmberId(ember.id)}
                    >
                      {ember.name}
                    </button>
                  );
                })}
              </div>
              {pastLifeEmberId && (
                <div className="ember-preview-line">
                  {unlockedEmbers.find((e) => e.id === pastLifeEmberId)?.blindDesc}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="wizard-footer">
        <button
          type="button"
          className="ghost-btn"
          onClick={() =>
            step === 1
              ? onCancel()
              : setStep((s) => (s - 1) as 1 | 2 | 3)
          }
        >
          <AppIcon name="arrowLeft" />
          <span>{step === 1 ? '返回封面' : '上一步'}</span>
        </button>

        {step < 4 ? (
          <button
            type="button"
            className="primary-btn"
            disabled={
              (step === 1 && name.trim().length === 0) ||
              (step === 2 && openingEventIds.length !== 2)
            }
            onClick={() => setStep((s) => (s + 1) as 2 | 3 | 4)}
          >
            <span>下一步</span>
            <AppIcon name="arrowRight" />
          </button>
        ) : (
          <button
            type="button"
            className="primary-btn"
            disabled={!canFinish}
            onClick={() =>
              onComplete({
                name: name.trim(),
                gender,
                honorific,
                originId,
                openingEventIds,
                daoHeartId,
                cultivationMethodId,
                ...(pastLifeEmberId ? { pastLifeEmberId } : {}),
              })
            }
          >
            <span>{hasActiveRun ? '再启新世' : '步入长明三千零一十二年'}</span>
            <AppIcon name="arrowRight" />
          </button>
        )}
      </div>
    </main>
  );
};
