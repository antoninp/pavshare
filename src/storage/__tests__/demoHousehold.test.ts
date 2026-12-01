import { describe, expect, it } from 'vitest';
import { computePeriod } from '../../domain/calc';
import { buildDemoHousehold } from '../demoHousehold';

const { data, files } = buildDemoHousehold();

function bill(id: string) {
  const period = data.periods.find((p) => p.id === id)!;
  return computePeriod(period, data.rooms, data.payments, period.collectorRoom?.roomId);
}

function statement(periodId: string, roomId: string) {
  return bill(periodId).statements.find((s) => s.roomId === roomId)!;
}

describe('the demo household', () => {
  it('is made up: nothing in it comes from the example household, its people or its landlord', () => {
    const everything = JSON.stringify(data) + Object.values(files).join('');
    for (const real of ['Ruby', 'Wren', 'Marlo', 'Tessa', 'Hugo', 'Otis', '5000000001']) {
      expect(everything).not.toContain(real);
    }
  });

  it('has a picture behind every bill, screenshot and receipt', () => {
    for (const attachment of data.attachments) {
      expect(files[attachment.id]).toMatch(/^<svg/);
    }
    for (const payment of data.payments) {
      expect(data.attachments.some((a) => a.paymentId === payment.id)).toBe(true);
    }
    for (const period of data.periods) {
      expect(data.attachments.some((a) => a.periodId === period.id && !a.paymentId && !a.receipt)).toBe(true);
    }
  });

  it('has the bills up to September collected and paid on', () => {
    for (const period of data.periods.filter((p) => /-(6|7|8|9)$/.test(p.id))) {
      expect(bill(period.id).statements.every((s) => s.settled)).toBe(true);
      expect(period.settlement).toBeDefined();
    }
  });

  it('charges Jules only from moving in, part way through July', () => {
    expect(statement('demo-power-6', 'room-jules')?.totalDueCents ?? 0).toBe(0);
    const july = statement('demo-power-8', 'room-jules');
    const leo = statement('demo-power-8', 'room-leo');
    expect(july.totalDueCents).toBeGreaterThan(0);
    expect(july.totalDueCents).toBeLessThan(leo.totalDueCents * 2);
  });

  it('counts Tom rounding down as paid, and shows what he is short', () => {
    const tom = statement('demo-water-9', 'room-tom');
    expect(tom.settled).toBe(true);
    expect(tom.shortCents).toBeGreaterThan(0);
    expect(tom.shortCents).toBeLessThan(100);
  });

  it('keeps Jules owing October water, the payment that never arrived', () => {
    expect(data.payments.find((p) => p.id === 'demo-water-10-pay-room-jules')?.status).toBe('rejected');
    expect(statement('demo-water-10', 'room-jules').settled).toBe(false);
  });

  it("ties Maya's one transfer to both November bills", () => {
    const transfer = data.payments.filter((p) => p.transferId === 'demo-transfer-maya-11');
    expect(transfer.map((p) => p.periodId).sort()).toEqual(['demo-power-11', 'demo-water-11']);
    expect(transfer[0]!.transferCents).toBe(transfer[0]!.amountCents + transfer[1]!.amountCents);
  });

  it('leaves the latest bills still collecting, so there is something to show', () => {
    expect(bill('demo-power-11').outstandingCents).toBeGreaterThan(0);
    expect(bill('demo-water-11').outstandingCents).toBeGreaterThan(0);
    expect(data.periods.find((p) => p.id === 'demo-power-10')?.settlement).toBeUndefined();
  });

  it('fits in the browser with room to spare for files added on the day', () => {
    const bytes = JSON.stringify(data).length + Object.values(files).reduce((sum, svg) => sum + svg.length * 1.4, 0);
    expect(bytes).toBeLessThan(1_500_000);
  });
});
