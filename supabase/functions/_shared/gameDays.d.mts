import type { Count, DbFilter, DbReader, GameDays } from './statsAdmin.d.mts';

export const GAME_DAYS: number;
export const DUEL_MODES: Record<string, number>;
export interface DbGameDaysSpec { app: string; table: string; column: string; where: DbFilter[] }
export const DB_GAME_DAYS: DbGameDaysSpec[];
export function lastParisDays(now: Date, n?: number): { day: string; start: number; end: number }[];
export function umamiGameDays(values: (event: string, property: string, startAt: number, endAt: number) => Promise<Count[]> | Count[], now: Date, errors: string[]): Promise<GameDays | null>;
export const SCAN_EVENT: string;
export function umamiScanDays(perDay: (startAt: number, endAt: number) => Promise<Map<string, number>[]> | Map<string, number>[], now: Date, errors: string[]): Promise<GameDays | null>;
export function dbGameDays(reader: Pick<DbReader, 'count'>, now: Date, errors: string[], specs?: DbGameDaysSpec[]): Promise<GameDays[]>;
