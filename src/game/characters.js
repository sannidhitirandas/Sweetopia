// Playable characters. A model is only downloaded when the player picks it.
//
// To add a character: put its .glb in public/models/ and add an entry below.
//   file    name of the .glb inside public/models/ (exact capitalisation)
//   remove  names of extra nodes to delete after loading (props, other animals...)
//   keep    if set, ONLY these nodes (and what is inside them) are kept
//   height  how tall the character is in the game, in world units
//   facing  extra turn (radians) if the model walks backwards; use Math.PI to flip
export const CHARACTERS = [
  {
    id: 'cat',
    name: 'Cat',
    emoji: '🐱',
    file: 'cute_cat_with_strawberries.glb',
    remove: ['Object_3', 'Object_5', 'Object_7'], // the three strawberry meshes
    keep: null,
    height: 2.15,
    facing: 0,
  },
  {
    id: 'bunny',
    name: 'White Bunny',
    emoji: '🐰',
    file: 'white_bunny.glb',
    remove: [],
    keep: null, // set to the white bunny's node names if the file holds several animals
    height: 2.15,
    facing: 0,
  },
  {
    id: 'bear',
    name: 'Bear',
    emoji: '🐻',
    file: 'bear.glb',
    remove: [],
    keep: null,
    height: 2.15,
    facing: 0,
  },
];

export function getCharacter(id) {
  return CHARACTERS.find((character) => character.id === id) || null;
}

// A missing file can come back as an HTML page (the dev server does this), so check
// that the file really starts with the "glTF" marker instead of trusting the status code.
export async function isModelAvailable(url) {
  try {
    const response = await fetch(url, { headers: { Range: 'bytes=0-3' } });
    if (!response.ok || !response.body) return false;
    const reader = response.body.getReader();
    const { value } = await reader.read();
    reader.cancel().catch(() => {});
    return !!value && value.length >= 4 && String.fromCharCode(value[0], value[1], value[2], value[3]) === 'glTF';
  } catch {
    return false;
  }
}

export function loadSavedCharacterId() {
  try { return localStorage.getItem('sweetopia.character'); } catch { return null; }
}
export function saveCharacterId(id) {
  try { localStorage.setItem('sweetopia.character', id); } catch { /* private mode: just don't remember */ }
}
