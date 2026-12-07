// Runtime-only tweaks for the supplied character GLBs. The files in public/models
// are never edited. Only the duplicate bunny in its source scene is hidden in the
// in-memory copy so the player gets one controllable bunny.
//
// The cat is deliberately left completely intact, including its strawberry meshes.
// All supplied models face +Z and stand upright after GLTFLoader applies their
// root transforms, so no character-specific rotation correction is applied.
const PARTS_TO_REMOVE = {
  cat: {},
  // The bunny GLB holds two bunnies side by side (bunny1_* brown, bunny2_* white
  // with pink ears). Keep one playable bunny.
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
