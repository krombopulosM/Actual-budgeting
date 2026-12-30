import {
  create,
  fromBinary,
  MessageSchema,
  SyncRequestSchema,
  SyncResponseSchema,
  Timestamp,
  toBinary,
} from '@actual-app/crdt';

import * as asyncStorage from '#platform/server/asyncStorage';
import { fetch } from '#platform/server/fetch';
import { logger } from '#platform/server/log';
import * as sqlite from '#platform/server/sqlite';
import { createApp } from '#server/app';
import { listRemoteFiles } from '#server/cloud-storage';
import type { RemoteFile } from '#server/cloud-storage';
import * as db from '#server/db';
import { postBinary } from '#server/post';
import * as prefs from '#server/prefs';
import { getServer } from '#server/server-config';
import { safeUnzip } from '#server/util/zip';
import type {
  GroupTargetsCandidate,
  GroupTargetsMember,
} from '#shared/group-targets';

import { applyMessagesToSnapshot, getBudgetTotals } from './snapshot';
import type { BudgetTotals, SnapshotMessage } from './snapshot';

export type GroupTargetsHandlers = {
  'group-targets-candidates': typeof getCandidates;
  'group-targets-get': typeof getGroupTargets;
};

export const app = createApp<GroupTargetsHandlers>();
app.method('group-targets-candidates', getCandidates);
app.method('group-targets-get', getGroupTargets);

// Someone else's totals are kept this long before they are fetched again
const CACHE_MINUTES = 5;
const totalsCache = new Map<string, { at: number; totals: BudgetTotals }>();

function getOwnerName(file: RemoteFile): string | null {
  const owner = file.usersWithAccess?.find(user => user.owner);
  return owner?.displayName || owner?.userName || null;
}

/** The budgets on the server that the signed-in person can read. */
async function getSharedFiles(): Promise<RemoteFile[]> {
  const files = await listRemoteFiles();
  const { cloudFileId } = prefs.getPrefs() ?? {};
  return (files ?? []).filter(
    file => !file.deleted && file.fileId !== cloudFileId,
  );
}

/** Other people's budgets that could be added to the page. */
async function getCandidates(): Promise<GroupTargetsCandidate[]> {
  const files = await getSharedFiles();
  return files.map(file => ({
    fileId: file.fileId,
    budgetName: file.name,
    ownerName: getOwnerName(file),
    isEncrypted: Boolean(file.encryptKeyId),
  }));
}

/**
 * Reads a month's totals from a budget on the server without opening it:
 * the uploaded copy is loaded into memory, brought up to date with the
 * changes synced since, summed, and thrown away. The requests are the ones
 * the app already makes when it downloads a budget, with nothing sent.
 */
async function fetchRemoteTotals(
  file: RemoteFile,
  month: string,
): Promise<BudgetTotals> {
  const userToken = await asyncStorage.getItem('user-token');
  const syncServer = getServer()?.SYNC_SERVER;
  if (!userToken || !syncServer) {
    throw new Error('Not signed in to a server');
  }

  const res = await fetch(`${syncServer}/download-user-file`, {
    headers: {
      'X-ACTUAL-TOKEN': userToken,
      'X-ACTUAL-FILE-ID': file.fileId,
    },
  });
  if (res.status !== 200) {
    throw new Error(`Download failed with status ${res.status}`);
  }
  const entries = safeUnzip(Buffer.from(await res.arrayBuffer()));
  const dbName = Object.keys(entries).find(
    name => name === 'db.sqlite' || name.endsWith('/db.sqlite'),
  );
  if (!dbName) {
    throw new Error('The budget file has no database');
  }
  const metaName = dbName.slice(0, -'db.sqlite'.length) + 'metadata.json';
  const meta: { lastSyncedTimestamp?: string } = entries[metaName]
    ? JSON.parse(Buffer.from(entries[metaName]).toString('utf8'))
    : {};

  const snapshot = await sqlite.openDatabase(Buffer.from(entries[dbName]));
  try {
    // An empty request: it asks for the messages since the copy was
    // uploaded and adds none
    const request = create(SyncRequestSchema, {
      groupId: file.groupId,
      fileId: file.fileId,
      keyId: '',
      since: meta.lastSyncedTimestamp ?? new Timestamp(0, 0, '0').toString(),
    });
    const response = fromBinary(
      SyncResponseSchema,
      await postBinary(
        syncServer + '/sync',
        toBinary(SyncRequestSchema, request),
        { 'X-ACTUAL-TOKEN': userToken },
      ),
    );

    const messages: SnapshotMessage[] = [];
    for (const envelope of response.messages) {
      if (envelope.isEncrypted) {
        continue;
      }
      const message = fromBinary(MessageSchema, envelope.content);
      messages.push({
        timestamp: envelope.timestamp,
        dataset: message.dataset,
        row: message.row,
        column: message.column,
        value: message.value,
      });
    }
    applyMessagesToSnapshot(snapshot, messages);

    return getBudgetTotals(snapshot, month);
  } finally {
    sqlite.closeDatabase(snapshot);
  }
}

const emptyTotals: BudgetTotals = {
  spent: 0,
  earned: 0,
  saved: 0,
  categories: [],
};

/**
 * The page's data: the open budget first, then each chosen budget. Only
 * totals are returned — never payees, notes or transactions.
 */
async function getGroupTargets({
  fileIds,
  month,
  refresh = false,
}: {
  fileIds: string[];
  month: string;
  refresh?: boolean;
}): Promise<GroupTargetsMember[]> {
  const { cloudFileId, budgetName, id } = prefs.getPrefs() ?? {};
  const openDb = db.getDatabase();
  if (!openDb) {
    throw new Error('No budget is open');
  }

  const members: GroupTargetsMember[] = [
    {
      fileId: cloudFileId ?? id ?? '',
      isSelf: true,
      budgetName: budgetName ?? '',
      ownerName: null,
      status: 'ok',
      ...getBudgetTotals(openDb, month),
    },
  ];

  if (fileIds.length === 0) {
    return members;
  }

  const files = await getSharedFiles();
  for (const fileId of fileIds) {
    const file = files.find(candidate => candidate.fileId === fileId);
    const member = {
      fileId,
      isSelf: false,
      budgetName: file?.name ?? '',
      ownerName: file ? getOwnerName(file) : null,
    };

    if (!file) {
      members.push({ ...member, status: 'unavailable', ...emptyTotals });
      continue;
    }
    if (file.encryptKeyId) {
      members.push({ ...member, status: 'encrypted', ...emptyTotals });
      continue;
    }

    const cacheKey = `${fileId}/${month}`;
    const cached = totalsCache.get(cacheKey);
    if (
      cached &&
      !refresh &&
      Date.now() - cached.at < CACHE_MINUTES * 60 * 1000
    ) {
      members.push({ ...member, status: 'ok', ...cached.totals });
      continue;
    }

    try {
      const totals = await fetchRemoteTotals(file, month);
      totalsCache.set(cacheKey, { at: Date.now(), totals });
      members.push({ ...member, status: 'ok', ...totals });
    } catch (error) {
      logger.log('Could not read group targets for a budget', error);
      members.push({ ...member, status: 'unavailable', ...emptyTotals });
    }
  }

  return members;
}
