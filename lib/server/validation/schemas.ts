import "server-only";
import { z } from "zod";
import { DEAL_STAGES, DEAL_STATUSES, STAKEHOLDER_INFLUENCES } from "@/types/deal";
import { INTERACTION_TYPES } from "@/types/interaction";
import { INTELLIGENCE_TOOL_TYPES } from "@/types/memory";

export const createDealSchema = z.object({
  name: z.string().trim().min(2, "Deal name must be at least 2 characters").max(120),
  company: z.string().trim().min(2, "Company name must be at least 2 characters").max(120),
  stage: z.enum(DEAL_STAGES).default("discovery"),
  status: z.enum(DEAL_STATUSES).default("active"),
  value: z.coerce.number().finite().min(0, "Value must be 0 or greater").max(100_000_000),
  currency: z.string().trim().min(3).max(6).default("USD"),
  primaryContactName: z.string().trim().min(2, "Primary contact name is required").max(100),
  primaryContactEmail: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .or(z.literal(""))
    .default(""),
  primaryContactRole: z.string().trim().max(100).default(""),
  nextAction: z.string().trim().max(300).default(""),
  nextActionDue: z.string().trim().nullable().optional(),
  summary: z.string().trim().max(1500).default(""),
});

export const updateDealSchema = createDealSchema.partial();

export const createStakeholderSchema = z.object({
  name: z.string().trim().min(2, "Stakeholder name is required").max(100),
  role: z.string().trim().min(2, "Stakeholder role is required").max(100),
  email: z.string().trim().email("Enter a valid email").or(z.literal("")).default(""),
  influence: z.enum(STAKEHOLDER_INFLUENCES).default("medium"),
  notes: z.string().trim().max(600).default(""),
});

export const createInteractionSchema = z.object({
  dealId: z.string().trim().min(1, "Please select a deal"),
  contactName: z.string().trim().min(2, "Contact name is required").max(100),
  interactionType: z.enum(INTERACTION_TYPES),
  interactionDate: z.string().trim().min(4, "Interaction date is required"),
  meetingNotes: z.string().trim().min(10, "Meeting notes must be at least 10 characters").max(8000),
  objections: z.string().trim().max(2000).default(""),
  competitors: z.string().trim().max(1000).default(""),
  pricingRequirements: z.string().trim().max(2000).default(""),
  stakeholderInfo: z.string().trim().max(2000).default(""),
  commitments: z.string().trim().max(2000).default(""),
  outcome: z.string().trim().max(1500).default(""),
  nextAction: z.string().trim().max(500).default(""),
  followUpDate: z.string().trim().nullable().optional(),
  syncToHindsight: z.boolean().default(true),
});

export const recallRequestSchema = z.object({
  dealId: z.string().trim().min(1, "Deal ID is required"),
  query: z.string().trim().min(3, "Query must be at least 3 characters").max(1000),
  budget: z.enum(["low", "mid", "high"]).default("mid"),
  maxTokens: z.coerce.number().int().min(256).max(8192).default(2048),
});

export const compareRequestSchema = z.object({
  dealId: z.string().trim().min(1, "Deal ID is required"),
  interactionId: z.string().trim().optional(),
  question: z.string().trim().max(1000).optional(),
});

export const intelligenceToolSchema = z.object({
  dealId: z.string().trim().min(1, "Deal ID is required"),
  toolType: z.enum(INTELLIGENCE_TOOL_TYPES.filter((t) => t !== "before_after") as [
    "deal_briefing",
    "objection_analysis",
    "follow_up",
    "competitor_intel",
    "next_best_action",
  ]),
  focusQuery: z.string().trim().max(1000).optional(),
});

export const chatRequestSchema = z.object({
  dealId: z.string().trim().min(1, "Deal ID is required"),
  message: z.string().trim().min(2, "Please enter a question or prompt").max(4000),
  clientRequestId: z.string().trim().min(1).max(128).optional(),
});
