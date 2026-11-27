// v12.6: phone-fit for every page, done once for the whole app.
//  1) Tables with 4+ columns get a label on every cell, so on phones (CSS) each row shows as a card.
//  2) A row's small buttons (✏️ / 📩 / 🗑️ …) go into one ⋯ menu when there are two or more.
const MENU_MIN = 2;

function labelTable(t) {
  if (t.dataset.mob) return;
  const heads = [...t.querySelectorAll(':scope > thead th')].map((th) => th.textContent.trim());
  t.dataset.mob = '1';
  if (heads.length < 4) return;
  if (t.closest('#reportOut, .report, .diarysheet')) return; // રિપોર્ટ page keeps its table layout (owner's choice)
  t.classList.add('mob');
  t.closest('.tablewrap')?.classList.add('mobwrap');
  for (const tr of t.querySelectorAll(':scope > tbody > tr, :scope > tfoot > tr')) {
    let col = 0;
    for (const td of tr.children) {
      if (!td.dataset.label) td.dataset.label = heads[col] || '';
      if (!td.textContent.trim() && !td.querySelector('button,a,input,select,img')) td.classList.add('mobempty');
      col += Number(td.getAttribute('colspan') || 1);
    }
    tr.firstElementChild?.classList.add('mobtitle');
    if ([...tr.children].every((td) => td.classList.contains('mobempty'))) tr.classList.add('mobemptyrow'); // blank lines for writing by hand
  }
}

function toMenu(group) {
  if (group.dataset.menu) return;
  const btns = [...group.querySelectorAll(':scope > .btn, :scope > a.btn')];
  group.dataset.menu = '1';
  if (btns.length < MENU_MIN) return;
  const d = document.createElement('details');
  d.className = 'kebab noprint';
  d.innerHTML = '<summary aria-label="વધુ">⋯</summary><div class="kmenu"></div>';
  const menu = d.lastElementChild;
  for (const b of btns) {
    b.classList.add('kitem');
    // icon-only buttons (💳 📩 👥 ✏️) get their name next to the icon inside the menu
    const t = b.textContent.trim(), name = b.getAttribute('title');
    if (name && !/[\u0A80-\u0AFFa-zA-Z]/.test(t)) b.textContent = `${t} ${name}`;
    menu.appendChild(b);
  }
  group.appendChild(d);
  group.classList.add('hasmenu');
  group.closest('td')?.classList.add('mobmenu');
  group.closest('.record')?.classList.add('recmenu');
}

function apply(root) {
  if (!root.querySelectorAll) return;
  if (root.matches?.('table')) labelTable(root);
  root.querySelectorAll('table').forEach(labelTable);
  root.querySelectorAll('.rowactions').forEach(toMenu);
  // a table cell holding several buttons without a .rowactions wrapper
  root.querySelectorAll('table.mob td').forEach((td) => {
    if (td.dataset.menu || td.querySelector('.rowactions,.kebab')) return;
    if (td.querySelectorAll(':scope > .btn').length >= MENU_MIN) toMenu(td);
  });
}

let pending = false;
new MutationObserver(() => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; apply(document.body); });
}).observe(document.documentElement, { childList: true, subtree: true });
apply(document.body);
