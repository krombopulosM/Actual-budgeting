import { Action } from '#server/rules';

import {
  defaultSpendingFlags,
  getSpendingFlag,
  getSpendingFlagRuleTag,
  makeSpendingFlagRuleTemplate,
  makeSpendingFlagTag,
  parseSpendingFlags,
  removeSpendingFlag,
  serializeSpendingFlags,
  setSpendingFlag,
} from './spending-flags';

const flags = defaultSpendingFlags;

describe('parseSpendingFlags', () => {
  it('returns the default flags when the preference is unset', () => {
    expect(parseSpendingFlags(undefined)).toEqual(defaultSpendingFlags);
    expect(parseSpendingFlags('')).toEqual(defaultSpendingFlags);
  });

  it('returns the default flags when the preference is unreadable', () => {
    expect(parseSpendingFlags('{not json')).toEqual(defaultSpendingFlags);
    expect(parseSpendingFlags('{"a":1}')).toEqual(defaultSpendingFlags);
  });

  it('round-trips custom flags in order', () => {
    const custom = [
      { name: 'Treat', tag: 'treat', color: '#aa00ff' },
      ...defaultSpendingFlags,
    ];
    expect(parseSpendingFlags(serializeSpendingFlags(custom))).toEqual(custom);
  });

  it('drops invalid and duplicate entries', () => {
    const pref = JSON.stringify([
      { name: 'Treat', tag: 'treat', color: '#aa00ff' },
      { name: 'Treat again', tag: 'treat', color: '#aa00ff' },
      { name: 'Bad tag', tag: 'has space', color: '#aa00ff' },
      { name: 'Bad colour', tag: 'bad', color: 'red' },
      { name: '', tag: 'noname', color: '#aa00ff' },
      'nonsense',
    ]);
    expect(parseSpendingFlags(pref)).toEqual([
      { name: 'Treat', tag: 'treat', color: '#aa00ff' },
    ]);
  });

  it('allows every flag to be removed', () => {
    expect(parseSpendingFlags('[]')).toEqual([]);
  });
});

describe('makeSpendingFlagTag', () => {
  it('makes a lowercase tag from the name', () => {
    expect(makeSpendingFlagTag('Treat', [])).toBe('treat');
    expect(makeSpendingFlagTag('  Date Night! ', [])).toBe('date-night');
  });

  it('keeps tags unique', () => {
    expect(makeSpendingFlagTag('Treat', ['treat'])).toBe('treat-2');
    expect(makeSpendingFlagTag('Treat', ['treat', 'treat-2'])).toBe('treat-3');
  });

  it('falls back when the name has no usable characters', () => {
    expect(makeSpendingFlagTag('£££', [])).toBe('flag');
  });
});

describe('getSpendingFlag', () => {
  it('returns null for unflagged notes', () => {
    expect(getSpendingFlag(null, flags)).toBeNull();
    expect(getSpendingFlag('', flags)).toBeNull();
    expect(getSpendingFlag('lunch with Sam', flags)).toBeNull();
    expect(getSpendingFlag('#holiday', flags)).toBeNull();
  });

  it('finds the flag wherever it sits in the notes', () => {
    expect(getSpendingFlag('#luxury', flags)?.tag).toBe('luxury');
    expect(getSpendingFlag('lunch #essential', flags)?.tag).toBe('essential');
    expect(getSpendingFlag('#unnecessary vending', flags)?.tag).toBe(
      'unnecessary',
    );
  });

  it('only matches whole tags', () => {
    expect(getSpendingFlag('#luxuryhotel', flags)).toBeNull();
    expect(getSpendingFlag('not#luxury', flags)).toBeNull();
  });

  it('never guesses a flag when none are defined', () => {
    expect(getSpendingFlag('#luxury', [])).toBeNull();
  });
});

describe('setSpendingFlag', () => {
  it('adds a flag to empty notes', () => {
    expect(setSpendingFlag(null, 'luxury', flags)).toBe('#luxury');
    expect(setSpendingFlag('', 'luxury', flags)).toBe('#luxury');
  });

  it('appends the flag and leaves the rest of the notes alone', () => {
    expect(setSpendingFlag('lunch with Sam #work', 'luxury', flags)).toBe(
      'lunch with Sam #work #luxury',
    );
  });

  it('replaces an existing flag so there is at most one', () => {
    expect(setSpendingFlag('lunch #essential', 'luxury', flags)).toBe(
      'lunch #luxury',
    );
    expect(setSpendingFlag('#essential lunch #work', 'luxury', flags)).toBe(
      'lunch #work #luxury',
    );
    expect(
      setSpendingFlag('#essential lunch #unnecessary', 'luxury', flags),
    ).toBe('lunch #luxury');
  });

  it('clears the flag', () => {
    expect(setSpendingFlag('lunch #luxury', null, flags)).toBe('lunch');
    expect(setSpendingFlag('#luxury', null, flags)).toBeNull();
    expect(setSpendingFlag('lunch', null, flags)).toBe('lunch');
  });
});

describe('removeSpendingFlag', () => {
  it('removes only the flag tag', () => {
    expect(removeSpendingFlag('a #luxury b #work', flags)).toBe('a b #work');
    expect(removeSpendingFlag(null, flags)).toBe('');
  });
});

describe('spending flag rules', () => {
  function runRule(tag: string, notes: string | null) {
    const template = makeSpendingFlagRuleTemplate(tag, flags);
    const action = new Action('set', 'notes', '', { template });
    const transaction = { notes };
    action.exec(transaction);
    return transaction.notes;
  }

  it('adds the flag to a transaction without notes', () => {
    expect(runRule('luxury', null)).toBe('#luxury');
    expect(runRule('luxury', '')).toBe('#luxury');
  });

  it('appends the flag to existing notes', () => {
    expect(runRule('luxury', 'ON 05 DEC BCC')).toBe('ON 05 DEC BCC #luxury');
  });

  it('replaces an existing flag', () => {
    expect(runRule('luxury', 'lunch #essential')).toBe('lunch #luxury');
    expect(runRule('luxury', '#unnecessary')).toBe('#luxury');
  });

  it('is stable when run twice', () => {
    expect(runRule('luxury', runRule('luxury', 'lunch'))).toBe('lunch #luxury');
  });

  it('matches what setSpendingFlag produces', () => {
    for (const notes of ['', 'lunch', 'lunch #essential #work', '#luxury']) {
      expect(runRule('unnecessary', notes)).toBe(
        setSpendingFlag(notes, 'unnecessary', flags),
      );
    }
  });

  it('recognises its own templates', () => {
    const template = makeSpendingFlagRuleTemplate('luxury', flags);
    expect(getSpendingFlagRuleTag(template)).toBe('luxury');
    expect(getSpendingFlagRuleTag('{{notes}} #luxury')).toBeNull();
    expect(getSpendingFlagRuleTag(undefined)).toBeNull();
  });

  it('handles a custom flag that is not yet in the definitions', () => {
    const template = makeSpendingFlagRuleTemplate('treat', flags);
    const action = new Action('set', 'notes', '', { template });
    const transaction = { notes: 'cake #treat' };
    action.exec(transaction);
    expect(transaction.notes).toBe('cake #treat');
  });
});
