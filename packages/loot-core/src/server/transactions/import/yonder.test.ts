import { isYonderStatement, parseYonderStatement } from './yonder';

const today = new Date(2027, 0, 10);

const statement = [
  'Yonder',
  'Statement date: 05 Jan 2027',
  '06 Dec      TESCO STORES 2345 DARTFORD           23 pts     £23.45',
  '10 Dec      PAYMENT RECEIVED - THANK YOU                    -£512.40',
  '15 Dec      AMAZON REFUND                                   £5.00 CR',
  '20 Dec      STEAM PURCHASE  USD 15.00                       £11.87',
  '02 Jan      PRET A MANGER                         4 pts     £4.20',
  'New balance                                   £398.15',
  '01/11/2026  02/11/2026   Lidl GB Dartford   15.32',
].join('\n');

function parseLine(line: string) {
  return parseYonderStatement(`Statement date: 05 Jan 2027\n${line}`, today);
}

describe('isYonderStatement', () => {
  test('detects statement text that mentions Yonder', () => {
    expect(isYonderStatement(statement)).toBe(true);
    expect(isYonderStatement('YONDER TECHNOLOGY LTD')).toBe(true);
  });

  test('ignores other text', () => {
    expect(isYonderStatement('Some other bank\n06 Dec  SHOP  £1.00')).toBe(
      false,
    );
  });
});

describe('parseYonderStatement', () => {
  test('converts the sample statement', () => {
    expect(parseYonderStatement(statement, today).transactions).toEqual([
      {
        date: '2026-12-06',
        payee_name: 'TESCO STORES 2345 DARTFORD',
        imported_payee: 'TESCO STORES 2345 DARTFORD',
        notes: '',
        amount: -23.45,
      },
      {
        date: '2026-12-10',
        payee_name: 'PAYMENT RECEIVED - THANK YOU',
        imported_payee: 'PAYMENT RECEIVED - THANK YOU',
        notes: '',
        amount: 512.4,
      },
      {
        date: '2026-12-15',
        payee_name: 'AMAZON REFUND',
        imported_payee: 'AMAZON REFUND',
        notes: '',
        amount: 5,
      },
      {
        date: '2026-12-20',
        payee_name: 'STEAM PURCHASE',
        imported_payee: 'STEAM PURCHASE',
        notes: 'USD 15.00',
        amount: -11.87,
      },
      {
        date: '2027-01-02',
        payee_name: 'PRET A MANGER',
        imported_payee: 'PRET A MANGER',
        notes: '',
        amount: -4.2,
      },
      {
        date: '2026-11-01',
        payee_name: 'Lidl GB Dartford',
        imported_payee: 'Lidl GB Dartford',
        notes: '',
        amount: -15.32,
      },
    ]);
  });

  test('drops reward points from the payee', () => {
    expect(
      parseLine('06 Dec      TESCO STORES 2345 DARTFORD   23 pts   £23.45')
        .transactions[0],
    ).toMatchObject({
      date: '2026-12-06',
      payee_name: 'TESCO STORES 2345 DARTFORD',
      amount: -23.45,
    });
  });

  test('treats a signed amount as a payment to the card', () => {
    expect(
      parseLine('10 Dec      PAYMENT RECEIVED - THANK YOU     -£512.40')
        .transactions[0],
    ).toMatchObject({ date: '2026-12-10', amount: 512.4 });
  });

  test('treats a CR amount as a refund', () => {
    expect(
      parseLine('15 Dec      AMAZON REFUND          £5.00 CR').transactions[0],
    ).toMatchObject({ amount: 5 });
  });

  test('treats a DR amount as spending even for refund wording', () => {
    expect(
      parseLine('15 Dec      REFUND REVERSED        £5.00 DR').transactions[0],
    ).toMatchObject({ amount: -5 });
  });

  test('moves a foreign currency amount into the notes', () => {
    expect(
      parseLine('20 Dec      STEAM PURCHASE  USD 15.00         £11.87')
        .transactions[0],
    ).toMatchObject({
      payee_name: 'STEAM PURCHASE',
      notes: 'USD 15.00',
      amount: -11.87,
    });
  });

  test('uses the statement year for months up to the statement month', () => {
    expect(
      parseLine('02 Jan      PRET A MANGER        4 pts     £4.20')
        .transactions[0],
    ).toMatchObject({ date: '2027-01-02', amount: -4.2 });
  });

  test('skips summary lines', () => {
    const result = parseLine('New balance                    £398.15');
    expect(result.transactions).toEqual([]);
    expect(result.skipped).toEqual([
      {
        reason: 'no date at start',
        line: 'New balance                    £398.15',
      },
    ]);

    expect(
      parseLine('05 Jan      Closing balance            £398.15').skipped,
    ).toEqual([
      {
        reason: 'summary line',
        line: '05 Jan      Closing balance            £398.15',
      },
    ]);
  });

  test('uses the first of two leading dates', () => {
    expect(
      parseLine('01/11/2026  02/11/2026   Lidl GB Dartford   15.32')
        .transactions[0],
    ).toMatchObject({ date: '2026-11-01', amount: -15.32 });
  });

  test('falls back to the current year without a statement date', () => {
    expect(
      parseYonderStatement('06 Dec   SHOP   £1.00', new Date(2026, 11, 30))
        .transactions[0],
    ).toMatchObject({ date: '2026-12-06' });
  });

  test('ignores far-future dates such as the card expiry', () => {
    expect(
      parseYonderStatement(
        'Card expires 01 Mar 2031\nStatement date: 05 Jan 2027\n06 Dec   SHOP   £1.00',
        today,
      ).transactions[0],
    ).toMatchObject({ date: '2026-12-06' });
  });

  test('skips lines with a date but no amount or an impossible date', () => {
    expect(parseLine('06 Dec   SHOP').skipped).toEqual([
      { reason: 'no amount', line: '06 Dec   SHOP' },
    ]);
    expect(parseLine('31 Nov   SHOP   £1.00').skipped).toEqual([
      { reason: 'bad date', line: '31 Nov   SHOP   £1.00' },
    ]);
  });

  test('reads thousands separators and unicode minus signs', () => {
    expect(
      parseLine('10 Dec   BIG SHOP   £1,234.56').transactions[0].amount,
    ).toBe(-1234.56);
    expect(
      parseLine('10 Dec   PAYMENT FROM BANK   −£1,000.00').transactions[0]
        .amount,
    ).toBe(1000);
  });
});
