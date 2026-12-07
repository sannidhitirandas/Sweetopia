// Runtime-only tweaks for the supplied character GLBs. The files in public/models
// are never edited. Only extra meshes are hidden in the in-memory copies.
//
// Keep the original cat model and its pose/orientation unchanged; remove only the
// three loose strawberry meshes so the playable character is just the cat.
// The bunny GLB contains two bunnies side by side, so keep the bunny2_* model.
const PARTS_TO_REMOVE = {
  cat: { names: ['Object_3', 'Object_5', 'Object_7'] },
  bunny: { prefixes: ['bunny1_'] },
  bear: {}
};

export function stripExtraParts(model, id) {
  const rule = PARTS_TO_REMOVE[id];
  if (!rule) return;
  const doomed = [];
  model.traverse((node) => {
    const byName = (rule.names || []).includes(node.name);
    const byPrefix = (rule.prefixes || []).some((prefix) => node.name.startsWith(prefix));
    if ((byName || byPrefix) && node.parent) doomed.push(node);
  });
  doomed.forEach((node) => node.parent && node.parent.remove(node));
}
