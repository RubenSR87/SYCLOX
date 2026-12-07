import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createSeedDatabase } from './seed';
import type { SycloxDatabase } from './types';

declare global {
  var __sycloxWriteQueue: Promise<unknown> | undefined;
}

export function getDataDir(): string {
  const configured = process.env.SYCLOX_DATA_DIR?.trim();
  if (!configured) {
    return path.resolve(process.cwd(), '.data');
  }
  return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
}

export function getFilesDir(): string {
  return path.join(getDataDir(), 'files');
}

export function getDatabaseFilePath(): string {
  return path.join(getDataDir(), 'syclox-db.json');
}

function ensureInitialized(): SycloxDatabase {
  const dataDir = getDataDir();
  const filesDir = getFilesDir();
  const dbPath = getDatabaseFilePath();

  if (!fs.existsSync(dbPath)) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(filesDir, { recursive: true });
    const seeded = createSeedDatabase(filesDir);
    const tmpPath = `${dbPath}.${process.pid}.init.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(seeded, null, 2), 'utf8');
    try {
      fs.renameSync(tmpPath, dbPath);
    } catch {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    }
    return seeded;
  }

  const raw = fs.readFileSync(dbPath, 'utf8');
  return JSON.parse(raw) as SycloxDatabase;
}

async function writeJsonFileSafe(dbPath: string, data: SycloxDatabase): Promise<void> {
  const json = JSON.stringify(data, null, 2);
  const tmpPath = `${dbPath}.${process.pid}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, json, 'utf8');

  try {
    let renamed = false;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        fs.renameSync(tmpPath, dbPath);
        renamed = true;
        break;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException | undefined)?.code;
        if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
    }
    if (!renamed) {
      fs.writeFileSync(dbPath, json, 'utf8');
    }
  } finally {
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Ignorar limpieza de archivo temporal bloqueado
      }
    }
  }
}

export async function readState(): Promise<SycloxDatabase> {
  return ensureInitialized();
}

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const previous = globalThis.__sycloxWriteQueue ?? Promise.resolve();
  const next = previous.then(work, work);
  globalThis.__sycloxWriteQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function withTransaction<T>(mutator: (db: SycloxDatabase) => T | Promise<T>): Promise<T> {
  return enqueue(async () => {
    const db = ensureInitialized();
    const draft = structuredClone(db);
    const result = await mutator(draft);
    await writeJsonFileSafe(getDatabaseFilePath(), draft);
    return result;
  });
}

export async function resetDatabaseForTests(): Promise<SycloxDatabase> {
  return enqueue(async () => {
    const dataDir = getDataDir();
    const filesDir = getFilesDir();
    if (fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(filesDir, { recursive: true });
    const seeded = createSeedDatabase(filesDir);
    await writeJsonFileSafe(getDatabaseFilePath(), seeded);
    return seeded;
  });
}
