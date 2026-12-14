import { z } from "zod";

import { createDefaultStorySystemData } from "../models/story-system";
import { narrativeThreadStatusSchema, readerKnowledgeStateSchema } from "./continuity";

const storyFactThreadUpdateSchema = z.object({
  threadId: z.string().min(1),
  kind: z.enum(["advance", "resolve"]),
  evidence: z.string().max(2000),
  proposedStatus: narrativeThreadStatusSchema,
});

const storyFactReaderKnowledgeUpdateSchema = z.object({
  threadId: z.string().min(1).optional(),
  subject: z.string().min(1).max(600),
  readerState: readerKnowledgeStateSchema,
  characterKnowledge: z.array(z.object({
    characterId: z.string().min(1),
    state: z.enum(["unknown", "suspects", "knows"]),
  })).max(24).default([]),
  evidence: z.string().min(1).max(2000),
  delivery: z.enum(["action", "dialogue", "evidence", "consequence", "omission"]),
});

const storyFactReviewCheckSchema = z.object({
  code: z.string().min(1),
  message: z.string().max(2000),
  severity: z.enum(["info", "warning", "blocking"]),
});

const storyFactReviewSchema = z.object({
  status: z.enum(["ready", "needs-attention", "blocked"]),
  checks: z.array(storyFactReviewCheckSchema).max(20),
});

export const storyFactCommitSchema = z.object({
  id: z.string().min(1),
  chapterId: z.string().min(1),
  actId: z.string().min(1).optional(),
  chapterTitle: z.string().max(300),
  summary: z.string().max(5000),
  threadUpdates: z.array(storyFactThreadUpdateSchema).max(24),
  readerKnowledgeUpdates: z.array(storyFactReaderKnowledgeUpdateSchema).max(24).default([]),
  review: storyFactReviewSchema,
  status: z.enum(["proposed", "accepted", "rejected"]),
  createdAt: z.string().datetime(),
  acceptedAt: z.string().datetime().optional(),
});

export const storyMemoryEntrySchema = z.object({
  id: z.string().min(1),
  commitId: z.string().min(1),
  chapterId: z.string().min(1),
  content: z.string().max(5000),
  threadIds: z.array(z.string().min(1)).max(24),
  createdAt: z.string().datetime(),
});

export const storySearchIndexEntrySchema = z.object({
  id: z.string().min(1),
  commitId: z.string().min(1),
  chapterId: z.string().min(1),
  title: z.string().max(300),
  content: z.string().max(8000),
  keywords: z.array(z.string().min(1)).max(48),
  updatedAt: z.string().datetime(),
});

const readerKnowledgeProjectionSchema = storyFactReaderKnowledgeUpdateSchema.extend({
  id: z.string().min(1),
  commitId: z.string().min(1),
  chapterId: z.string().min(1),
  updatedAt: z.string().datetime(),
});

export const storySystemDataSchema = z
  .object({
    version: z.literal(1),
    commits: z.array(storyFactCommitSchema).max(1000).default([]),
    memory: z.array(storyMemoryEntrySchema).max(1000).default([]),
    searchIndex: z.array(storySearchIndexEntrySchema).max(1000).default([]),
    readerKnowledge: z.array(readerKnowledgeProjectionSchema).max(1000).default([]),
  })
  .default(createDefaultStorySystemData);
