// v12.5: our own suggestion list directly under a box (customer names, items, vegetables, heads).
// On Android, Chrome shows <datalist> suggestions only in the strip above the keyboard, which is easy to miss.
// Every <input list="…"> in the app is turned into this: the options come from the same <datalist>.
const MAX = 40;
let box = null, cur = null;

function convert(input) {
  if (!input.getAttribute('list')) return;
  input.dataset.suggest = input.getAttribute('list');
  input.removeAttribute('list');
}
function convertAll(root) {
  if (root.matches?.('input[list]')) convert(root);
  root.querySelectorAll?.('input[list]').forEach(convert);
}
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) convertAll(n); })
  .observe(document.documentElement, { childList: true, subtree: true });
convertAll(document);

function options(input) {
  const dl = document.getElementById(input.dataset.suggest);
  if (!dl) return [];
  const all = [...dl.options].map((o) => o.value).filter(Boolean);
  const qv = input.value.trim().toLowerCase();
  if (!qv) return all.slice(0, MAX);
  const starts = all.filter((v) => v.toLowerCase().startsWith(qv));
  const has = all.filter((v) => !v.toLowerCase().startsWith(qv) && v.toLowerCase().includes(qv));
  return [...starts, ...has].filter((v) => v.toLowerCase() !== qv).slice(0, MAX);
}

function hide() { box?.remove(); box = null; cur = null; }

function show(input) {
  if (input.readOnly || input.disabled) return hide();
  const list = options(input);
  if (!list.length) return hide();
  const field = input.parentElement;
  if (!box || cur !== input) {
    hide();
    box = document.createElement('div');
    box.className = 'suggestbox';
    box.setAttribute('role', 'listbox');
    field.classList.add('hassuggest');
    field.appendChild(box);
    cur = input;
  }
  box.innerHTML = '';
  for (const v of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'suggestopt'; b.textContent = v; b.setAttribute('role', 'option');
    // pointerdown keeps the keyboard and focus on the box while choosing
    b.addEventListener('pointerdown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      hide();
    });
    box.appendChild(b);
  }
}

document.addEventListener('focusin', (e) => { const t = e.target; if (t.matches?.('input[data-suggest]')) show(t); else if (box && !box.contains(t)) hide(); });
document.addEventListener('input', (e) => { if (e.target.matches?.('input[data-suggest]') && e.isTrusted) show(e.target); });
document.addEventListener('focusout', (e) => { if (e.target === cur) setTimeout(() => { if (document.activeElement !== cur) hide(); }, 150); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box) { e.stopPropagation(); hide(); } }, true);
document.getElementById('modal')?.addEventListener('close', hide);
