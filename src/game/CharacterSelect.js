import { isModelAvailable } from './characters.js';

// Full-screen "pick your character" overlay. It only reports the choice; main.js loads the model.
export function createCharacterSelect({ characters, baseUrl, lastId, onChoose, onOpen }) {
  const root = document.createElement('section');
  root.className = 'select';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'select-title');
  root.innerHTML =
    '<div class="select-panel">' +
    '<h1 id="select-title">Pick your friend</h1>' +
    '<p>Who will explore Candy Island?</p>' +
    '<div class="select-cards"></div>' +
    '<button type="button" class="select-back" hidden>Back to the game</button>' +
    '</div>';
  document.querySelector('#app').appendChild(root);

  const cardsEl = root.querySelector('.select-cards');
  const backButton = root.querySelector('.select-back');
  const cards = new Map();
  let currentId = null; // the character already in the game, if any

  characters.forEach((character) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'select-card';
    card.disabled = true;
    card.innerHTML =
      '<span class="select-emoji" aria-hidden="true">' + character.emoji + '</span>' +
      '<strong>' + character.name + '</strong><small>Checking…</small>';
    card.addEventListener('click', () => {
      if (card.disabled) return;
      currentId = character.id;
      close();
      onChoose(character);
    });
    cardsEl.appendChild(card);
    cards.set(character.id, card);
    isModelAvailable(baseUrl + 'models/' + character.file).then((ok) => {
      card.disabled = !ok;
      card.querySelector('small').textContent = ok ? (character.id === currentId ? 'Playing now' : 'Tap to play') : 'Coming soon';
      if (ok && !root.hidden && root.contains(document.activeElement) === false) focusDefault();
    });
  });

  function focusDefault() {
    const preferred = cards.get(currentId) || cards.get(lastId);
    const target = preferred && !preferred.disabled ? preferred : [...cards.values()].find((card) => !card.disabled);
    if (target) target.focus({ preventScroll: true });
  }
  function open() {
    onOpen();
    cards.forEach((card, id) => {
      if (card.disabled) return;
      card.querySelector('small').textContent = id === currentId ? 'Playing now' : 'Tap to play';
      card.classList.toggle('current', id === currentId);
    });
    backButton.hidden = currentId === null;
    root.hidden = false;
    focusDefault();
  }
  function close() { root.hidden = true; }

  backButton.addEventListener('click', close);
  window.addEventListener('keydown', (event) => {
    if (!root.hidden && event.code === 'Escape' && currentId !== null) close();
  });

  return { open, close, isOpen: () => !root.hidden };
}
