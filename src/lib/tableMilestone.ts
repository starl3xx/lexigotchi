/**
 * Pure configuration and progress helpers for Community Table Milestones.
 *
 * Stored in `app_values` under `table.milestone:<chainId>` so Base Sepolia and Base Mainnet stay
 * cleanly separated with zero extra schema migration. When disabled or unset, nothing renders in
 * the game UI.
 */

export const TABLE_MILESTONE_TITLE_MAX = 100;
export const TABLE_MILESTONE_REWARD_MAX = 160;
export const TABLE_MILESTONE_MAX_TARGET = 100_000;

export interface TableMilestoneConfig {
  enabled: boolean;
  title: string;
  targetWords: number;
  rewardText: string;
}

export interface TableMilestoneProgress {
  current: number;
  target: number;
  pct: number;
  reached: boolean;
  remaining: number;
}

export interface PublicTableMilestone extends TableMilestoneProgress {
  title: string;
  rewardText: string;
}

export const DEFAULT_TABLE_MILESTONE: TableMilestoneConfig = {
  enabled: false,
  title: "",
  targetWords: 100,
  rewardText: "",
};

/** Per-chain `app_values` key so testnet and mainnet goals never collide. */
export function tableMilestoneKey(chainId: number): string {
  return `table.milestone:${chainId}`;
}

/** Safely coerce a stored JSON value into a `TableMilestoneConfig`. */
export function parseTableMilestone(raw: unknown): TableMilestoneConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_TABLE_MILESTONE };
  const obj = raw as Record<string, unknown>;
  const enabled = obj.enabled === true;
  const title = typeof obj.title === "string" ? obj.title.trim().slice(0, TABLE_MILESTONE_TITLE_MAX) : "";
  const targetNum = typeof obj.targetWords === "number" ? Math.floor(obj.targetWords) : Number(obj.targetWords);
  const targetWords =
    Number.isFinite(targetNum) && targetNum >= 1 && targetNum <= TABLE_MILESTONE_MAX_TARGET
      ? targetNum
      : DEFAULT_TABLE_MILESTONE.targetWords;
  const rewardText = typeof obj.rewardText === "string" ? obj.rewardText.trim().slice(0, TABLE_MILESTONE_REWARD_MAX) : "";
  return { enabled, title, targetWords, rewardText };
}

/** Validate operator edits before writing to `app_values`. */
export function validateTableMilestone(
  raw: unknown,
): { ok: true; config: TableMilestoneConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid milestone payload." };
  const obj = raw as Record<string, unknown>;
  const enabled = obj.enabled === true;
  const title = typeof obj.title === "string" ? obj.title.trim().replace(/\s+/g, " ") : "";
  const rewardText = typeof obj.rewardText === "string" ? obj.rewardText.trim().replace(/\s+/g, " ") : "";
  const targetRaw = typeof obj.targetWords === "number" ? obj.targetWords : Number(obj.targetWords);
  const targetWords = Number.isFinite(targetRaw) ? Math.floor(targetRaw) : 0;

  if (title.length > TABLE_MILESTONE_TITLE_MAX) {
    return { ok: false, error: `Title must be at most ${TABLE_MILESTONE_TITLE_MAX} characters.` };
  }
  if (rewardText.length > TABLE_MILESTONE_REWARD_MAX) {
    return { ok: false, error: `Reward text must be at most ${TABLE_MILESTONE_REWARD_MAX} characters.` };
  }
  if (!Number.isInteger(targetWords) || targetWords < 1 || targetWords > TABLE_MILESTONE_MAX_TARGET) {
    return { ok: false, error: `Target words must be a whole number between 1 and ${TABLE_MILESTONE_MAX_TARGET.toLocaleString("en-US")}.` };
  }
  if (enabled) {
    if (title.length < 3) return { ok: false, error: "Enter a short title before turning the milestone on." };
    if (rewardText.length < 3) return { ok: false, error: "Describe the unlock reward before turning the milestone on." };
  }

  return {
    ok: true,
    config: { enabled, title, targetWords, rewardText },
  };
}

/** Compute clamped progress stats for a milestone given the live claimed-word count. */
export function computeMilestoneProgress(
  config: Pick<TableMilestoneConfig, "targetWords">,
  claimedWords: number,
): TableMilestoneProgress {
  const target = Math.max(1, Math.floor(config.targetWords));
  const current = Math.max(0, Math.floor(Number.isFinite(claimedWords) ? claimedWords : 0));
  const reached = current >= target;
  const remaining = Math.max(0, target - current);
  const pct = Math.min(100, Math.max(0, Math.round((current / target) * 100)));
  return { current, target, pct, reached, remaining };
}
