(() => {
  const key = 'treeyeert-theme';
  const palette = document.getElementById('night-palette');
  const system = matchMedia(palette.media);
  const root = document.documentElement;
  let choice;

  function readChoice() {
    try {
      const saved = localStorage.getItem(key);
      return saved === 'dark' || saved === 'light' ? saved : null;
    } catch {
      return choice;
    }
  }

  // Resolve the first paint in the head. With JS disabled the media query still works.
  function apply(value) {
    choice = value;
    palette.media = choice ? (choice === 'dark' ? 'all' : 'not all') : system.media;
    root.dataset.theme = choice || (system.matches ? 'dark' : 'light');
  }
  apply(readChoice());

  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('theme-toggle');
    const reset = document.getElementById('theme-reset');

    function render() {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      toggle.title = 'Switch to ' + next + ' mode';
      if (root.lang === 'zh-CN') toggle.title = next === 'dark' ? '切换到夜间模式' : '切换到日间模式';
      toggle.setAttribute('aria-label', toggle.title);
      reset.hidden = !choice;
    }

    function choose(value) {
      apply(value);
      render();
      try {
        if (choice) localStorage.setItem(key, choice);
        else localStorage.removeItem(key);
      } catch { /* Keep the selection for this page if storage is unavailable. */ }
    }

    function refresh() {
      apply(readChoice());
      render();
    }

    toggle.addEventListener('click', () => choose(root.dataset.theme === 'dark' ? 'light' : 'dark'));
    reset.addEventListener('click', () => choose(null));
    system.addEventListener('change', () => { if (!choice) refresh(); });
    window.addEventListener('storage', event => { if (!event.key || event.key === key) refresh(); });
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    render();
    toggle.hidden = false;
  });
})();
