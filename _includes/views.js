(() => {
  const origin = 'https://seventianyu.github.io';
  if (location.origin !== origin || window.top !== window.self) return;

  const endpoint = 'https://events.vercount.one/api/v2/log';
  const chinese = document.documentElement.lang === 'zh-CN';
  const format = new Intl.NumberFormat(chinese ? 'zh-CN' : 'en');
  const article = document.querySelector('main.reading > article > .article-meta > .views');

  // A pair shares its stable /content/ path, even if Chinese was published first.
  // Never include a query, fragment, referrer, cookie or visitor identifier.
  async function load(node, pathname) {
    const path = pathname.replace(/^\/zh\//, '/');
    if (!/^\/content\/[^/]+\.html$/.test(path)) return;
    const url = origin + path;
    const key = 'read:' + path;
    let countVisit = node === article;
    if (countVisit) {
      try {
        const last = Number(sessionStorage.getItem(key));
        if (Date.now() - last < 30 * 60 * 1000) countVisit = false;
      } catch { /* Tab storage can be unavailable in private browsing. */ }
    }

    try {
      const response = await fetch(countVisit ? endpoint : endpoint + '?url=' + encodeURIComponent(url), {
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        cache: 'no-store', signal: AbortSignal.timeout(6000),
        ...(countVisit && {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, isNewUv: false })
        })
      });
      if (!response.ok) return;
      const result = await response.json();
      const views = result?.data?.page_pv;
      if (result?.status !== 'success' || !Number.isSafeInteger(views) || views < 0) return;
      if (countVisit) {
        try { sessionStorage.setItem(key, String(Date.now())); } catch { /* Optional deduplication. */ }
      }
      const number = format.format(views);
      const label = number + (chinese ? ' 次阅读' : views === 1 ? ' view' : ' views');
      if (node === article) node.textContent = label;
      else {
        node.setAttribute('aria-label', label);
        node.title = label;
        node.querySelector('span').textContent = number;
      }
      node.hidden = false;
    } catch { /* Leave the counter hidden when offline or blocked. */ }
  }

  if (article) {
    function onVisible() {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onVisible);
      load(article, location.pathname);
    }
    document.addEventListener('visibilitychange', onVisible);
    onVisible();
  } else {
    // Only read counts for rows near the viewport, including newly revealed filters.
    const links = document.querySelectorAll('.post-list > li > a');
    const read = link => load(link.querySelector('.post-meta .views'), link.pathname);
    if (!('IntersectionObserver' in window)) return links.forEach(read);
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        read(entry.target);
      }
    }, { rootMargin: '160px 0px' });
    for (const link of links) observer.observe(link);
  }
})();
