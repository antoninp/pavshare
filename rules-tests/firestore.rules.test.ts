/** firestore.rules, tried as each kind of login against each collection. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-pavshare',
    firestore: { rules: readFileSync(resolve(import.meta.dirname, '../firestore.rules'), 'utf8') },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

const profiles = {
  admin: { uid: 'admin', email: 'admin@example.com', role: 'admin' },
  manager: { uid: 'manager', email: 'manager@example.com', role: 'manager', roomId: 'room-m' },
  alex: { uid: 'alex', email: 'alex@example.com', role: 'room', roomId: 'room-a' },
  blair: { uid: 'blair', email: 'blair@example.com', role: 'room', roomId: 'room-b' },
  stranger: { uid: 'stranger', email: 'stranger@example.com', role: 'room' },
} as const;

type Who = keyof typeof profiles | 'nobody' | 'noProfile';

function as(who: Who) {
  if (who === 'nobody') return testEnv.unauthenticatedContext().firestore();
  return testEnv.authenticatedContext(who === 'noProfile' ? 'no-profile' : who).firestore();
}

const payment = (over: Record<string, unknown> = {}) => ({
  id: 'pay-1',
  periodId: 'water-oct',
  roomId: 'room-a',
  amountCents: 5_019,
  paidOn: '2026-10-25',
  status: 'claimed',
  recordedBy: 'alex',
  recordedAt: '2026-10-25T08:00:00Z',
  ...over,
});

const attachment = (over: Record<string, unknown> = {}) => ({
  id: 'file-1',
  periodId: 'water-oct',
  name: 'proof.jpg',
  contentType: 'image/jpeg',
  sizeBytes: 80_000,
  chunks: 1,
  uploadedBy: 'alex',
  uploadedAt: '2026-10-25T08:00:00Z',
  ...over,
});

const DAY = 24 * 60 * 60 * 1000;
const INVITE = 'invite-code-for-room-a-0001';
const EXPIRED = 'invite-code-long-gone-00001';
const ROOM_GONE = 'invite-code-room-removed-01';

const invite = (code: string, over: Record<string, unknown> = {}) => ({
  code,
  roomId: 'room-a',
  createdBy: 'manager',
  expiresAt: new Date(Date.now() + 7 * DAY),
  ...over,
});

async function seed({ claimed = true } = {}) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    if (claimed) {
      for (const profile of Object.values(profiles)) await db.doc(`users/${profile.uid}`).set(profile);
      await db.doc('meta/settings').set({ landlord: 'Landlord' });
      await db.doc('meta/houses').set({ houses: [{ id: 'main', name: 'Main' }] });
    }
    await db.doc('rooms/room-a').set({ id: 'room-a', name: 'Room A', houseId: 'main' });
    await db.doc('rooms/room-b').set({ id: 'room-b', name: 'Room B', houseId: 'main' });
    await db.doc('periods/water-oct').set({ id: 'water-oct', label: 'Water October 2026', status: 'published' });
    await db.doc('payments/pay-1').set(payment());
    await db.doc('payments/pay-b').set(payment({ id: 'pay-b', roomId: 'room-b', recordedBy: 'blair' }));
    await db.doc('payments/pay-by-manager').set(payment({ id: 'pay-by-manager', recordedBy: 'manager' }));
    await db.doc('payments/pay-rejected').set(payment({ id: 'pay-rejected', status: 'rejected' }));
    await db.doc('attachments/bill-1').set(attachment({ id: 'bill-1', name: 'bill.pdf', uploadedBy: 'manager' }));
    await db.doc('attachments/bill-1/chunks/0').set({ data: 'AAAA' });
    await db.doc(`invites/${INVITE}`).set(invite(INVITE));
    await db.doc(`invites/${EXPIRED}`).set(invite(EXPIRED, { expiresAt: new Date(Date.now() - DAY) }));
    await db.doc(`invites/${ROOM_GONE}`).set(invite(ROOM_GONE, { roomId: 'room-gone' }));
  });
}

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seed();
});

describe('reading', () => {
  it('lets members read every collection', async () => {
    for (const who of ['admin', 'manager', 'alex'] as const) {
      const db = as(who);
      await assertSucceeds(db.doc('users/blair').get());
      await assertSucceeds(db.doc('meta/settings').get());
      await assertSucceeds(db.doc('rooms/room-b').get());
      await assertSucceeds(db.doc('periods/water-oct').get());
      await assertSucceeds(db.doc('payments/pay-b').get());
      await assertSucceeds(db.doc('attachments/bill-1').get());
      await assertSucceeds(db.doc('attachments/bill-1/chunks/0').get());
    }
  });

  it('shows a stranger their own profile and nothing else', async () => {
    const db = as('stranger');
    await assertSucceeds(db.doc('users/stranger').get());
    await assertFails(db.doc('users/alex').get());
    await assertFails(db.doc('meta/settings').get());
    await assertFails(db.doc('rooms/room-a').get());
    await assertFails(db.doc('periods/water-oct').get());
    await assertFails(db.doc('payments/pay-1').get());
    await assertFails(db.doc('attachments/bill-1').get());
    await assertFails(db.doc('attachments/bill-1/chunks/0').get());
  });

  it('shows nothing to someone signed out, or signed in with no profile', async () => {
    for (const who of ['nobody', 'noProfile'] as const) {
      const db = as(who);
      await assertFails(db.doc('users/alex').get());
      await assertFails(db.doc('periods/water-oct').get());
      await assertFails(db.doc('payments/pay-1').get());
    }
  });

  it('denies anything not named in the rules', async () => {
    await assertFails(as('admin').doc('elsewhere/thing').get());
    await assertFails(as('admin').doc('elsewhere/thing').set({ a: 1 }));
  });
});

describe('signing up', () => {
  it('lets a new login create its own profile as a room with none assigned', async () => {
    await assertSucceeds(as('noProfile').doc('users/no-profile').set({ uid: 'no-profile', email: 'n@example.com', role: 'room' }));
  });

  it('never lets a new login choose its room or its role', async () => {
    const db = as('noProfile');
    await assertFails(db.doc('users/no-profile').set({ uid: 'no-profile', email: 'n@example.com', role: 'room', roomId: 'room-a' }));
    await assertFails(db.doc('users/no-profile').set({ uid: 'no-profile', email: 'n@example.com', role: 'manager' }));
    await assertFails(db.doc('users/no-profile').set({ uid: 'no-profile', email: 'n@example.com', role: 'admin' }));
  });

  it("never lets a login write someone else's profile", async () => {
    await assertFails(as('noProfile').doc('users/someone').set({ uid: 'someone', email: 's@example.com', role: 'room' }));
    await assertFails(as('noProfile').doc('users/someone').set({ uid: 'no-profile', email: 's@example.com', role: 'room' }));
  });

  it('lets the very first person claim an empty household as admin', async () => {
    await testEnv.clearFirestore();
    const db = as('noProfile');
    await assertSucceeds(db.doc('users/no-profile').set({ uid: 'no-profile', email: 'n@example.com', role: 'admin' }));
    await assertSucceeds(db.doc('meta/settings').set({ landlord: '' }));
  });
});

describe('profiles', () => {
  it('lets anyone change how they are shown, how to pay them, and when they last looked', async () => {
    const db = as('alex');
    await assertSucceeds(db.doc('users/alex').update({ displayName: 'Alex A', payTo: '12-3456', seenAt: '2026-10-25T08:00:00Z' }));
  });

  it('never lets anyone change their own role or room', async () => {
    const db = as('alex');
    await assertFails(db.doc('users/alex').update({ role: 'admin' }));
    await assertFails(db.doc('users/alex').update({ roomId: 'room-b' }));
    await assertFails(as('stranger').doc('users/stranger').update({ roomId: 'room-a' }));
  });

  it("never lets a room touch someone else's profile", async () => {
    await assertFails(as('alex').doc('users/blair').update({ displayName: 'Not Blair' }));
    await assertFails(as('alex').doc('users/blair').delete());
  });

  it('lets a manager put a login in a room and make it a manager', async () => {
    const db = as('manager');
    await assertSucceeds(db.doc('users/stranger').update({ roomId: 'room-a' }));
    await assertSucceeds(db.doc('users/blair').update({ role: 'manager' }));
  });

  it('never lets a manager make an admin, touch an admin, change anything else, or delete', async () => {
    const db = as('manager');
    await assertFails(db.doc('users/blair').update({ role: 'admin' }));
    await assertFails(db.doc('users/admin').update({ roomId: 'room-a' }));
    await assertFails(db.doc('users/blair').update({ displayName: 'Renamed' }));
    await assertFails(db.doc('users/blair').delete());
  });

  it('lets an admin change or delete any profile', async () => {
    const db = as('admin');
    await assertSucceeds(db.doc('users/blair').update({ role: 'manager', displayName: 'Blair B' }));
    await assertSucceeds(db.doc('users/stranger').delete());
  });
});

describe('household settings', () => {
  it('lets a manager edit the settings but never create or delete them', async () => {
    const db = as('manager');
    await assertSucceeds(db.doc('meta/settings').update({ landlord: 'Someone else' }));
    await assertFails(db.doc('meta/settings').delete());
    await assertFails(db.doc('meta/houses').update({ houses: [] }));
    await assertFails(db.doc('meta/other').set({ a: 1 }));
  });

  it('never lets a room write them, nor anyone once the household is claimed', async () => {
    await assertFails(as('alex').doc('meta/settings').update({ landlord: 'Me' }));
    await assertFails(as('stranger').doc('meta/settings').set({ landlord: 'Me' }));
    await assertFails(as('noProfile').doc('meta/settings').set({ landlord: 'Me' }));
  });

  it('lets an admin write them', async () => {
    await assertSucceeds(as('admin').doc('meta/houses').set({ houses: [] }));
  });
});

describe('rooms and bills', () => {
  it('lets a manager add and edit rooms but not delete one', async () => {
    const db = as('manager');
    await assertSucceeds(db.doc('rooms/room-c').set({ id: 'room-c', name: 'Room C', houseId: 'main' }));
    await assertSucceeds(db.doc('rooms/room-a').update({ name: 'Room A, upstairs' }));
    await assertFails(db.doc('rooms/room-a').delete());
  });

  it('lets an admin delete a room', async () => {
    await assertSucceeds(as('admin').doc('rooms/room-b').delete());
  });

  it('lets the people who run the bills write bills, and nobody else', async () => {
    await assertSucceeds(as('manager').doc('periods/water-oct').update({ status: 'draft' }));
    await assertSucceeds(as('admin').doc('periods/water-nov').set({ id: 'water-nov', status: 'draft' }));
    await assertFails(as('alex').doc('periods/water-oct').update({ status: 'draft' }));
    await assertFails(as('alex').doc('rooms/room-a').update({ name: 'Mine' }));
    await assertFails(as('stranger').doc('periods/water-nov').set({ id: 'water-nov' }));
  });
});

describe('payments', () => {
  it('lets a room record a payment for its own room', async () => {
    await assertSucceeds(as('alex').doc('payments/pay-new').set(payment({ id: 'pay-new' })));
  });

  it('never lets a room record one for another room, as someone else, settled, or for nothing', async () => {
    const db = as('alex');
    await assertFails(db.doc('payments/pay-new').set(payment({ id: 'pay-new', roomId: 'room-b' })));
    await assertFails(db.doc('payments/pay-new').set(payment({ id: 'pay-new', recordedBy: 'blair' })));
    await assertFails(db.doc('payments/pay-new').set(payment({ id: 'pay-new', status: 'confirmed' })));
    await assertFails(db.doc('payments/pay-new').set(payment({ id: 'pay-new', amountCents: 0 })));
    await assertFails(db.doc('payments/pay-new').set(payment({ id: 'pay-new', amountCents: '50.19' })));
  });

  it('never lets someone outside the household record a payment', async () => {
    await assertFails(as('stranger').doc('payments/pay-new').set(payment({ id: 'pay-new', roomId: null, recordedBy: 'stranger' })));
    await assertFails(as('noProfile').doc('payments/pay-new').set(payment({ id: 'pay-new', roomId: null, recordedBy: 'no-profile' })));
    await assertFails(as('nobody').doc('payments/pay-new').set(payment({ id: 'pay-new' })));
  });

  it('lets a room move or split a payment it recorded, still unchecked', async () => {
    const db = as('alex');
    await assertSucceeds(db.doc('payments/pay-1').update({ periodId: 'merc-oct' }));
    await assertSucceeds(db.doc('payments/pay-1').update({ amountCents: 2_000, transferId: 't-1', transferCents: 5_019 }));
  });

  it('never lets a room change anything else, or a payment that is not its own to fix', async () => {
    const db = as('alex');
    await assertFails(db.doc('payments/pay-1').update({ status: 'confirmed' }));
    await assertFails(db.doc('payments/pay-1').update({ roomId: 'room-b' }));
    await assertFails(db.doc('payments/pay-1').update({ amountCents: 0 }));
    await assertFails(db.doc('payments/pay-b').update({ periodId: 'merc-oct' }));
    await assertFails(db.doc('payments/pay-by-manager').update({ periodId: 'merc-oct' }));
    await assertFails(db.doc('payments/pay-rejected').update({ periodId: 'merc-oct' }));
    await assertFails(db.doc('payments/pay-1').delete());
  });

  it('lets the people who run the bills correct, reject or delete any payment', async () => {
    await assertSucceeds(as('manager').doc('payments/pay-b').update({ status: 'rejected', reviewNote: 'Never arrived' }));
    await assertSucceeds(as('manager').doc('payments/pay-new').set(payment({ id: 'pay-new', roomId: 'room-b', recordedBy: 'manager' })));
    await assertSucceeds(as('admin').doc('payments/pay-1').delete());
  });
});

describe('files', () => {
  it("lets a room attach a screenshot to its own room's payment", async () => {
    await assertSucceeds(as('alex').doc('attachments/proof-1').set(attachment({ id: 'proof-1', paymentId: 'pay-1' })));
  });

  it('never lets a room add a bill file, proof for another room, a landlord receipt, or as someone else', async () => {
    const db = as('alex');
    await assertFails(db.doc('attachments/proof-1').set(attachment({ id: 'proof-1' })));
    await assertFails(db.doc('attachments/proof-1').set(attachment({ id: 'proof-1', paymentId: 'pay-b' })));
    await assertFails(db.doc('attachments/proof-1').set(attachment({ id: 'proof-1', paymentId: 'pay-1', receipt: true })));
    await assertFails(db.doc('attachments/proof-1').set(attachment({ id: 'proof-1', paymentId: 'pay-1', uploadedBy: 'blair' })));
    await assertFails(db.doc('attachments/bill-1').update({ name: 'renamed.pdf' }));
    await assertFails(db.doc('attachments/bill-1').delete());
  });

  it("lets members add a file's bytes, but only the people who run the bills replace or remove them", async () => {
    await assertSucceeds(as('alex').doc('attachments/proof-1/chunks/0').set({ data: 'BBBB' }));
    await assertFails(as('alex').doc('attachments/bill-1/chunks/0').set({ data: 'CCCC' }));
    await assertFails(as('alex').doc('attachments/bill-1/chunks/0').delete());
    await assertFails(as('stranger').doc('attachments/proof-1/chunks/0').set({ data: 'BBBB' }));
    await assertSucceeds(as('manager').doc('attachments/bill-1/chunks/0').set({ data: 'CCCC' }));
    await assertSucceeds(as('admin').doc('attachments/bill-1/chunks/0').delete());
  });

  it('lets the people who run the bills add and remove files', async () => {
    await assertSucceeds(as('manager').doc('attachments/bill-2').set(attachment({ id: 'bill-2', uploadedBy: 'manager' })));
    await assertSucceeds(as('admin').doc('attachments/bill-1').delete());
  });
});

describe('invite links', () => {
  const fresh = 'invite-code-made-just-now-1';

  it('lets the people who run the bills make, list and stop invite links', async () => {
    await assertSucceeds(as('manager').doc(`invites/${fresh}`).set(invite(fresh, { roomId: 'room-b' })));
    await assertSucceeds(as('admin').collection('invites').get());
    await assertSucceeds(as('manager').doc(`invites/${INVITE}`).delete());
  });

  it('lets whoever holds a link read that one invite, signed in', async () => {
    await assertSucceeds(as('stranger').doc(`invites/${INVITE}`).get());
    await assertSucceeds(as('noProfile').doc(`invites/${INVITE}`).get());
    await assertFails(as('nobody').doc(`invites/${INVITE}`).get());
  });

  it('never lets anyone else make, list or stop one', async () => {
    await assertFails(as('alex').doc(`invites/${fresh}`).set(invite(fresh, { createdBy: 'alex' })));
    await assertFails(as('stranger').doc(`invites/${fresh}`).set(invite(fresh, { createdBy: 'stranger' })));
    await assertFails(as('alex').collection('invites').get());
    await assertFails(as('stranger').collection('invites').get());
    await assertFails(as('alex').doc(`invites/${INVITE}`).delete());
    await assertFails(as('stranger').doc(`invites/${INVITE}`).update({ roomId: 'room-b' }));
  });

  it('never accepts a guessable, long-lived, mislabelled or roomless invite', async () => {
    const db = as('manager');
    await assertFails(db.doc('invites/short').set(invite('short')));
    await assertFails(db.doc(`invites/${fresh}`).set(invite(fresh, { expiresAt: new Date(Date.now() + 30 * DAY) })));
    await assertFails(db.doc(`invites/${fresh}`).set(invite(fresh, { expiresAt: '2099-01-01' })));
    await assertFails(db.doc(`invites/${fresh}`).set(invite(fresh, { createdBy: 'admin' })));
    await assertFails(db.doc(`invites/${fresh}`).set(invite(fresh, { code: INVITE })));
    await assertFails(db.doc(`invites/${fresh}`).set(invite(fresh, { roomId: 'room-gone' })));
    await assertFails(db.doc(`invites/${fresh}`).set(invite(fresh, { role: 'manager' })));
  });

  it("puts a login that is in no room yet into the invite's room", async () => {
    await assertSucceeds(as('stranger').doc('users/stranger').update({ roomId: 'room-a', inviteId: INVITE }));
    await assertSucceeds(as('stranger').doc('periods/water-oct').get());
  });

  it('never lets an invite move someone already in a room, pick another room, or work once it is gone', async () => {
    const db = as('stranger');
    await assertFails(as('alex').doc('users/alex').update({ roomId: 'room-a', inviteId: INVITE }));
    await assertFails(db.doc('users/stranger').update({ roomId: 'room-b', inviteId: INVITE }));
    await assertFails(db.doc('users/stranger').update({ roomId: 'room-a', inviteId: EXPIRED }));
    await assertFails(db.doc('users/stranger').update({ roomId: 'room-gone', inviteId: ROOM_GONE }));
    await assertFails(db.doc('users/stranger').update({ roomId: 'room-a', inviteId: 'invite-code-never-made-0001' }));
    await assertFails(db.doc('users/stranger').update({ roomId: 'room-a', inviteId: INVITE, role: 'manager' }));
    await assertFails(db.doc('users/stranger').update({ roomId: 'room-a' }));
  });
});
