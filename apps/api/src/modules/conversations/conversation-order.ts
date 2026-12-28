import { z } from "zod";
import type { PoolClient } from "pg";
import { pool } from "../../database/pool.js";

export const chatOrderGroupSchema = z
  .string()
  .trim()
  .max(120)
  .regex(/^(recents|pinned|project:[A-Za-z0-9_-]{1,96})$/i, "Invalid chat order group.");

const chatIdListSchema = z.array(z.number().int().positive()).max(2000);
const clientVersionSchema = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER)
  .optional();

export const reorderRequestSchema = z.object({
  group: chatOrderGroupSchema.optional(),
  groupKey: chatOrderGroupSchema.optional(),
  chatIds: chatIdListSchema.optional(),
  orderedIds: chatIdListSchema.optional(),
  clientVersion: clientVersionSchema,
  orderByGroup: z.record(z.string(), chatIdListSchema).optional(),
});

export interface ChatOrderUpdate {
  group: string;
  chatIds: number[];
  clientVersion?: number;
}

export function parseOrderUpdates(
  input: z.infer<typeof reorderRequestSchema>,
): ChatOrderUpdate[] {
  const updates: ChatOrderUpdate[] = [];
  const singleGroup = input.group ?? input.groupKey;
  const singleIds = input.chatIds ?? input.orderedIds;
  if (singleGroup && singleIds) {
    updates.push({
      group: singleGroup,
      chatIds: singleIds,
      clientVersion: input.clientVersion,
    });
  }
  if (input.orderByGroup) {
    for (const [group, chatIds] of Object.entries(input.orderByGroup)) {
      updates.push({
        group: chatOrderGroupSchema.parse(group),
        chatIds,
        clientVersion: input.clientVersion,
      });
    }
  }
  return updates;
}

async function ownedConversationIds(
  client: PoolClient,
  userId: number,
  chatIds: number[],
): Promise<number[]> {
  const unique = Array.from(new Set(chatIds));
  if (!unique.length) return [];
  const result = await client.query<{ id: number }>(
    "SELECT id FROM conversations WHERE user_id=$1 AND id = ANY($2::int[])",
    [userId, unique],
  );
  const owned = new Set(result.rows.map((row) => row.id));
  return unique.filter((id) => owned.has(id));
}

export async function getChatOrder(userId: number): Promise<Record<string, number[]>> {
  const result = await pool.query<{ group_key: string; chat_ids: number[] }>(
    "SELECT group_key, chat_ids FROM chat_group_orders WHERE user_id=$1 ORDER BY group_key",
    [userId],
  );
  return Object.fromEntries(result.rows.map((row) => [row.group_key, row.chat_ids]));
}

export async function saveChatOrderUpdates(
  userId: number,
  updates: ChatOrderUpdate[],
): Promise<Record<string, number[]>> {
  const client = await pool.connect();
  const saved: Record<string, number[]> = {};
  try {
    await client.query("BEGIN");
    for (const update of updates) {
      const chatIds = await ownedConversationIds(client, userId, update.chatIds);
      await client.query(
        `INSERT INTO chat_group_orders(user_id, group_key, chat_ids, client_version, updated_at)
         VALUES($1, $2, $3, $4, NOW())
         ON CONFLICT (user_id, group_key) DO UPDATE
         SET chat_ids = EXCLUDED.chat_ids,
             client_version = EXCLUDED.client_version,
             updated_at = NOW()
         WHERE chat_group_orders.client_version <= EXCLUDED.client_version`,
        [userId, update.group, chatIds, update.clientVersion ?? 0],
      );
      saved[update.group] = chatIds;
    }
    await client.query("COMMIT");
    return saved;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
