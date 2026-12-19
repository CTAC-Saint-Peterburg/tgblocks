import { Color, Matrix4, Quaternion, Vector3 } from "three";
import { parts, key } from "./model";
const invalid = () => {
  throw new Error("Выберите GLB, сохранённый в TG Blocks.");
};
export async function loadModel(file) {
  if (file.size > 32 * 1024 * 1024) invalid();
  const buffer = await file.arrayBuffer(),
    view = new DataView(buffer);
  if (
    view.byteLength < 20 ||
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(16, true) !== 0x4e4f534a
  )
    invalid();
  const data = JSON.parse(
    new TextDecoder().decode(
      new Uint8Array(buffer, 20, view.getUint32(12, true)),
    ),
  );
  const root = data.nodes?.find((n) => n.name === "TG Blocks");
  if (!root) invalid();
  const model = {};
  for (const [id, , size] of parts) {
    const part = root.children
      ?.map((i) => data.nodes[i])
      .find((n) => n?.name === id);
    if (!part) invalid();
    const cells = {};
    for (const i of part.children || []) {
      const node = data.nodes[i],
        prim = data.meshes[node.mesh].primitives[0],
        bounds = data.accessors[prim.attributes.POSITION];
      const matrix = new Matrix4();
      if (node.matrix) matrix.fromArray(node.matrix);
      else
        matrix.compose(
          new Vector3(...(node.translation || [0, 0, 0])),
          new Quaternion(...(node.rotation || [0, 0, 0, 1])),
          new Vector3(...(node.scale || [1, 1, 1])),
        );
      const corner = (values) =>
        new Vector3(...values)
          .applyMatrix4(matrix)
          .toArray()
          .map((v, a) => v + size[a] / 2);
      const lo = corner(bounds.min),
        hi = corner(bounds.max);
      for (let a = 0; a < 3; a++)
        if (
          !Number.isInteger(lo[a]) ||
          !Number.isInteger(hi[a]) ||
          lo[a] < 0 ||
          hi[a] > size[a] ||
          hi[a] <= lo[a]
        )
          invalid();
      const rgb = data.materials?.[prim.material]?.pbrMetallicRoughness
        ?.baseColorFactor || [1, 1, 1];
      const color = "#" + new Color().fromArray(rgb).getHexString();
      for (let x = lo[0]; x < hi[0]; x++)
        for (let y = lo[1]; y < hi[1]; y++)
          for (let z = lo[2]; z < hi[2]; z++) {
            const k = key(x, y, z);
            if (cells[k]) invalid();
            cells[k] = color;
          }
    }
    model[id] = cells;
  }
  return model;
}
