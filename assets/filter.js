// The URL fragment keeps the selected category across reloads and history navigation.
const filters = document.querySelector('.filters');
const buttons = [...document.querySelectorAll('.filters button')];
const rows = [...document.querySelectorAll('.post-list li')];
const sort = document.querySelector('#post-sort');

// Jekyll supplies newest first, including a stable order for same-day posts.
// Always start from those rows so changing category never loses the sort.
function showOrder(order) {
  const dated = rows.filter(row => row.querySelector('time'));
  const undated = rows.filter(row => !row.querySelector('time'));
  if (order === 'oldest') dated.reverse();
  document.querySelector('.post-list').append(...dated, ...undated);
}

function restoreOrder() {
  const order = new URLSearchParams(location.search).get('sort') === 'oldest' ? 'oldest' : 'newest';
  sort.querySelector(`input[value="${order}"]`).checked = true;
  showOrder(order);
}

if (sort && rows.length) {
  // WebKit can drop :focus-visible when the arrow keys move between radios.
  sort.addEventListener('keydown', () => sort.classList.add('keyboard'));
  sort.addEventListener('pointerdown', () => sort.classList.remove('keyboard'));
  sort.addEventListener('change', event => {
    const order = event.target.value;
    showOrder(order);
    if (location.protocol === 'file:') return;
    const url = new URL(location.href);
    if (order === 'oldest') url.searchParams.set('sort', 'oldest');
    else url.searchParams.delete('sort');
    history.replaceState(history.state, '', url);
  });
  if (location.protocol !== 'file:') window.addEventListener('popstate', restoreOrder);
  restoreOrder();
  sort.hidden = false;
}

function showCategory() {
  const selected = buttons.find(button => encodeURIComponent(button.value) === location.hash.slice(1)) || buttons[0];
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === selected));
  for (const row of rows) {
    row.hidden = selected !== buttons[0] && row.dataset.category !== selected.value;
  }
  document.querySelector('.empty').hidden = rows.some(row => !row.hidden);
}

for (const button of buttons) {
  button.addEventListener('click', () => { location.hash = encodeURIComponent(button.value); });
}
if (filters) {
  // Back/Forward may change the sort query and category together without a hashchange.
  window.addEventListener('popstate', showCategory);
  window.addEventListener('hashchange', showCategory);
  showCategory();
  filters.hidden = false;
}
