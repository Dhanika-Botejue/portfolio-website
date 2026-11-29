// Seamless page switching: keep the sidebar in place and swap only the
// main content, so moving between pages has no full reload or white flash.
// Without JavaScript the links still work as normal page loads.
(function () {
  const cache = new Map();

  function isInternal(link) {
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return false;
    const url = new URL(link.href, location.href);
    return url.origin === location.origin &&
      (url.pathname.endsWith('.html') || url.pathname.endsWith('/'));
  }

  function load(url) {
    if (!cache.has(url)) {
      cache.set(url, fetch(url).then(function (res) {
        if (!res.ok) throw new Error(res.status);
        return res.text();
      }).catch(function (err) { cache.delete(url); throw err; }));
    }
    return cache.get(url);
  }

  // "/" and "/index.html" are the same page.
  function pageName(url) {
    return new URL(url, location.href).pathname.split('/').pop() || 'index.html';
  }

  function setActive(url) {
    const page = pageName(url);
    document.querySelectorAll('.nav a').forEach(function (a) {
      const isActive = pageName(a.href) === page;
      if (isActive && !a.classList.contains('active')) {
        a.classList.add('active');
        void a.offsetWidth; // restart the underline animation
      } else if (!isActive) {
        a.classList.remove('active');
      }
    });
  }

  async function go(url, push) {
    const content = document.querySelector('.content');
    let html;
    try {
      html = await load(url);
    } catch (e) {
      location.href = url; // fall back to a normal page load
      return;
    }
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const next = doc.querySelector('.content');
    if (!next) { location.href = url; return; }

    content.classList.add('is-leaving');
    await new Promise(function (r) { setTimeout(r, 120); });
    content.innerHTML = next.innerHTML;
    document.title = doc.title;
    if (push) history.pushState({}, '', url);
    setActive(url);
    window.scrollTo(0, 0);
    content.classList.remove('is-leaving');
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a');
    if (!isInternal(link)) return;
    e.preventDefault();
    if (link.href === location.href) return;
    go(link.href, true);
  });

  // Start loading a page as soon as the visitor hovers its link.
  document.addEventListener('mouseover', function (e) {
    const link = e.target.closest && e.target.closest('a');
    if (isInternal(link)) load(link.href).catch(function () {});
  });

  window.addEventListener('popstate', function () { go(location.href, false); });
})();
