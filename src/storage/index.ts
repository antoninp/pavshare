/** Picks the backend once, at startup. */

import type { Backend } from './backend';
import { DemoBackend } from './demoBackend';
import { isFirebaseConfigured, localOnly } from './firebaseConfig';

let instance: Backend | null = null;

export function getBackend(): Backend {
  if (instance) return instance;
  instance = new DemoBackend(localOnly ?? 'demo');
  return instance;
}

export async function initBackend(): Promise<Backend> {
  if (instance) return instance;
  if (isFirebaseConfigured) {
    try {
      const { FirebaseBackend } = await import('./firebaseBackend');
      instance = new FirebaseBackend();
      return instance;
    } catch (error) {
      console.error('Firebase failed to start, falling back to demo mode:', error);
    }
  }
  instance = new DemoBackend(localOnly ?? 'demo');
  return instance;
}

export { isFirebaseConfigured, localOnly };
export type { Backend } from './backend';
export { newId } from './backend';
export { DemoBackend } from './demoBackend';
