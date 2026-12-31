import { send } from '@actual-app/core/platform/client/connection';

export type PdfTextItem = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

// Items whose baselines are within this fraction of the text height of
// each other belong to the same line.
const LINE_TOLERANCE = 0.5;
// A gap wider than this many average characters separates two columns.
const COLUMN_GAP_CHARS = 1.5;

function getCharWidth(item: PdfTextItem): number {
  return item.text.length > 0 && item.width > 0
    ? item.width / item.text.length
    : item.height * 0.5;
}

/**
 * Rebuilds the lines of a PDF page from its positioned text items, the way
 * `pdftotext -layout` does: items are grouped by their vertical position
 * and ordered left to right, and wide horizontal gaps become runs of
 * spaces so that columns stay apart.
 */
export function textItemsToLines(items: PdfTextItem[]): string[] {
  const sorted = items
    .filter(item => item.text.trim() !== '')
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: PdfTextItem[][] = [];
  for (const item of sorted) {
    const line = lines.at(-1);
    const tolerance = Math.max(item.height, 1) * LINE_TOLERANCE;
    if (line && Math.abs(line[0].y - item.y) <= tolerance) {
      line.push(item);
    } else {
      lines.push([item]);
    }
  }

  return lines.map(line => {
    let text = '';
    let previous: PdfTextItem | null = null;

    for (const item of [...line].sort((a, b) => a.x - b.x)) {
      if (previous) {
        const gap = item.x - (previous.x + previous.width);
        const charWidth = getCharWidth(previous);
        if (gap > charWidth * COLUMN_GAP_CHARS) {
          text += ' '.repeat(Math.max(2, Math.round(gap / charWidth)));
        } else if (
          gap > charWidth * 0.2 &&
          !text.endsWith(' ') &&
          !item.text.startsWith(' ')
        ) {
          text += ' ';
        }
      }
      text += item.text;
      previous = item;
    }

    return text.trimEnd();
  });
}

/** Whether reading a PDF failed because it needs a password. */
export function isPdfPasswordError(error: unknown): boolean {
  return error instanceof Error && error.name === 'PasswordException';
}

/**
 * Extracts the text of an uploaded PDF file, entirely on this device.
 */
export async function extractPdfText(filepath: string): Promise<string> {
  const [pdfjs, { default: workerSrc }, data] = await Promise.all([
    // The legacy build runs on older browsers (older iOS Safari especially),
    // where the default build fails to start
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    send('transactions-read-file', { filepath }),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

  const loadingTask = pdfjs.getDocument({ data });
  try {
    const pdf = await loadingTask.promise;
    const lines: string[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const items = content.items.flatMap(item =>
        'str' in item
          ? [
              {
                text: item.str,
                x: item.transform[4],
                y: item.transform[5],
                width: item.width,
                height: item.height,
              },
            ]
          : [],
      );
      lines.push(...textItemsToLines(items));
    }

    return lines.join('\n');
  } finally {
    await loadingTask.destroy();
  }
}
