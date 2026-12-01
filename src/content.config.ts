import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { TRACK_IDS } from './lib/tracks';

const rooms = defineCollection({
  loader: glob({
    base: './src/content/rooms',
    pattern: '*.mdx',
    // "07-xss.mdx" -> "xss"
    generateId: ({ entry }) => entry.replace(/\.mdx$/, '').replace(/^\d+-/, ''),
  }),
  schema: z.object({
    title: z.string(),
    order: z.number().int().min(0),
    chapter: z.string(),
    track: z.enum(TRACK_IDS),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    minutes: z.number().int().positive(),
    summary: z.string().max(160),
    sources: z.array(z.object({ title: z.string(), url: z.url() })).min(1),
  }),
});

const s = z.string().min(1);
const idRegex = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const answer = z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]);

// The 4-option shape. Legacy typed-answer questions are still accepted until every bank is rewritten.
const newQ = z.object({
  id: idRegex,
  prompt: z.string().min(1),
  options: z.tuple([s, s, s, s]),
  correct: z.number().int().min(0).max(3),
  explain: z.string().min(1).max(200),
});
const legacyQ = z.object({ id: idRegex, prompt: z.string().min(1), answer, hint: z.string().min(1) });

const quizzes = defineCollection({
  loader: glob({
    base: './src/content/quizzes',
    pattern: '*.json',
    // Same ids as rooms: "07-xss.json" -> "xss"
    generateId: ({ entry }) => entry.replace(/\.json$/, '').replace(/^\d+-/, ''),
  }),
  schema: z.object({
    questions: z.array(z.union([newQ, legacyQ])).length(10),
  }),
});

export const collections = { rooms, quizzes };
