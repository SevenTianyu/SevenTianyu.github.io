// The URL fragment keeps the selected category across reloads and history navigation.
const filters = document.querySelector('.filters');
const buttons = [...document.querySelectorAll('.filters button')];
const rows = [...document.querySelectorAll('.post-list li')];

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
  window.addEventListener('hashchange', showCategory);
  showCategory();
  filters.hidden = false;
}
