import { describe, expect, it } from 'vitest';
import { answerKey, keptPlansScript, parseAnswers, parsePlans, pruneAnswers } from './saved-answers';

describe('answerKey', () => {
  it('is stable for the same period and distinct across periods', () => {
    const a = { date: '2026-10-09', fromTime: '09:10:00', subjectName: 'Software Engineering' };
    expect(answerKey(a)).toBe(answerKey({ ...a }));
    expect(answerKey(a)).not.toBe(answerKey({ ...a, fromTime: '10:10:00' }));
    expect(answerKey(a)).not.toBe(answerKey({ ...a, subjectName: 'Discrete Mathematics' }));
  });
});

describe('parseAnswers', () => {
  it('reads valid answers', () => {
    expect(parseAnswers('{"a":"attended","b":"bunked"}')).toEqual({ a: 'attended', b: 'bunked' });
  });
  it('drops unusable entries and survives garbage', () => {
    expect(parseAnswers('{"a":"attended","b":"maybe","c":1}')).toEqual({ a: 'attended' });
    expect(parseAnswers('not json')).toEqual({});
    expect(parseAnswers('[1,2]')).toEqual({});
    expect(parseAnswers(null)).toEqual({});
  });
});

describe('pruneAnswers', () => {
  it('drops answers for periods the portal has since graded', () => {
    expect(pruneAnswers({ a: 'attended', b: 'bunked' }, ['b'])).toEqual({ b: 'bunked' });
  });
});

describe('parsePlans', () => {
  it('reads a list of keys, without repeats, and survives garbage', () => {
    expect(parsePlans('["a","b","a"]')).toEqual(['a', 'b']);
    expect(parsePlans('["a",1,null]')).toEqual(['a']);
    expect(parsePlans('{"a":true}')).toEqual([]);
    expect(parsePlans('not json')).toEqual([]);
    expect(parsePlans(null)).toEqual([]);
  });
});

describe('keptPlansScript', () => {
  // Runs the inline script against a stand-in for the page, as the browser would before the first paint.
  function run(saved: string | null, today: string): boolean {
    const attributes = new Set<string>();
    const parentElement = { setAttribute: (name: string) => attributes.add(name) };
    const localStorage = { getItem: () => saved };
    new Function('localStorage', 'document', keptPlansScript(today))(localStorage, { currentScript: { parentElement } });
    return attributes.has('data-kept-plans');
  }

  it('marks the page only when a class after today is planned', () => {
    expect(run('["2026-09-11|09:10:00|Maths"]', '2026-09-10')).toBe(true);
    expect(run('["2026-09-10|09:10:00|Maths","2026-09-01|09:10:00|Maths"]', '2026-09-10')).toBe(false);
    expect(run(null, '2026-09-10')).toBe(false);
    expect(run('garbage', '2026-09-10')).toBe(false);
  });
});
