// ===== Intro / landing screen =====
// Draws the island in white "ink", sprinkles every active worksite on it,
// and counts up the number of active worksites from your live data.
(() => {
  // ▼ CHANGE THIS to the borough file your map already loads (look for it in script.js)
  const BOROUGHS_URL  = 'data/montreal_boroughs.geojson';
  const WORKSITES_URL = 'data/worksites.geojson';
  const UPDATED_URL   = 'data/last_updated.json';

  const intro = document.getElementById('intro');
  if (!intro) return;

  const svg = document.getElementById('intro-island');
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = 600, H = 600, PAD = 16;
  const COUNT_SECONDS = 3;   // how long the count-up and the dots take
  const K = Math.cos(45.55 * Math.PI / 180); // keeps Montréal's shape right at this latitude
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  // ---------- helpers ----------
  function eachCoord(geom, fn) {
    if (!geom) return;
    const c = geom.coordinates;
    switch (geom.type) {
      case 'Point': fn(c); break;
      case 'MultiPoint': case 'LineString': c.forEach(fn); break;
      case 'MultiLineString': case 'Polygon': c.forEach(r => r.forEach(fn)); break;
      case 'MultiPolygon': c.forEach(p => p.forEach(r => r.forEach(fn))); break;
      case 'GeometryCollection': geom.geometries.forEach(g => eachCoord(g, fn)); break;
    }
  }

  function firstCoord(geom) {
    let first = null;
    eachCoord(geom, c => { if (!first) first = c; });
    return first;
  }

  function makeProjection(features) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    features.forEach(f => eachCoord(f.geometry, ([lon, lat]) => {
      const x = lon * K;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (lat < y0) y0 = lat; if (lat > y1) y1 = lat;
    }));
    const s = Math.min((W - 2 * PAD) / (x1 - x0), (H - 2 * PAD) / (y1 - y0));
    const ox = (W - (x1 - x0) * s) / 2;
    const oy = (H - (y1 - y0) * s) / 2;
    return ([lon, lat]) => [ox + (lon * K - x0) * s, oy + (y1 - lat) * s];
  }

  function rings(geom) {
    if (!geom) return [];
    if (geom.type === 'Polygon') return geom.coordinates;
    if (geom.type === 'MultiPolygon') return geom.coordinates.flat();
    return [];
  }

  function pathD(rs, proj) {
    return rs.map(r =>
      'M' + r.map(c => proj(c).map(n => n.toFixed(1)).join(',')).join('L') + 'Z'
    ).join('');
  }

  const nextFrame = fn => requestAnimationFrame(() => requestAnimationFrame(fn));

  function countUp(el, target, ms = 1600) {
    const fmt = n => n.toLocaleString('en-CA');
    if (reduceMotion) { el.textContent = fmt(target); intro.classList.add('counted'); return; }
    const t0 = performance.now();
    const step = now => {
      const p = Math.min((now - t0) / ms, 1);
      el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
      else intro.classList.add('counted');
    };
    requestAnimationFrame(step);
  }

  function showDate(u) {
    if (!u) return;
    const raw = u.last_updated || u.updated || u.updated_at || u.date || u.timestamp;
    const d = raw ? new Date(raw) : null;
    if (!d || isNaN(d)) return;
    document.getElementById('intro-date').textContent =
      'updated ' + d.toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' });
  }

  // ---------- drawing ----------
  function drawBoroughs(features, proj) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('filter', 'url(#ink)');
    svg.appendChild(g);
    features.forEach((f, i) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', pathD(rings(f.geometry), proj));
      p.setAttribute('class', 'b');
      p.setAttribute('pathLength', '1');
      if (!reduceMotion) p.style.transitionDelay = (i * 0.07) + 's';
      g.appendChild(p);
    });
    nextFrame(() => g.querySelectorAll('.b').forEach(p => p.classList.add('drawn')));
  }

  function drawWorksites(features, proj, startDelay) {
    const g = document.createElementNS(NS, 'g');
    svg.appendChild(g);
    features.forEach(f => {
      const c = firstCoord(f.geometry);
      if (!c) return;
      const [x, y] = proj(c);
      if (x < 0 || x > W || y < 0 || y > H) return;
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      dot.setAttribute('r', '1.7');
      dot.setAttribute('class', 'w');
if (!reduceMotion) dot.style.transitionDelay = (startDelay + COUNT_SECONDS * (1 - Math.cbrt(1 - Math.random()))) + 's';
      g.appendChild(dot);
    });
    nextFrame(() => g.querySelectorAll('.w').forEach(d => d.classList.add('on')));
  }

  // ---------- load data ----------
  const getJSON = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });

  Promise.allSettled([getJSON(BOROUGHS_URL), getJSON(WORKSITES_URL), getJSON(UPDATED_URL)])
    .then(([b, w, u]) => {
      const boroughs  = b.status === 'fulfilled' ? (b.value.features || []) : [];
      const worksites = w.status === 'fulfilled' ? (w.value.features || []) : [];
      if (b.status === 'rejected') console.warn('Intro: borough file not found — check BOROUGHS_URL in intro.js', b.reason);
      if (w.status === 'rejected') console.warn('Intro: worksites file not found', w.reason);

const dotsStart = boroughs.length && !reduceMotion ? 1.4 : 0;
if (worksites.length) {
  document.getElementById('intro-count').textContent = '0';
  setTimeout(() => countUp(document.getElementById('intro-count'), worksites.length, COUNT_SECONDS * 1000), dotsStart * 1000);
}     
      showDate(u.status === 'fulfilled' ? u.value : null);

      const base = boroughs.length ? boroughs : worksites;
      if (!base.length) return;
      const proj = makeProjection(base);
      if (boroughs.length) drawBoroughs(boroughs, proj);
      if (worksites.length) drawWorksites(worksites, proj, boroughs.length && !reduceMotion ? 1.4 : 0);
    });

  // ---------- scroll button ----------
  document.getElementById('intro-scroll').addEventListener('click', () => {
    const next = intro.nextElementSibling;
    if (next) next.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  });
})();

// ===== Page 2: Three key facts — paste at the BOTTOM of intro.js =====
// Everything is calculated from the live data files, so it updates on its own.
(() => {
  const BOROUGHS_URL  = 'data/montreal_boroughs.geojson';
  const WORKSITES_URL = 'data/worksites.geojson';

  const section = document.getElementById('facts');
  if (!section) return;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);

  // ---------- geometry helpers ----------
  function polys(geom) {
    if (!geom) return [];
    if (geom.type === 'Polygon') return [geom.coordinates];
    if (geom.type === 'MultiPolygon') return geom.coordinates;
    return [];
  }

  // area in km² (flat approximation, accurate enough at city scale)
  function ringAreaKm2(ring) {
    const kx = 111.32 * Math.cos(45.55 * Math.PI / 180), ky = 110.574;
    let s = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      s += ring[j][0] * kx * ring[i][1] * ky - ring[i][0] * kx * ring[j][1] * ky;
    }
    return Math.abs(s) / 2;
  }
  function areaKm2(geom) {
    let a = 0;
    polys(geom).forEach(p => p.forEach((r, k) => { a += k === 0 ? ringAreaKm2(r) : -ringAreaKm2(r); }));
    return a;
  }

  function inRing([x, y], ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function inGeom(pt, geom) {
    return polys(geom).some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h)));
  }
  function bbox(geom) {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    polys(geom).forEach(p => p[0].forEach(([x, y]) => {
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }));
    return b;
  }
  function firstCoord(geom) {
    if (!geom) return null;
    let c = geom.coordinates;
    while (Array.isArray(c) && Array.isArray(c[0])) c = c[0];
    return Array.isArray(c) && typeof c[0] === 'number' ? c : null;
  }

  // ---------- text helpers ----------
  // treats "Hydro-Québec" and "HYDRO-QUEBEC " as the same organization
  const key = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();

  function mostCommon(values) {
    const groups = new Map();
    values.forEach(v => {
      if (!v) return;
      const k = key(v);
      const g = groups.get(k) || { n: 0, spellings: new Map() };
      g.n++;
      g.spellings.set(v, (g.spellings.get(v) || 0) + 1);
      groups.set(k, g);
    });
    let best = null;
    groups.forEach(g => { if (!best || g.n > best.n) best = g; });
    if (!best) return null;
    const name = [...best.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return { name, n: best.n };
  }

  const NAME_KEYS = ['NOM', 'nom', 'Nom', 'name', 'Name', 'NAME', 'NOM_ARR', 'arrondissement', 'ARRONDISSEMENT', 'borough'];
  const fmtNum = (n, d = 0) => n.toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtDate = d => d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });

  // ---------- the three facts ----------
  function busiestBorough(boroughs, points) {
    let best = null;
    boroughs.forEach(f => {
      const area = areaKm2(f.geometry);
      if (area < 0.5) return;                       // skip tiny slivers
      const b = bbox(f.geometry);
      const inside = points.filter(p =>
        p.c[0] >= b[0] && p.c[0] <= b[2] && p.c[1] >= b[1] && p.c[1] <= b[3] && inGeom(p.c, f.geometry));
      if (!inside.length) return;
      const density = inside.length / area;
      if (!best || density > best.density) {
        const prop = NAME_KEYS.map(k => f.properties && f.properties[k]).find(Boolean);
        const fromPoints = mostCommon(inside.map(p => p.borough));
        best = { density, count: inside.length, name: prop || (fromPoints && fromPoints.name) || 'Unnamed borough' };
      }
    });
    return best;
  }

  function topOrganization(features) {
    const top = mostCommon(features.map(f => f.properties && f.properties.organization));
    return top ? { ...top, share: top.n / features.length * 100 } : null;
  }

  function longestPermit(features) {
    const now = Date.now();
    let best = null;
    features.forEach(f => {
      const p = f.properties || {};
      const raw = String(p.start_date || '');
      const start = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw + 'T00:00:00' : raw); // keep local date
      if (isNaN(start) || start > now) return;
      const days = Math.floor((now - start) / 86400000);
      if (!best || days > best.days) best = { days, start, p };
    });
    return best;
  }

  // ---------- animation ----------
  function countUp(el, target, decimals = 0, ms = 1600) {
    if (reduceMotion) { el.textContent = fmtNum(target, decimals); return; }
    const t0 = performance.now();
    const step = now => {
      const t = Math.min((now - t0) / ms, 1);
      el.textContent = fmtNum(target * (1 - Math.pow(1 - t, 3)), decimals);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function whenVisible(fn) {
    if (reduceMotion || !('IntersectionObserver' in window)) return fn();
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { threshold: 0.35 });
    io.observe(section);
  }

  // ---------- load + fill ----------
  const getJSON = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });

  Promise.all([getJSON(BOROUGHS_URL), getJSON(WORKSITES_URL)])
    .then(([b, w]) => {
      const worksites = w.features || [];
      const points = worksites
        .map(f => ({ c: firstCoord(f.geometry), borough: f.properties && f.properties.borough }))
        .filter(p => p.c);

      const busy = busiestBorough(b.features || [], points);
      const org  = topOrganization(worksites);
      const old  = longestPermit(worksites);

      if (busy) $('fact-density-detail').textContent = `${busy.name} · ${fmtNum(busy.count)} active worksites`;
      if (org)  $('fact-org-detail').textContent = `${org.name} · ${fmtNum(org.n)} worksites`;
      if (old)  $('fact-days-detail').textContent =
        [old.p.borough, old.p.organization, 'since ' + fmtDate(old.start)].filter(Boolean).join(' · ');

      whenVisible(() => {
        section.classList.add('visible');
        if (busy) countUp($('fact-density'), busy.density, 1);
        if (org)  countUp($('fact-org'), org.share, 0);
        if (old)  countUp($('fact-days'), old.days, 0);
      });
    })
    .catch(err => {
      console.warn('Facts: could not load data', err);
      section.classList.add('visible');
    });

  // ---------- button ----------
  $('facts-next').addEventListener('click', () => {
    window.scrollTo({
      top: section.offsetTop + section.offsetHeight,
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  });
})();

// ===== Light snow on the cover, only in December =====
(() => {
  if (new Date().getMonth() !== 11) return;                                // December only
  document.body.classList.add('is-december');                              // shows the Santa hat                             // December only
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;      // respect reduced motion
  const intro = document.getElementById('intro');
  if (!intro) return;

  const snow = document.createElement('div');
  snow.className = 'snow';
  snow.setAttribute('aria-hidden', 'true');

  for (let i = 0; i < 40; i++) {
    const flake = document.createElement('span');
    flake.style.left = Math.random() * 100 + '%';
    flake.style.animationDuration = (6 + Math.random() * 8) + 's';
    flake.style.animationDelay = (-Math.random() * 14) + 's';
    flake.style.setProperty('--size', (2 + Math.random() * 3) + 'px');
    flake.style.setProperty('--drift', (Math.random() * 40 - 20) + 'px');
    snow.appendChild(flake);
  }
  intro.appendChild(snow);
})();