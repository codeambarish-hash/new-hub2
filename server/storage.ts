import { del, get, list, put } from '@vercel/blob';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

export interface VersionedDocument<T> {
  schemaVersion: string;
  revision: number;
  updatedAt: string;
  data: T;
}

export class RevisionConflictError<T = unknown> extends Error {
  public readonly statusCode = 409;
  public readonly code = 'REVISION_CONFLICT';
  public readonly currentRevision: number;
  public readonly latestData: T;

  constructor(message: string, currentRevision: number, latestData: T) {
    super(message);
    this.name = 'RevisionConflictError';
    this.currentRevision = currentRevision;
    this.latestData = latestData;
  }
}

export interface BlobReadResult {
  text: string;
  etag?: string;
}

export interface StorageAdapter {
  readonly providerName: 'vercel-blob' | 'local-shared-vault';
  readText(logicalPath: string): Promise<BlobReadResult | null>;
  writeText(logicalPath: string, content: string, ifMatch?: string): Promise<{ etag?: string }>;
  listPaths(prefix: string): Promise<string[]>;
  deletePath(logicalPath: string): Promise<void>;
}

export function assertSafeLogicalPath(logicalPath: string): string {
  const normalized = logicalPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (
    !normalized.startsWith('team-hub/') ||
    normalized.includes('..') ||
    !/^[a-zA-Z0-9/_\-.]+$/.test(normalized)
  ) {
    throw new Error(`Invalid logical storage path: ${logicalPath}`);
  }
  return normalized;
}

async function withRetries<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (err instanceof RevisionConflictError) throw err;
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'BlobPreconditionFailedError') throw err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 60 * attempt));
      }
    }
  }
  throw lastError;
}

async function streamToText(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const totalLen = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const combined = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    combined.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(combined);
}

export class VercelBlobAdapter implements StorageAdapter {
  public readonly providerName = 'vercel-blob' as const;
  private readonly token: string;

  constructor(token: string) {
    this.token = token;
  }

  async readText(logicalPath: string): Promise<BlobReadResult | null> {
    const safePath = assertSafeLogicalPath(logicalPath);
    return withRetries(async () => {
      try {
        const result = await get(safePath, {
          access: 'private',
          useCache: false,
          token: this.token,
        });
        if (!result || result.statusCode !== 200 || !result.stream) return null;
        const text = await streamToText(result.stream);
        return { text, etag: result.blob.etag };
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'BlobNotFoundError') return null;
        throw err;
      }
    });
  }

  async writeText(logicalPath: string, content: string, ifMatch?: string): Promise<{ etag?: string }> {
    const safePath = assertSafeLogicalPath(logicalPath);
    return withRetries(async () => {
      const result = await put(safePath, content, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
        token: this.token,
        ...(ifMatch ? { ifMatch } : {}),
      });
      return { etag: result.etag };
    });
  }

  async listPaths(prefix: string): Promise<string[]> {
    const safePrefix = assertSafeLogicalPath(prefix);
    const out: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({
        prefix: safePrefix,
        token: this.token,
        cursor,
      });
      for (const blob of page.blobs) {
        out.push(blob.pathname);
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return out;
  }

  async deletePath(logicalPath: string): Promise<void> {
    const safePath = assertSafeLogicalPath(logicalPath);
    await withRetries(async () => {
      await del(safePath, { token: this.token });
    });
  }
}

export class LocalSharedVaultAdapter implements StorageAdapter {
  public readonly providerName = 'local-shared-vault' as const;
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(baseDir || path.join(os.tmpdir(), 'teamhub-v2-shared-blob'));
  }

  private resolveConfined(logicalPath: string): string {
    const safePath = assertSafeLogicalPath(logicalPath);
    const resolved = path.resolve(this.baseDir, safePath);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('Path escapes shared storage root');
    }
    return resolved;
  }

  async readText(logicalPath: string): Promise<BlobReadResult | null> {
    const target = this.resolveConfined(logicalPath);
    try {
      const text = await fs.readFile(target, 'utf8');
      const stat = await fs.stat(target);
      return { text, etag: String(stat.mtimeMs) };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') return null;
      throw err;
    }
  }

  async writeText(logicalPath: string, content: string): Promise<{ etag?: string }> {
    const target = this.resolveConfined(logicalPath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    const tmpFile = `${target}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpFile, content, 'utf8');
    await fs.rename(tmpFile, target);
    const stat = await fs.stat(target);
    return { etag: String(stat.mtimeMs) };
  }

  async listPaths(prefix: string): Promise<string[]> {
    const safePrefix = assertSafeLogicalPath(prefix);
    const dir = this.resolveConfined(safePrefix);
    const results: string[] = [];

    const walk = async (currentDir: string): Promise<void> => {
      let entries;
      try {
        entries = await fs.readdir(currentDir, { withFileTypes: true });
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return;
        throw err;
      }
      for (const entry of entries) {
        const full = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile() && !entry.name.endsWith('.tmp')) {
          const rel = path.relative(this.baseDir, full).replace(/\\/g, '/');
          results.push(rel);
        }
      }
    };

    await walk(dir);
    return results.sort();
  }

  async deletePath(logicalPath: string): Promise<void> {
    const target = this.resolveConfined(logicalPath);
    try {
      await fs.unlink(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err;
    }
  }
}

export const STORAGE_PATHS = {
  directoryIndex: 'team-hub/directory/team-index.json',
  teamMeta: (teamId: string) => `team-hub/teams/${teamId}/team.json`,
  teamMembers: (teamId: string) => `team-hub/teams/${teamId}/members.json`,
  teamProjects: (teamId: string) => `team-hub/teams/${teamId}/projects.json`,
  teamTasks: (teamId: string) => `team-hub/teams/${teamId}/tasks.json`,
  teamExpenses: (teamId: string) => `team-hub/teams/${teamId}/expenses.json`,
  teamActivity: (teamId: string) => `team-hub/teams/${teamId}/activity.json`,
  teamCollab: (teamId: string) => `team-hub/teams/${teamId}/collab.json`,
  teamBackupPrefix: (teamId: string) => `team-hub/backups/${teamId}`,
  teamBackupFile: (teamId: string, stamp: string) =>
    `team-hub/backups/${teamId}/backup-${stamp}.json`,
};

export class SharedStorageService {
  private readonly adapter: StorageAdapter;
  private readonly locks = new Map<string, Promise<void>>();

  constructor(adapter?: StorageAdapter) {
    if (adapter) {
      this.adapter = adapter;
    } else if (process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
      this.adapter = new VercelBlobAdapter(process.env.BLOB_READ_WRITE_TOKEN.trim());
    } else {
      this.adapter = new LocalSharedVaultAdapter();
    }
  }

  get providerName(): 'vercel-blob' | 'local-shared-vault' {
    return this.adapter.providerName;
  }

  private async runSerialized<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.locks.set(key, chained);

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.locks.get(key) === chained) {
        this.locks.delete(key);
      }
    }
  }

  async readDoc<T>(logicalPath: string): Promise<{ doc: VersionedDocument<T>; etag?: string } | null> {
    const raw = await this.adapter.readText(logicalPath);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw.text) as VersionedDocument<T>;
      if (typeof parsed !== 'object' || parsed === null || !('data' in parsed)) {
        return null;
      }
      return {
        doc: {
          schemaVersion: parsed.schemaVersion || '2.0',
          revision: typeof parsed.revision === 'number' ? parsed.revision : 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          data: parsed.data,
        },
        etag: raw.etag,
      };
    } catch {
      return null;
    }
  }

  async writeDoc<T>(
    logicalPath: string,
    data: T,
    options?: { expectedRevision?: number }
  ): Promise<VersionedDocument<T>> {
    return this.runSerialized(logicalPath, async () => {
      const existing = await this.readDoc<T>(logicalPath);
      const currentRevision = existing?.doc.revision ?? 0;

      if (
        options?.expectedRevision !== undefined &&
        options.expectedRevision !== currentRevision
      ) {
        throw new RevisionConflictError(
          `Revision conflict on ${logicalPath}: expected rev ${options.expectedRevision}, found rev ${currentRevision}.`,
          currentRevision,
          existing?.doc.data as T
        );
      }

      const nextDoc: VersionedDocument<T> = {
        schemaVersion: '2.0',
        revision: currentRevision + 1,
        updatedAt: new Date().toISOString(),
        data,
      };

      await this.adapter.writeText(
        logicalPath,
        JSON.stringify(nextDoc, null, 2),
        existing?.etag
      );
      return nextDoc;
    });
  }

  async mutateDoc<T>(
    logicalPath: string,
    defaultData: T,
    updater: (current: T, currentRevision: number) => T | Promise<T>,
    options?: { expectedRevision?: number }
  ): Promise<VersionedDocument<T>> {
    return this.runSerialized(logicalPath, async () => {
      const existing = await this.readDoc<T>(logicalPath);
      const currentRevision = existing?.doc.revision ?? 0;
      const currentData = existing ? existing.doc.data : defaultData;

      if (
        options?.expectedRevision !== undefined &&
        options.expectedRevision !== currentRevision
      ) {
        throw new RevisionConflictError(
          `Simultaneous update detected on ${logicalPath} (your revision ${options.expectedRevision} is behind latest revision ${currentRevision}).`,
          currentRevision,
          currentData
        );
      }

      const updatedData = await updater(currentData, currentRevision);
      const nextDoc: VersionedDocument<T> = {
        schemaVersion: '2.0',
        revision: currentRevision + 1,
        updatedAt: new Date().toISOString(),
        data: updatedData,
      };

      await this.adapter.writeText(
        logicalPath,
        JSON.stringify(nextDoc, null, 2),
        existing?.etag
      );
      return nextDoc;
    });
  }

  async listPaths(prefix: string): Promise<string[]> {
    return this.adapter.listPaths(prefix);
  }

  async deletePath(logicalPath: string): Promise<void> {
    return this.runSerialized(logicalPath, async () => {
      await this.adapter.deletePath(logicalPath);
    });
  }

  async deletePrefix(prefix: string): Promise<void> {
    const paths = await this.adapter.listPaths(prefix);
    for (const p of paths) {
      await this.adapter.deletePath(p);
    }
  }
}

let singletonStorage: SharedStorageService | null = null;

export function getSharedStorage(): SharedStorageService {
  if (!singletonStorage) {
    singletonStorage = new SharedStorageService();
  }
  return singletonStorage;
}
