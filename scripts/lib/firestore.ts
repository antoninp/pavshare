/** Reading and writing every document in the live database over Firestore's REST API, for the nightly backup and for restoring one. */

import { execSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  fromFirestoreFields,
  toFirestoreFields,
  type FirestoreValue,
} from '../../src/backup/firestoreValues';
import type { Documents } from '../../src/backup/household';

export const PROJECT =
  process.env.FIREBASE_PROJECT ||
  (
    JSON.parse(
      readFileSync(
        process.env.PAVSHARE_SITE
          ? join(process.env.PAVSHARE_SITE, 'firebase.config.json')
          : new URL('../../firebase.config.json', import.meta.url),
        'utf8',
      ),
    ) as { projectId: string }
  ).projectId;
const ROOT = `projects/${PROJECT}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1';

const base64url = (text: string | Buffer) => Buffer.from(text).toString('base64url');

async function tokenFromKey(keyFile: string): Promise<string> {
  const key = JSON.parse(readFileSync(keyFile, 'utf8')) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64url(
    JSON.stringify({
      iss: key.client_email,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${base64url(signature)}`,
    }),
  });
  if (!response.ok) throw new Error(`Google refused the key: ${response.status} ${await response.text()}`);
  return ((await response.json()) as { access_token: string }).access_token;
}

export async function accessToken(): Promise<string> {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return tokenFromKey(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  }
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
