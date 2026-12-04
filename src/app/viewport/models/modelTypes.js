/**
 * Model type constants and domain helper functions
 */

export const RESIZABLE_TYPES = ["wall", "bar", "floor", "joined", "cube", "table"];

/**
 * Checks whether a given model item or type identifier supports direct metric sizing/scaling
 * @param {Object|string} item - The model item object or type string
 * @returns {boolean}
 */
export function isModelResizable(item) {
  if (!item) return false;
  const type = typeof item === "string" ? item : item.type;
  if (!type) return false;
  return RESIZABLE_TYPES.includes(type);
}
