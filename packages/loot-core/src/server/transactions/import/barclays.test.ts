import { isBarclaysCsv, parseBarclaysCsv, splitBarclaysMemo } from './barclays';

const sampleRows = [
  '0,14/12/2026,00-00-00 00000000,-27.21,Card Purchase,Klarna*Ebay                 ON 13 DEC BCC',
  '0,11/12/2026,00-00-00 00000000,-400.00,Funds Transfer,JOSHUA BROWN              YOND59322 FT',
  '439374,10/12/2026,00-00-00 00000000,-17.80,Direct Debit,VODAFONE LTD            7099338635-1001 DDR',
  '0,07/12/2026,00-00-00 00000000,-175.33,Card Purchase,KLARNA* ARGOS UK  \tON 05 DEC BCC',
  '0,07/12/2026,00-00-00 00000000,100.00,Counter Credit,Jbrownolfactive            payout BGC',
];

const expected = [
  {
    date: '2026-12-14',
    payee_name: 'Klarna*Ebay',
    imported_payee: 'Klarna*Ebay',
    notes: 'ON 13 DEC BCC, Card Purchase',
    amount: -27.21,
  },
  {
    date: '2026-12-11',
    payee_name: 'JOSHUA BROWN',
    imported_payee: 'JOSHUA BROWN',
    notes: 'YOND59322 FT, Funds Transfer',
    amount: -400,
  },
  {
    date: '2026-12-10',
    payee_name: 'VODAFONE LTD',
    imported_payee: 'VODAFONE LTD',
    notes: '7099338635-1001 DDR, Direct Debit',
    amount: -17.8,
  },
  {
    date: '2026-12-07',
    payee_name: 'KLARNA* ARGOS UK',
    imported_payee: 'KLARNA* ARGOS UK',
    notes: 'ON 05 DEC BCC, Card Purchase',
    amount: -175.33,
  },
  {
    date: '2026-12-07',
    payee_name: 'Jbrownolfactive',
    imported_payee: 'Jbrownolfactive',
    notes: 'payout BGC, Counter Credit',
    amount: 100,
  },
];

describe('splitBarclaysMemo', () => {
  test('splits the payee from the reference on a run of spaces', () => {
    expect(
      splitBarclaysMemo('KLARNA* ARGOS UK           ON 05 DEC BCC'),
    ).toEqual({ payee: 'KLARNA* ARGOS UK', reference: 'ON 05 DEC BCC' });
  });

  test('splits the payee from the reference on a tab', () => {
    expect(splitBarclaysMemo('KLARNA* ARGOS UK\tON 05 DEC BCC')).toEqual({
      payee: 'KLARNA* ARGOS UK',
      reference: 'ON 05 DEC BCC',
    });
  });

  test('keeps a memo without a reference as the payee', () => {
    expect(splitBarclaysMemo('  INTEREST PAID ')).toEqual({
      payee: 'INTEREST PAID',
      reference: '',
    });
  });

  test('collapses whitespace inside the reference', () => {
    expect(splitBarclaysMemo('SHOP    REF  123   BCC')).toEqual({
      payee: 'SHOP',
      reference: 'REF 123 BCC',
    });
  });
});

describe('isBarclaysCsv', () => {
  test('detects a file with the Barclays header', () => {
    expect(
      isBarclaysCsv(
        ['Number,Date,Account,Amount,Subcategory,Memo', ...sampleRows].join(
          '\n',
        ),
      ),
    ).toBe(true);
  });

  test('detects a header with leading spaces', () => {
    expect(
      isBarclaysCsv(
        [
          ' Number, Date, Account, Amount, Subcategory, Memo',
          ...sampleRows,
        ].join('\r\n'),
      ),
    ).toBe(true);
  });

  test('detects a file without a header row', () => {
    expect(isBarclaysCsv(sampleRows.join('\n'))).toBe(true);
  });

  test('detects a file with a byte order mark', () => {
    expect(isBarclaysCsv('\ufeff' + sampleRows.join('\n'))).toBe(true);
  });

  test('ignores other CSV files', () => {
    expect(
      isBarclaysCsv(
        'Date,Payee,Notes,Amount\n2026-12-14,Shop,"a note",-27.21\n',
      ),
    ).toBe(false);
    expect(
      isBarclaysCsv('Date,Payee,Notes,Category,Amount,Balance\na,b,c,d,e,f\n'),
    ).toBe(false);
    expect(isBarclaysCsv('1,not a date,x,-1.00,y,z\n')).toBe(false);
    expect(isBarclaysCsv('')).toBe(false);
  });
});

describe('parseBarclaysCsv', () => {
  test('converts the sample rows', () => {
    expect(parseBarclaysCsv(sampleRows.join('\n'))).toEqual({
      transactions: expected,
      skipped: 0,
    });
  });

  test('skips the header row', () => {
    expect(
      parseBarclaysCsv(
        [
          ' Number, Date, Account, Amount, Subcategory, Memo',
          ...sampleRows,
        ].join('\r\n'),
      ),
    ).toEqual({ transactions: expected, skipped: 0 });
  });

  test('accepts two digit years and ISO dates', () => {
    const { transactions } = parseBarclaysCsv(
      [
        '0,14/12/26,00-00-00 00000000,-1.00,Card Purchase,A   REF',
        '0,2026-12-15,00-00-00 00000000,-2.00,Card Purchase,B   REF',
      ].join('\n'),
    );
    expect(transactions.map(t => t.date)).toEqual(['2026-12-14', '2026-12-15']);
  });

  test('strips thousands separators and pound signs from amounts', () => {
    const { transactions } = parseBarclaysCsv(
      '0,14/12/2026,00-00-00 00000000,"-£1,234.50",Card Purchase,A   REF',
    );
    expect(transactions[0].amount).toBe(-1234.5);
  });

  test('falls back to the subcategory when the memo is empty', () => {
    const { transactions } = parseBarclaysCsv(
      '0,14/12/2026,00-00-00 00000000,-1.00,Bank Charge,',
    );
    expect(transactions[0]).toMatchObject({
      payee_name: 'Bank Charge',
      notes: 'Bank Charge',
    });
  });

  test('counts short rows and unreadable amounts as skipped', () => {
    expect(
      parseBarclaysCsv(
        [
          'some,junk',
          '',
          '0,14/12/2026,00-00-00 00000000,abc,Card Purchase,A   REF',
          sampleRows[0],
        ].join('\n'),
      ),
    ).toEqual({ transactions: [expected[0]], skipped: 2 });
  });

  test('skips rows with an invalid date', () => {
    expect(
      parseBarclaysCsv('0,31/02/2026,00-00-00 00000000,-1.00,Card Purchase,A')
        .transactions,
    ).toEqual([]);
  });
});
