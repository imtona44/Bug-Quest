import { getCollection, type CollectionEntry } from 'astro:content';
import { toQuestion, type LegacyQuestion, type Question } from './questions';
import { buildLevels, type Level } from './score';
import { url } from './site';

export async function getRooms(): Promise<CollectionEntry<'rooms'>[]> {
  const rooms = await getCollection('rooms');
  return rooms.sort((a, b) => a.data.order - b.data.order);
}

/** Each level's question bank, by room id. */
export async function getBanks(): Promise<Record<string, Question[]>> {
  return Object.fromEntries(
    (await getCollection('quizzes')).map((q) => [q.id, q.data.questions.map((x) => toQuestion(x as Question | LegacyQuestion, q.data.questions as (Question | LegacyQuestion)[]))]),
  );
}

/** The untouched typed-answer questions for the old fight (removed in Task 5). New-shape questions are skipped. */
export async function getRawBanks(): Promise<Record<string, LegacyQuestion[]>> {
  return Object.fromEntries(
    (await getCollection('quizzes')).map((q) => [
      q.id,
      (q.data.questions as (Question | LegacyQuestion)[]).filter((x): x is LegacyQuestion => 'answer' in x),
    ]),
  );
}

export async function getLevels(): Promise<Level[]> {
  const banks = await getBanks();
  return buildLevels(await getRooms(), (id) => banks[id]?.length ?? 0, url);
}
