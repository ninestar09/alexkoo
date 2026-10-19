export function init() {
      const root = document.getElementById('xp');
      if (!root) return function () {};
      const rows = Array.from(root.querySelectorAll('.xp-row'));
      const closeBtn = document.getElementById('xp-close');
      const nav = document.getElementById('xp-nav');
      const nextLabel = document.getElementById('xp-next-label');
      const dots = Array.from(nav.querySelectorAll('.xp-dots span'));
      const EXPAND_MS = 900;
      let current = -1;
      let busy = false;

      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const titleOf = (row) => row.dataset.name;

      function mountStage(row) {
        const src = row.dataset.src;
        const stage = row.querySelector('.xp-detail__stage');
        if (!src || stage.querySelector('iframe')) return;
        const frame = document.createElement('iframe');
        frame.allow = 'autoplay; fullscreen; xr-spatial-tracking';
        frame.title = titleOf(row);
        frame.addEventListener('load', () => {
          if (row.hasAttribute('data-strip-chrome')) {
            try {
              const d = frame.contentDocument;
              const s = d.createElement('style');
              s.textContent = '#header,#preloader,.sm-page-header{display:none!important}';
              d.head.appendChild(s);
            } catch (e) { /* cross-origin (file://) — chrome stays visible */ }
          }
          frame.classList.add('is-loaded');
          stage.classList.add('is-ready');
        });
        frame.src = src;
        stage.appendChild(frame);
      }

      // Unmount so only one WebGL experience runs at a time
      function unmountStage(row) {
        const stage = row.querySelector('.xp-detail__stage');
        const frame = stage.querySelector('iframe');
        if (!frame) return;
        frame.remove();
        stage.classList.remove('is-ready');
      }

      function syncChrome(i) {
        const row = rows[i];
        const detail = row.querySelector('.xp-detail');
        detail.appendChild(closeBtn);
        detail.appendChild(nav);
        closeBtn.hidden = false;
        nav.hidden = false;
        nav.style.setProperty('--accent', getComputedStyle(row).getPropertyValue('--accent'));
        dots.forEach((d, k) => d.classList.toggle('is-on', k === i));
        nextLabel.textContent = 'NEXT · ' + titleOf(rows[(i + 1) % rows.length]).toUpperCase();
        syncPaused();
      }

      // The clicked card morphs into the full stage; neighbours fold into strips
      const canMorph = typeof document.startViewTransition === 'function'
        && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      root.classList.toggle('has-vt', canMorph);

      async function morph(update) {
        if (!canMorph) {
          update();
          await wait(EXPAND_MS * 0.6);
          return;
        }
        try {
          await document.startViewTransition(update).finished;
        } catch (e) { /* skipped transitions still apply the update */ }
      }

      async function open(i) {
        if (busy || i === current) return;
        busy = true;
        const row = rows[i];
        await morph(() => {
          row.classList.add('is-open');
          root.classList.add('has-open');
          current = i;
          syncChrome(i);
        });
        mountStage(row);
        busy = false;
      }

      async function goTo(i) {
        if (busy || i === current) return;
        if (current < 0) return open(i);
        busy = true;
        const from = rows[current];
        const to = rows[i];
        unmountStage(from);
        await morph(() => {
          from.classList.remove('is-open');
          to.classList.add('is-open');
          current = i;
          syncChrome(i);
        });
        mountStage(to);
        busy = false;
      }

      async function close() {
        if (busy || current < 0) return;
        busy = true;
        const row = rows[current];
        unmountStage(row);
        await morph(() => {
          closeBtn.hidden = true;
          nav.hidden = true;
          row.classList.remove('is-open');
          root.classList.remove('has-open');
          current = -1;
          syncPaused();
        });
        busy = false;
      }

      let playHandle = null;
      let playMounting = false;
      let shapeName = 'cube';

      function disposePlay() {
        playMounting = false;
        if (playHandle && typeof playHandle.dispose === 'function') {
          try { playHandle.dispose(); } catch (e) {}
        }
        playHandle = null;
        const stage = root.querySelector('#xp-play');
        if (stage) stage.innerHTML = '';
      }

      function mountPlay() {
        const stage = root.querySelector('#xp-play');
        if (!stage || playHandle || playMounting) return;
        playMounting = true;
        if (!document.querySelector('link[href*="blackbox-hero.css"]')) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = 'assets/css/blackbox-hero.css?v=intro8';
          document.head.appendChild(link);
        }
        import('./blackbox-hero.js?v=shape2').then((mod) => {
          playMounting = false;
          if (!stage.isConnected || playHandle) return;
          const dataRow = stage.closest('.xp-row');
          if (dataRow && dataRow.classList.contains('is-paused')) return;
          playHandle = mod.mountBlackboxHero(stage, {
            title: '',
            subtitle: '',
            subtitleLines: [],
            logoOpacity: 0,
            hudOpacity: 0,
            popups: false,
            dynamicColor: true,
            colorSpeed: 0.28,
            colorAmp: 0.9,
            iridescence: 1.25,
            iridSpread: 1,
            glint: 0.48,
            shape: shapeName,
          });
        }).catch(() => { playMounting = false; });
      }

      function syncPlay() {
        const dataRow = root.querySelector('.xp-row[data-theme="data"]');
        if (dataRow && dataRow.classList.contains('is-open')) mountPlay();
        else disposePlay();
      }

      function syncPaused() {
        rows.forEach((r, k) => r.classList.toggle('is-paused', current >= 0 && k !== current));
        syncPlay();
      }

      rows.forEach((row, i) => {
        row.querySelectorAll('[data-xp-open]').forEach((el) => {
          el.addEventListener('click', () => { if (current < 0) open(i); });
        });
        row.querySelector('[data-xp-peek]').addEventListener('click', () => goTo(i));
      });

      root.querySelectorAll('[data-shape]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          shapeName = btn.dataset.shape;
          root.querySelectorAll('[data-shape]').forEach((b) => b.classList.toggle('is-on', b === btn));
          if (playHandle && playHandle.setShape) playHandle.setShape(shapeName);
        });
      });

      closeBtn.addEventListener('click', close);
      nav.querySelectorAll('[data-xp-step]').forEach((b) => {
        b.addEventListener('click', () => {
          const n = rows.length;
          goTo((current + Number(b.dataset.xpStep) + n) % n);
        });
      });

      function onKey(e) {
        if (!root.isConnected || current < 0) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowDown' || e.key === 'PageDown') goTo((current + 1) % rows.length);
        if (e.key === 'ArrowUp' || e.key === 'PageUp') goTo((current - 1 + rows.length) % rows.length);
      }
      document.addEventListener('keydown', onKey);
      syncPlay();

      return function dispose() {
        document.removeEventListener('keydown', onKey);
        disposePlay();
        rows.forEach(unmountStage);
      };
}
