// The URL fragment keeps the selected category across reloads and history navigation.
const filters = document.querySelector('.filters');
const buttons = [...document.querySelectorAll('.filters button')];
const rows = [...document.querySelectorAll('.post-list li')];
const sort = document.querySelector('#post-sort');
const language = document.querySelector('.language');

function syncLanguageLink() {
  if (!language) return;
  language.search = sort.querySelector('#oldest').checked ? '?sort=oldest' : '';
  language.hash = buttons.find(button => button.value === location.hash.slice(1))?.value || '';
}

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
    syncLanguageLink();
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

// Measure the labels so the same stroke follows any font or screen width.
function placeUnderline(animate = false) {
  const active = filters.querySelector('[aria-pressed="true"]').getBoundingClientRect();
  const center = active.left + active.width / 2 - filters.getBoundingClientRect().left;
  const next = center + 'px';
  if (filters.style.getPropertyValue('--filter-center') === next) return;
  filters.classList.toggle('sliding', animate);
  filters.style.setProperty('--filter-center', next);
}

function showCategory(event) {
  const selected = buttons.find(button => encodeURIComponent(button.value) === location.hash.slice(1)) || buttons[0];
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === selected));
  for (const row of rows) {
    row.hidden = selected !== buttons[0] && row.dataset.category !== selected.value;
  }
  document.querySelector('.empty').hidden = rows.some(row => !row.hidden);
  placeUnderline(Boolean(event));
  syncLanguageLink();
}

for (const button of buttons) {
  button.addEventListener('click', () => { location.hash = encodeURIComponent(button.value); });
}
if (filters) {
  // Back/Forward may change the sort query and category together without a hashchange.
  window.addEventListener('popstate', showCategory);
  window.addEventListener('hashchange', showCategory);
  filters.hidden = false;
  showCategory();
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => placeUnderline());
    for (const element of [filters, ...buttons]) observer.observe(element);
  } else {
    window.addEventListener('resize', () => placeUnderline());
  }
}
