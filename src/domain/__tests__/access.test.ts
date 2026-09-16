import { describe, expect, it } from 'vitest';
import { accessFor, canEditPeriod, collectsBill } from '../access';

describe('accessFor', () => {
  it('gives an admin everything, with or without admin mode', () => {
    for (const adminMode of [false, true]) {
      expect(accessFor('admin', adminMode)).toMatchObject({
        runBills: true,
        unlocked: true,
        managePeople: true,
        manageAdmins: true,
      });
    }
  });

  it('lets a manager run the bills but keeps the riskier parts locked', () => {
    expect(accessFor('manager', false)).toEqual({
      runBills: true,
      unlocked: false,
      managePeople: true,
      manageAdmins: false,
      hasAdminMode: true,
    });
  });

  it('lets a manager put people in rooms, but never hands over the admin role', () => {
    expect(accessFor('manager', true)).toMatchObject({ managePeople: true, manageAdmins: false });
  });

  it('gives a room, or a login with no profile yet, nothing to run', () => {
    for (const role of ['room', undefined] as const) {
      expect(accessFor(role, true)).toEqual({
        runBills: false,
        unlocked: false,
        managePeople: false,
        manageAdmins: false,
        hasAdminMode: false,
      });
    }
  });
});

describe('collectsBill', () => {
  const manager = accessFor('manager', false);

  it('gives a bill to the manager it names, and not to the other one', () => {
    expect(collectsBill(manager, { collectorUid: 'ruby' }, 'ruby')).toBe(true);
    expect(collectsBill(manager, { collectorUid: 'wren' }, 'ruby')).toBe(false);
  });

  it('leaves a bill naming nobody to any manager or admin', () => {
    expect(collectsBill(manager, {}, 'ruby')).toBe(true);
    expect(collectsBill(accessFor('admin', false), {}, 'remy')).toBe(true);
  });

  it('never makes a room a collector, even of a bill naming it', () => {
    expect(collectsBill(accessFor('room', false), {}, 'otis')).toBe(false);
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

  it('never locks an admin out, and never lets a room in', () => {
    expect(canEditPeriod(accessFor('admin', false), { status: 'closed' })).toBe(true);
    expect(canEditPeriod(accessFor('room', true), { status: 'draft' })).toBe(false);
  });
});
