import { describe, expect, it } from 'vitest';
import { accessFor, canEditPeriod, collectsBill, runsBill } from '../access';

describe('accessFor', () => {
  it('gives an admin everything, with or without admin mode', () => {
    for (const adminMode of [false, true]) {
      expect(accessFor('admin', adminMode)).toMatchObject({
        runBills: true,
        allBills: true,
        unlocked: true,
        managePeople: true,
      });
    }
  });

  it('lets a manager run every bill but keeps the riskier parts locked', () => {
    expect(accessFor('manager', false)).toEqual({
      runBills: true,
      allBills: true,
      unlocked: false,
      managePeople: false,
      hasAdminMode: true,
    });
  });

  it('unlocks a manager in admin mode, but never hands over rooms and roles', () => {
    expect(accessFor('manager', true)).toMatchObject({ unlocked: true, managePeople: false });
  });

  it('lets a collector run bills, but not every bill', () => {
    expect(accessFor('collector', false)).toEqual({
      runBills: true,
      allBills: false,
      unlocked: false,
      managePeople: false,
      hasAdminMode: true,
    });
  });

  it('gives a room, or a login with no profile yet, nothing to run', () => {
    for (const role of ['room', undefined] as const) {
      expect(accessFor(role, true)).toEqual({
        runBills: false,
        allBills: false,
        unlocked: false,
        managePeople: false,
        hasAdminMode: false,
      });
    }
  });
});

describe('whose bill it is', () => {
  const rubys = { collectorUid: 'ruby' };
  const wrens = { collectorUid: 'wren' };
  const unassigned = {};

  it('keeps a collector to the bills they collect', () => {
    const wren = accessFor('collector', true);
    expect(runsBill(wren, wrens, 'wren')).toBe(true);
    expect(runsBill(wren, rubys, 'wren')).toBe(false);
    expect(runsBill(wren, unassigned, 'wren')).toBe(false);
  });

  it("lets a manager run anyone's bill, but only collect their own", () => {
    const ruby = accessFor('manager', false);
    expect(runsBill(ruby, wrens, 'ruby')).toBe(true);
    expect(collectsBill(ruby, rubys, 'ruby')).toBe(true);
    expect(collectsBill(ruby, wrens, 'ruby')).toBe(false);
  });

  it('leaves a bill with nobody named to whoever runs every bill', () => {
    expect(collectsBill(accessFor('manager', false), unassigned, 'ruby')).toBe(true);
    expect(collectsBill(accessFor('collector', false), unassigned, 'wren')).toBe(false);
  });

  it('never lets a room run a bill, even one naming it', () => {
    expect(runsBill(accessFor('room', true), { collectorUid: 'otis' }, 'otis')).toBe(false);
  });
});

describe('canEditPeriod', () => {
  const manager = accessFor('manager', false);
  const managerUnlocked = accessFor('manager', true);

  it('leaves drafts open to a manager', () => {
    expect(canEditPeriod(manager, { status: 'draft' })).toBe(true);
  });

  it('locks published and closed bills until admin mode is on', () => {
    expect(canEditPeriod(manager, { status: 'published' })).toBe(false);
    expect(canEditPeriod(manager, { status: 'closed' })).toBe(false);
    expect(canEditPeriod(managerUnlocked, { status: 'published' })).toBe(true);
    expect(canEditPeriod(managerUnlocked, { status: 'closed' })).toBe(true);
  });

  it("opens a collector's own drafts and nobody else's", () => {
    const wren = accessFor('collector', false);
    expect(canEditPeriod(wren, { status: 'draft', collectorUid: 'wren' }, 'wren')).toBe(true);
    expect(canEditPeriod(wren, { status: 'draft', collectorUid: 'ruby' }, 'wren')).toBe(false);
  });

  it('never locks an admin out, and never lets a room in', () => {
    expect(canEditPeriod(accessFor('admin', false), { status: 'closed' })).toBe(true);
    expect(canEditPeriod(accessFor('room', true), { status: 'draft' })).toBe(false);
  });
});
