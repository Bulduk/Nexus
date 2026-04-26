import fs from "node:fs";
import path from "node:path";
import { logger } from "./logger";

export type LedgerEntryType =
  | "signal"
  | "intent"
  | "guard"
  | "order_submitted"
  | "order_rejected"
  | "fill"
  | "close"
  | "kill"
  | "note";

export interface LedgerEntry {
  id: string;
  ts: number;
  type: LedgerEntryType;
  intentId?: string;
  symbol?: string;
  side?: "BUY" | "SELL";
  notionalUsd?: number;
  qty?: number;
  price?: number;
  exchange?: string;
  mode?: "paper" | "live";
  agent?: string;
  detail: string;
  data?: Record<string, unknown>;
}

export interface OpenPosition {
  intentId: string;
  symbol: string;
  side: "BUY" | "SELL";
  qty: number;
  entryPrice: number;
  notionalUsd: number;
  exchange: string;
  mode: "paper" | "live";
  openedAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const LEDGER_FILE = path.join(DATA_DIR, "ledger.jsonl");
const POSITIONS_FILE = path.join(DATA_DIR, "positions.json");
const MAX_IN_MEMORY = 500;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

const buffer: LedgerEntry[] = [];
let positions: OpenPosition[] = [];

function loadInitial(): void {
  ensureDataDir();
  try {
    if (fs.existsSync(LEDGER_FILE)) {
      const lines = fs.readFileSync(LEDGER_FILE, "utf8").split("\n").filter(Boolean);
      const recent = lines.slice(-MAX_IN_MEMORY);
      for (const ln of recent) {
        try {
          buffer.push(JSON.parse(ln) as LedgerEntry);
        } catch {
          // skip
        }
      }
    }
  } catch (err) {
    logger.warn({ err }, "ledger load failed");
  }
  try {
    if (fs.existsSync(POSITIONS_FILE)) {
      positions = JSON.parse(fs.readFileSync(POSITIONS_FILE, "utf8")) as OpenPosition[];
    }
  } catch (err) {
    logger.warn({ err }, "positions load failed");
  }
}
loadInitial();

function persistEntry(entry: LedgerEntry): void {
  try {
    fs.appendFileSync(LEDGER_FILE, JSON.stringify(entry) + "\n");
  } catch (err) {
    logger.warn({ err }, "ledger append failed");
  }
}

function persistPositions(): void {
  try {
    fs.writeFileSync(POSITIONS_FILE, JSON.stringify(positions, null, 2));
  } catch (err) {
    logger.warn({ err }, "positions persist failed");
  }
}

let counter = 0;
function nextId(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}`;
}

export function appendEntry(
  entry: Omit<LedgerEntry, "id" | "ts"> & { ts?: number },
): LedgerEntry {
  const full: LedgerEntry = {
    id: nextId(),
    ts: entry.ts ?? Date.now(),
    ...entry,
  };
  buffer.push(full);
  if (buffer.length > MAX_IN_MEMORY) buffer.splice(0, buffer.length - MAX_IN_MEMORY);
  persistEntry(full);
  return full;
}

export function listEntries(limit = 100, type?: LedgerEntryType): LedgerEntry[] {
  const filtered = type ? buffer.filter((e) => e.type === type) : buffer;
  return filtered.slice(-limit).reverse();
}

export function openPosition(p: OpenPosition): void {
  positions.push(p);
  persistPositions();
}

export function listOpenPositions(): OpenPosition[] {
  return positions.slice();
}

export function findPositionByIntent(intentId: string): OpenPosition | undefined {
  return positions.find((p) => p.intentId === intentId);
}

export function closePositionByIntent(intentId: string): OpenPosition | undefined {
  const idx = positions.findIndex((p) => p.intentId === intentId);
  if (idx === -1) return undefined;
  const removed = positions[idx];
  positions.splice(idx, 1);
  persistPositions();
  return removed;
}

export function closeAllPositions(): OpenPosition[] {
  const removed = positions.slice();
  positions = [];
  persistPositions();
  return removed;
}
