// Runtime-only tweaks for the supplied character GLBs. The files in public/models
// are never edited: unwanted nodes are dropped from the in-memory copy before the
// model is measured and scaled.
//
// All three models face +Z and stand upright once GLTFLoader has applied the
// Sketchfab root transform, so no orientation fix is needed.
const PARTS_TO_REMOVE = {
  // The cat GLB bundles three loose strawberries beside the cat.
  cat: { names: ['Object_3', 'Object_5', 'Object_7'] },
  // The bunny GLB holds two bunnies side by side (bunny1_* brown, bunny2_* white
  // with pink ears). Keep one; change this prefix to 'bunny2_' to switch.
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
