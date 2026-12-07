import * as THREE from "three";

const _scratchMat4 = new THREE.Matrix4();

/**
 * Sincroniza matrizes de translação e cores por instância em um THREE.InstancedMesh.
 * Compartilhado pelos modelos instanciados para evitar duplicação de lógica GPU.
 */
export function syncInstancedTranslationEntries(mesh, entries, capacity) {
  if (!mesh) return;
  if (!mesh.instanceColor || mesh.instanceColor.count < capacity) {
    mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 3).fill(1),
      3
    );
  }

  mesh.count = entries.length;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    _scratchMat4.makeTranslation(
      entry.position[0],
      entry.position[1],
      entry.position[2]
    );
    mesh.setMatrixAt(i, _scratchMat4);
    mesh.setColorAt(i, entry.color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
}
