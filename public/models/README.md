# Sweetopia character models

Characters are listed in `src/game/characters.js`. Each one expects a `.glb` file in this folder with exactly this name:

| Character | File |
| --- | --- |
| Cat | `cute_cat_with_strawberries.glb` (already here) |
| White Bunny | `white_bunny.glb` |
| Bear | `bear.glb` |

Until a file exists, that character shows as "Coming soon" in the menu. If a bunny or bear file contains several animals or props, list the nodes to delete (`remove`) or the only nodes to keep (`keep`) in its entry in `characters.js`. Add each model's credit to the main README when you add the file.

Smaller files load faster, especially on phones: aim for about 30,000 triangles per character.
