import "server-only";
import { z } from "zod";

export const GoalSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
  icon: z.enum(["gift", "travel", "home", "car", "ring", "heart", "study", "pet", "other"]).optional(),
  targetPaise: z.number().int().positive().max(100000000000).nullable().optional(),
  suggestedPaise: z.array(z.number().int().positive().max(100000000000)).max(6).optional(),
  sort: z.number().int().min(0).max(1000).optional(),
});
