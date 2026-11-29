import { getCollection, type CollectionEntry } from 'astro:content';
import type { BankQuestion } from './run';
import { buildLevels, type Level } from './score';
import { url } from './site';

export async function getRooms(): Promise<CollectionEntry<'rooms'>[]> {
  const rooms = await getCollection('rooms');
  return rooms.sort((a, b) => a.data.order - b.data.order);
}

/** Each level's question bank, by room id. */
export async function getBanks(): Promise<Record<string, BankQuestion[]>> {
  return Object.fromEntries((await getCollection('quizzes')).map((q) => [q.id, q.data.questions]));
}

export async function getLevels(): Promise<Level[]> {
  const banks = await getBanks();
  return buildLevels(await getRooms(), (id) => banks[id]?.length ?? 0, url);
}
