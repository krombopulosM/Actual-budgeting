import { textItemsToLines } from './pdfText';
import type { PdfTextItem } from './pdfText';

function item(text: string, x: number, y: number): PdfTextItem {
  return { text, x, y, width: text.length * 5, height: 10 };
}

describe('textItemsToLines', () => {
  it('groups items by vertical position, top to bottom', () => {
    expect(
      textItemsToLines([
        item('second line', 10, 700),
        item('first line', 10, 720),
      ]),
    ).toEqual(['first line', 'second line']);
  });

  it('orders the items of a line from left to right', () => {
    expect(
      textItemsToLines([
        item('£23.45', 400, 700),
        item('06 Dec', 10, 700),
        item('TESCO STORES', 80, 700.4),
      ]),
    ).toEqual([
      expect.stringMatching(/^06 Dec\s{2,}TESCO STORES\s{2,}£23\.45$/),
    ]);
  });

  it('joins adjacent items without widening the gap', () => {
    expect(
      textItemsToLines([item('TESCO', 10, 700), item('STORES', 40, 700)]),
    ).toEqual(['TESCO STORES']);
    expect(
      textItemsToLines([item('TES', 10, 700), item('CO', 25, 700)]),
    ).toEqual(['TESCO']);
  });

  it('ignores empty items', () => {
    expect(textItemsToLines([item(' ', 10, 700), item('', 10, 680)])).toEqual(
      [],
    );
  });
});
