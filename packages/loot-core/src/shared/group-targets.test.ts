import {
  getTargetProgress,
  parseGroupTargetsMembers,
  serializeGroupTargetsMembers,
} from './group-targets';

describe('getTargetProgress', () => {
  it('is on target up to the budgeted amount', () => {
    expect(getTargetProgress(10000, 2500)).toEqual({
      fraction: 0.25,
      isOnTarget: true,
    });
    expect(getTargetProgress(10000, 10000).isOnTarget).toBe(true);
  });

  it('is off target above the budgeted amount', () => {
    expect(getTargetProgress(10000, 15000)).toEqual({
      fraction: 1.5,
      isOnTarget: false,
    });
  });

  it('treats spending without a budget as off target', () => {
    expect(getTargetProgress(0, 500)).toEqual({
      fraction: 1,
      isOnTarget: false,
    });
    expect(getTargetProgress(0, 0)).toEqual({ fraction: 0, isOnTarget: true });
  });

  it('does not go below zero when refunds exceed spending', () => {
    expect(getTargetProgress(10000, -500)).toEqual({
      fraction: 0,
      isOnTarget: true,
    });
  });
});

describe('group targets members preference', () => {
  it('round-trips a list of file ids without duplicates', () => {
    const pref = serializeGroupTargetsMembers(['a', 'b', 'a']);
    expect(parseGroupTargetsMembers(pref)).toEqual(['a', 'b']);
  });

  it.each([undefined, null, '', 'not json', '{"a":1}', '[1, null, ""]'])(
    'reads %s as no members',
    pref => {
      expect(parseGroupTargetsMembers(pref)).toEqual([]);
    },
  );
});
