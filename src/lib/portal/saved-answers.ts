/**
 * The student's answers to "did you attend?" for periods the portal hasn't
 * graded yet, kept in this browser so they survive a reload or a return visit.
 * Keyed by the session itself (not its position in the list), so the answers
 * stay attached to the right period when the list changes.
 */
export type Answer = 'attended' | 'bunked';
export type SavedAnswers = Record<string, Answer>;

const ANSWERS_KEY = 'dontbunk.portal.answers';
const TARGET_KEY = 'dontbunk.portal.target';
/** Classes the student plans to bunk, by answerKey, planned from the calendar. */
const PLANS_KEY = 'dontbunk.portal.plans';

export function answerKey(session: { date: string; fromTime: string; subjectName: string }): string {
  return `${session.date}|${session.fromTime}|${session.subjectName}`;
}

/** Tolerant of a missing, corrupt or hand-edited value: anything unusable is dropped. */
export function parseAnswers(raw: string | null): SavedAnswers {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: SavedAnswers = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (value === 'attended' || value === 'bunked') result[key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

/** Keeps only answers for periods that are still ungraded — once the portal grades one, its answer is stale. */
export function pruneAnswers(saved: SavedAnswers, currentKeys: string[]): SavedAnswers {
  const wanted = new Set(currentKeys);
  return Object.fromEntries(Object.entries(saved).filter(([key]) => wanted.has(key)));
}

const CHANGE_EVENT = 'dontbunk:saved-answers';

/** For `useSyncExternalStore`: re-read when this tab saves, or another tab does. */
export function subscribeSaved(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode, quota) — it just won't persist */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * For the first paint, before React has read anything: an inline script that marks its parent element
 * with `data-kept-answers` when every one of `keys` already has a saved answer, so the page can draw the
 * answered view's stand-ins instead of questions that are about to fold away (SyncedResult, tokens.css).
 */
export function keptAnswersScript(keys: string[]): string {
  // `<` escaped, so no subject name can close the script early.
  const list = JSON.stringify(keys).replace(/</g, '\\u003c');
  return `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(ANSWERS_KEY)})||'{}'),k=${list};`
    + `for(var i=0;i<k.length;i++)if(s[k[i]]!=='attended'&&s[k[i]]!=='bunked')return;`
    + `document.currentScript.parentElement.setAttribute('data-kept-answers','')}catch(e){}})()`;
}

export const readRawAnswers = () => read(ANSWERS_KEY);
export const readRawTarget = () => read(TARGET_KEY);
export const readRawPlans = () => read(PLANS_KEY);

/** Planned classes (answerKeys). Tolerant like parseAnswers: anything that isn't a key is dropped. */
export function parsePlans(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? [...new Set(parsed.filter((key): key is string => typeof key === 'string'))] : [];
  } catch {
    return [];
  }
}

/**
 * Plans one or more classes as bunks (a whole day at once), or takes them off the plan. Read fresh, so quick
 * taps never overwrite each other, and pruned to `currentKeys`, the classes still ahead: a planned day that
 * has come and gone drops off by itself.
 */
export function savePlans(keys: string[], planned: boolean, currentKeys: string[]): void {
  const plans = new Set(parsePlans(read(PLANS_KEY)));
  for (const key of keys) {
    if (planned) plans.add(key);
    else plans.delete(key);
  }
  const wanted = new Set(currentKeys);
  const kept = [...plans].filter((key) => wanted.has(key));
  write(PLANS_KEY, kept.length > 0 ? JSON.stringify(kept) : null);
}

export function clearPlans(): void {
  write(PLANS_KEY, null);
}

/**
 * For the first paint, like keptAnswersScript: marks its parent with `data-kept-plans` when a class after
 * `todayIso` is planned, so the result's stand-in shows until the plan is read instead of a number that
 * is about to change. (Keys start with the class's date.)
 */
export function keptPlansScript(todayIso: string): string {
  return `(function(){try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(PLANS_KEY)})||'[]');`
    + `for(var i=0;i<p.length;i++)if(String(p[i]).slice(0,10)>${JSON.stringify(todayIso)}){`
    + `document.currentScript.parentElement.setAttribute('data-kept-plans','');return}}catch(e){}})()`;
}

/** Records one answer on top of whatever is saved right now (read fresh, so quick successive taps never overwrite each other). */
export function saveAnswer(key: string, answer: Answer, currentKeys: string[]): void {
  const merged = { ...parseAnswers(read(ANSWERS_KEY)), [key]: answer };
  // Prune on the way, so answers for periods the portal has since graded don't pile up.
  write(ANSWERS_KEY, JSON.stringify(pruneAnswers(merged, currentKeys)));
}

export function saveTarget(target: string): void {
  write(TARGET_KEY, target);
}

/** Called on log out so nothing about the student is left behind on a shared device: answers, target and plans. */
export function clearSavedAnswers(): void {
  write(ANSWERS_KEY, null);
  write(TARGET_KEY, null);
  write(PLANS_KEY, null);
}
