import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { buildLevels, type Level } from './score';
import { url } from './site';

export async function getRooms(): Promise<CollectionEntry<'rooms'>[]> {
  const rooms = await getCollection('rooms');
  return rooms.sort((a, b) => a.data.order - b.data.order);
}

export async function getLevels(): Promise<Level[]> {
  return buildLevels(await getRooms(), url);
}

export async function getQuiz(id: string): Promise<CollectionEntry<'quizzes'> | undefined> {
  return getEntry('quizzes', id);
}
