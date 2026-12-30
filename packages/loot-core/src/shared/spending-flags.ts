// Spending flags are stored as a single hashtag in a transaction's notes
// (e.g. `#essential`), so they sync and export like any other note and show
// up as ordinary tags in a build that doesn't know about flags.

export type SpendingFlag = {
  /** Display name, e.g. "Essential". */
  name: string;
  /** The tag without the leading `#`, e.g. "essential". */
  tag: string;
  /** Chip colour as `#rrggbb`. */
  color: string;
};

export const UNFLAGGED_LABEL = 'Unflagged';

export const defaultSpendingFlags: readonly SpendingFlag[] = [
  { name: 'Essential', tag: 'essential', color: '#1f9d55' },
  { name: 'Luxury', tag: 'luxury', color: '#f0a202' },
  { name: 'Unnecessary', tag: 'unnecessary', color: '#e02424' },
];

const TAG_PATTERN = /^[A-Za-z0-9_-]+$/;
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function isSpendingFlag(value: unknown): value is SpendingFlag {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { name, tag, color } = value as Record<string, unknown>;
  return (
    typeof name === 'string' &&
    name.trim() !== '' &&
    typeof tag === 'string' &&
    TAG_PATTERN.test(tag) &&
    typeof color === 'string' &&
    COLOR_PATTERN.test(color)
  );
}

/**
 * Reads the flag definitions from their synced preference. Falls back to the
 * default flags when the preference is unset or unreadable. The array order
 * is the display order.
 */
export function parseSpendingFlags(
  pref: string | null | undefined,
): SpendingFlag[] {
  if (!pref) {
    return [...defaultSpendingFlags];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(pref);
  } catch {
    return [...defaultSpendingFlags];
  }

  if (!Array.isArray(parsed)) {
    return [...defaultSpendingFlags];
  }

  const seenTags = new Set<string>();
  const flags: SpendingFlag[] = [];
  for (const item of parsed) {
    if (isSpendingFlag(item) && !seenTags.has(item.tag)) {
      seenTags.add(item.tag);
      flags.push({ name: item.name, tag: item.tag, color: item.color });
    }
  }
  return flags;
}

export function serializeSpendingFlags(flags: readonly SpendingFlag[]): string {
  return JSON.stringify(
    flags.map(({ name, tag, color }) => ({ name, tag, color })),
  );
}

/**
 * Derives a tag for a new flag from its name, made unique against the tags
 * already in use.
 */
export function makeSpendingFlagTag(
  name: string,
  existingTags: readonly string[],
): string {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'flag';

  let tag = base;
  let suffix = 2;
  while (existingTags.includes(tag)) {
    tag = `${base}-${suffix}`;
    suffix++;
  }
  return tag;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
}

// Matches any of the flags' tags as a whole word, along with the whitespace
// before it. Returns null when there are no flags to match.
function flagTagSource(flags: readonly SpendingFlag[]): string | null {
  if (flags.length === 0) {
    return null;
  }
  const tags = flags.map(flag => escapeRegExp(flag.tag)).join('|');
  return `(^|\\s+)#(${tags})(?=\\s|$)`;
}

/** The flag a transaction's notes carry, or null when unflagged. */
export function getSpendingFlag(
  notes: string | null | undefined,
  flags: readonly SpendingFlag[],
): SpendingFlag | null {
  const source = flagTagSource(flags);
  if (!notes || !source) {
    return null;
  }
  const match = new RegExp(source).exec(notes);
  if (!match) {
    return null;
  }
  return flags.find(flag => flag.tag === match[2]) ?? null;
}

/** The notes without their flag tag; the rest of the text is untouched. */
export function removeSpendingFlag(
  notes: string | null | undefined,
  flags: readonly SpendingFlag[],
): string {
  const source = flagTagSource(flags);
  if (!notes) {
    return '';
  }
  if (!source) {
    return notes;
  }
  return notes.replace(new RegExp(source, 'g'), '').replace(/^\s+/, '');
}

/**
 * Sets (or with `tag: null`, clears) the flag in a transaction's notes. A
 * transaction has at most one flag, so any existing flag tag is replaced. The
 * rest of the notes are left alone. Returns null when nothing is left.
 */
export function setSpendingFlag(
  notes: string | null | undefined,
  tag: string | null,
  flags: readonly SpendingFlag[],
): string | null {
  const rest = removeSpendingFlag(notes, flags);
  if (tag === null) {
    return rest === '' ? null : rest;
  }
  return rest === '' ? `#${tag}` : `${rest} #${tag}`;
}

/**
 * A rule action template (for a `set notes` action) that puts the flag's tag
 * in the notes, replacing any existing flag tag. It only uses helpers that
 * the rules engine already provides.
 */
export function makeSpendingFlagRuleTemplate(
  tag: string,
  flags: readonly SpendingFlag[],
): string {
  const source = flagTagSource(
    flags.some(flag => flag.tag === tag)
      ? flags
      : [...flags, { name: tag, tag, color: '' }],
  );
  return `{{regex (concat (replaceAll notes "/${source}/g" "") " #${tag}") "/^\\s+/" ""}}`;
}

const RULE_TEMPLATE_PATTERN =
  /^\{\{regex \(concat \(replaceAll notes "\/.*\/g" ""\) " #([A-Za-z0-9_-]+)"\) "\/\^\\s\+\/" ""\}\}$/;

/** The tag that a template made by `makeSpendingFlagRuleTemplate` sets. */
export function getSpendingFlagRuleTag(
  template: string | null | undefined,
): string | null {
  if (!template) {
    return null;
  }
  return RULE_TEMPLATE_PATTERN.exec(template)?.[1] ?? null;
}
