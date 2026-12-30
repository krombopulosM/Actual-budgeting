import { isBankStatementFormat } from './bank-statement';
import { parseFile } from './parse-file';

const barclaysFile = __dirname + '/../../../mocks/files/barclays.csv';

const yonderText = [
  'Yonder',
  'Statement date: 05 Jan 2027',
  '06 Dec      TESCO STORES 2345 DARTFORD           23 pts     £23.45',
  '10 Dec      PAYMENT RECEIVED - THANK YOU                    -£512.40',
].join('\n');

describe('isBankStatementFormat', () => {
  test('recognises the bank statement formats', () => {
    expect(isBankStatementFormat('barclays')).toBe(true);
    expect(isBankStatementFormat('yonder')).toBe(true);
    expect(isBankStatementFormat('csv')).toBe(false);
    expect(isBankStatementFormat('ofx')).toBe(false);
  });
});

describe('parseFile with bank statements', () => {
  test('converts a Barclays CSV when detection is enabled', async () => {
    const { errors, transactions, format } = await parseFile(barclaysFile, {
      detectBankStatement: true,
      // The saved options of a regular CSV import must not get in the way
      hasHeaderRow: true,
      skipStartLines: 2,
      delimiter: ';',
    });

    expect(errors).toEqual([]);
    expect(format).toBe('barclays');
    expect(transactions).toHaveLength(5);
    expect(transactions?.[0]).toEqual({
      date: '2026-12-14',
      payee_name: 'Klarna*Ebay',
      imported_payee: 'Klarna*Ebay',
      notes: 'ON 13 DEC BCC, Card Purchase',
      amount: -27.21,
    });
    expect(transactions?.[3]).toMatchObject({
      payee_name: 'KLARNA* ARGOS UK',
      notes: 'ON 05 DEC BCC, Card Purchase',
    });
  });

  test('parses a Barclays CSV as a regular CSV when detection is off', async () => {
    const { errors, transactions, format } = await parseFile(barclaysFile, {
      hasHeaderRow: false,
    });

    expect(errors).toEqual([]);
    expect(format).toBeUndefined();
    expect(transactions).toHaveLength(5);
    expect(transactions?.[0]).toEqual([
      '0',
      '14/12/2026',
      '00-00-00 00000000',
      '-27.21',
      'Card Purchase',
      'Klarna*Ebay                 ON 13 DEC BCC',
    ]);
  });

  test('leaves other CSV files to the regular parser', async () => {
    const { transactions, format } = await parseFile(
      __dirname + '/../../../mocks/files/utf-8-bom.csv',
      { detectBankStatement: true, hasHeaderRow: true },
    );

    expect(format).toBeUndefined();
    expect(transactions?.length).toBeGreaterThan(0);
  });

  test('converts the text of a Yonder PDF statement', async () => {
    const { errors, transactions, format } = await parseFile('file.pdf', {
      detectBankStatement: true,
      pdfText: yonderText,
    });

    expect(errors).toEqual([]);
    expect(format).toBe('yonder');
    expect(transactions).toHaveLength(2);
    expect(transactions?.[1]).toMatchObject({
      payee_name: 'PAYMENT RECEIVED - THANK YOU',
      amount: 512.4,
    });
  });

  test('rejects a PDF that is not a Yonder statement', async () => {
    const { errors, transactions } = await parseFile('file.pdf', {
      detectBankStatement: true,
      pdfText: 'Some other bank\n06 Dec   SHOP   £1.00',
    });

    expect(transactions).toEqual([]);
    expect(errors[0].message).toMatch(/only Yonder/);
  });

  test('rejects PDF files when detection is off', async () => {
    const { errors } = await parseFile('file.pdf', { pdfText: yonderText });

    expect(errors[0].message).toBe('Invalid file type');
  });
});
