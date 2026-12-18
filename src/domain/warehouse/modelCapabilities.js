/**
 * Capacidades e classificações de domínio dos tipos de modelos do cenário 3D.
 */

export const RESIZABLE_TYPES = [
  "wall",
  "industrial_wall",
  "bar",
  "floor",
  "joined",
  "cube",
  "table",
];

/** Modelos renderizados via GPU InstancedMesh batching em InstancedSceneBatcher. */
export const BATCHED_ITEM_TYPES = new Set(["drawer_g", "box", "pallet"]);

/**
 * Verifica se o modelo suporta edição direta de tamanho/escala métrica ('S').
 */
export function isModelResizable(item) {
  if (!item) return false;
  const type = typeof item === "string" ? item : item.type;
  if (!type) return false;
  return RESIZABLE_TYPES.includes(type);
}

/**
 * Indica se o tipo do item possui pasta de endereçamento logístico no Outliner e GLB.
 */
export function isAddressItemType(type) {
  return type === "box" || type === "drawer_g" || type === "pallet";
}

/**
 * Pallets acoplados automaticamente a um Porta-Paletes têm posição/exclusão bloqueadas
 * individualmente e seguem a estrutura do Porta-Paletes pai.
 */
export function isItemMovementLocked(item) {
  return Boolean(
    item?.isRackPallet || item?.props?.isRackPallet || item?.props?.rackId || item?.rackId
  );
}
