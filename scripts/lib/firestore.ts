/** Reading and writing every document in the live database over Firestore's REST API, for the nightly backup and for restoring one. */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  fromFirestoreFields,
  toFirestoreFields,
  type FirestoreValue,
} from '../../src/backup/firestoreValues';
import type { Documents } from '../../src/backup/household';

export const PROJECT = process.env.FIREBASE_PROJECT ?? 'pavshare-example';
const ROOT = `projects/${PROJECT}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1';

export function accessToken(): string {
  if (process.env.GOOGLE_ACCESS_TOKEN) return process.env.GOOGLE_ACCESS_TOKEN;
  execSync('npx --yes firebase-tools@15 projects:list', { stdio: 'ignore' });
  const config = JSON.parse(
    readFileSync(join(homedir(), '.config', 'configstore', 'firebase-tools.json'), 'utf8'),
  ) as { tokens?: { access_token?: string } };
  const token = config.tokens?.access_token;
  if (!token) throw new Error('Not signed in. Run `npx firebase-tools login` first.');
  return token;
}

export async function call<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers },
    });
    if (response.ok) return (await response.json()) as T;
    if ((response.status === 429 || response.status >= 500) && attempt < 5) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      continue;
    }
    throw new Error(`${init.method ?? 'GET'} ${url} failed: ${response.status} ${await response.text()}`);
  }
}

async function collectionIds(token: string, parent: string): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await call<{ collectionIds?: string[]; nextPageToken?: string }>(
      token,
      `${API}/${ROOT}${parent ? `/${parent}` : ''}:listCollectionIds`,
      { method: 'POST', body: JSON.stringify({ pageSize: 100, pageToken }) },
    );
    ids.push(...(page.collectionIds ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return ids;
}

interface RestDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

async function listCollection(token: string, path: string): Promise<Array<[string, RestDocument]>> {
  const found: Array<[string, RestDocument]> = [];
  const pageSize = path.endsWith('/chunks') ? 5 : 100;
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ pageSize: String(pageSize), ...(pageToken ? { pageToken } : {}) });
    const page = await call<{ documents?: RestDocument[]; nextPageToken?: string }>(
      token,
      `${API}/${ROOT}/${path}?${query}`,
    );
    for (const document of page.documents ?? []) {
      found.push([document.name.slice(ROOT.length + 1), document]);
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return found;
}

export async function readAllDocuments(token: string): Promise<Documents> {
  const documents: Documents = {};
  const visit = async (collectionPath: string): Promise<void> => {
    const listed = await listCollection(token, collectionPath);
    for (const [path, document] of listed) documents[path] = fromFirestoreFields(document.fields ?? {});
    for (let start = 0; start < listed.length; start += 8) {
      await Promise.all(
        listed.slice(start, start + 8).map(async ([path]) => {
          for (const child of await collectionIds(token, path)) await visit(`${path}/${child}`);
        }),
      );
    }
  };
  for (const id of await collectionIds(token, '')) await visit(id);
  return documents;
}

export async function writeDocument(token: string, path: string, fields: Documents[string]): Promise<void> {
  await call(token, `${API}/${ROOT}/${path}`, {
    method: 'PATCH',
    body: JSON.stringify({ fields: toFirestoreFields(fields) }),
  });
}

export async function deleteDocument(token: string, path: string): Promise<void> {
  await call(token, `${API}/${ROOT}/${path}`, { method: 'DELETE' });
}
