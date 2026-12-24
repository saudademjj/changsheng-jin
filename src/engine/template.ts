import { GameState, ParagraphBlock, SceneDefinition } from './types';
import {
  formatCalendarDate,
  getAgeYears,
  getSeason,
  toChineseYearNumber,
} from './time';

export function interpolateText(raw: string, state: GameState): string {
  const { profile } = state;
  const robe =
    profile.gender === 'female' ? '素衣' : profile.gender === 'male' ? '青衫' : '青衣';
  const dormMate =
    profile.gender === 'female'
      ? '同舍师姐'
      : profile.gender === 'male'
      ? '同舍师兄'
      : '邻舍同门';

  return raw
    .replace(/\{\{name\}\}/g, profile.name)
    .replace(/\{\{honorific\}\}/g, profile.honorific)
    .replace(/\{\{robe\}\}/g, robe)
    .replace(/\{\{dormMate\}\}/g, dormMate)
    .replace(/\{\{year\}\}/g, formatCalendarDate(state.year, state.seasonIndex))
    .replace(/\{\{season\}\}/g, getSeason(state.seasonIndex))
    .replace(/\{\{age\}\}/g, toChineseYearNumber(getAgeYears(state.ageMonths)));
}

export function resolveParagraphs(
  blocks: ParagraphBlock[],
  state: GameState,
  revisit = false
): string[] {
  const output: string[] = [];

  for (const block of blocks) {
    if (typeof block === 'string') {
      const text = interpolateText(block, state).trim();
      if (text) output.push(text);
    } else if (typeof block === 'function') {
      const res = block(state);
      if (typeof res === 'string') {
        const text = interpolateText(res, state).trim();
        if (text) output.push(text);
      } else if (Array.isArray(res)) {
        for (const line of res) {
          const text = interpolateText(line, state).trim();
          if (text) output.push(text);
        }
      }
    } else if (block.when(state)) {
      const source = revisit ? block.again ?? block.text : block.text;
      const val = typeof source === 'function' ? source(state) : source;
      if (typeof val === 'string') {
        const text = interpolateText(val, state).trim();
        if (text) output.push(text);
      } else if (Array.isArray(val)) {
        for (const line of val) {
          const text = interpolateText(line, state).trim();
          if (text) output.push(text);
        }
      }
    }
  }

  return output;
}

export interface SceneProse {
  /** 本次到访应展示的段落 */
  shown: string[];
  /** 完整正文 */
  full: string[];
  /** 枢纽再访时，是否有与上次相同的段落被收起 */
  folded: boolean;
}

/**
 * 首次到访给出完整正文；再访时换用简短开场，枢纽还会收起与上次离开时相同的段落。
 */
export function resolveSceneProse(scene: SceneDefinition, state: GameState): SceneProse {
  const full = resolveParagraphs(scene.paragraphs, state);
  const revisit = scene.isHub
    ? state.hubSeen?.sceneId === scene.id
    : state.completedScenes.includes(scene.id);
  if (!revisit) return { shown: full, full, folded: false };

  const current = resolveParagraphs(scene.paragraphs, state, true);
  if (!scene.isHub) return { shown: current, full, folded: false };

  const seen = new Set(state.hubSeen?.lines);
  const shown = current.filter((line) => !seen.has(line));
  return { shown, full, folded: shown.length < current.length };
}

export function resolveTextValue(
  value: string | ((state: GameState) => string) | undefined,
  state: GameState
): string | undefined {
  if (value === undefined) return undefined;
  const raw = typeof value === 'function' ? value(state) : value;
  return interpolateText(raw, state);
}

/**
 * 闭关模式（!tianjiInsight）下剥离提示语中的属性加减数字与百分比，
 * 避免泄露修为/心境/声望/情谊等原始数值变动。
 */
export function formatNoticeForMode(
  text: string,
  tianjiInsight: boolean
): string {
  if (tianjiInsight) return text;
  const cleaned = text
    .replace(/灵石\s*\+(\d+)/g, '获得灵石 $1')
    .replace(
      /（(?:(?:修为|心境|声望|好感|情谊|越阶战力)\s*[+-]\d+\s*[·、，,\s]*)+）/g,
      ''
    )
    .replace(/(?:修为|心境|声望|好感|情谊|越阶战力)\s*[+-]\d+/g, '')
    .replace(/\s*\([+-]\d+\)/g, '')
    .replace(/(（)[·、，,:：\s]+/g, '$1')
    .replace(/[·、，,:：\s]+(）)/g, '$1')
    .replace(/（）/g, '')
    .replace(/：\s*(?:·\s*)+/g, ' · ')
    .replace(/(?:\s*·\s*){2,}/g, ' · ')
    .replace(/^[·、，,：:\s]+/, '')
    .replace(/[·、，,：:\s]+$/, '');
  return cleaned || '道心有所进益';
}

/**
 * 闭关模式（!tianjiInsight）下隐去门槛提示中的修为/心境/声望/好感/正气/次数原值。
 */
export function formatLockReasonForMode(
  text: string,
  tianjiInsight: boolean
): string {
  if (tianjiInsight) return text;
  return text
    .replace(
      /（[^）]*(?:好感|正气|当前|需\s*\d|\d+\/\d+|[≥≤<>]\s*-?\d+)[^）]*）/g,
      ''
    )
    .replace(
      /(修为底蕴|修为|心境定力|心境|声望|好感|情谊)\s*[≥≤>=<]+\s*-?\d+/g,
      '$1更臻圆满'
    )
    .replace(
      /(修为底蕴|修为实力|修为|心境定力|心境|声望)(须)?达?\s*\d+/g,
      '$1$2更臻圆满'
    )
    .replace(/，\s*，/g, '，')
    .trim();
}
