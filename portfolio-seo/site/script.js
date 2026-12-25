(function () {
  const hero = document.getElementById("hero");
  const out = document.getElementById("glyph-art");
  const bg = document.getElementById("pixels");
  const bctx = bg.getContext("2d");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const glyphs = ["/", "@", "O", "M"];
  const pointer = { x: -9999, y: -9999 };

  let state = null; // {grid, cols, rows, mode}
  let dpr = 1,
    W = 0,
    H = 0;

  /* ---------- glyph name ---------- */
  function build(lines, cols) {
    const fontSize = 42;
    const font = `900 ${fontSize}px Arial Black, Impact, sans-serif`;
    const c = document.createElement("canvas");
    const x = c.getContext("2d");
    x.font = font;
    const widest = Math.max(...lines.map((l) => x.measureText(l).width));
    const tw = Math.ceil(widest) + 20;
    const lineH = Math.ceil(fontSize * 1.35);
    const th = lineH * lines.length;
    c.width = tw;
    c.height = th;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, tw, th);
    x.fillStyle = "#000";
    x.font = font;
    x.textBaseline = "middle";
    x.textAlign = "center";
    lines.forEach((l, i) => x.fillText(l, tw / 2, lineH * (i + 0.5)));

    const rows = Math.round((th / tw) * cols * 0.92);
    const s = document.createElement("canvas");
    s.width = cols;
    s.height = rows;
    const sx = s.getContext("2d");
    sx.drawImage(c, 0, 0, cols, rows);
    const d = sx.getImageData(0, 0, cols, rows).data;
    const grid = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let i = 0; i < cols; i++) {
        const k = (y * cols + i) * 4;
        row.push(
          1 - (d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114) / 255,
        );
      }
      grid.push(row);
    }
    return { grid, cols, rows };
  }

  function fitGlyph() {
    const avail = hero.clientWidth - 40;
    out.style.fontSize = Math.min(14, avail / (state.cols * 0.72)) + "px";
  }

  function drawGlyph(t) {
    const { grid, cols, rows } = state;
    const r = out.getBoundingClientRect();
    const px = ((pointer.x - r.left) / r.width) * cols;
    const py = ((pointer.y - r.top) / r.height) * rows;
    const lines = [];
    for (let y = 0; y < rows; y++) {
      let html = "";
      for (let x = 0; x < cols; x++) {
        const base = grid[y][x];
        if (base < 0.14) {
          html += " ";
          continue;
        }
        const wave = Math.sin(x * 0.22 + y * 0.14 - t) * 0.14;
        const dist = Math.hypot(x - px, y - py);
        const boost = dist < 8 ? (1 - dist / 8) * 0.35 : 0;
        const level = Math.min(1, Math.max(0, base + wave + boost));
        const ch = glyphs[(x + y + Math.floor(t * 2)) % glyphs.length];
        if (level < 0.22) html += " ";
        else if (level < 0.48)
          html += `<span class="g-edge">${ch === "M" ? "O" : ch}</span>`;
        else if (level < 0.74) html += `<span class="g-mid">${ch}</span>`;
        else html += `<span class="g-core">O</span>`;
      }
      lines.push(html);
    }
    out.innerHTML = lines.join("\n");
  }

  /* ---------- pixel grid ---------- */
  const CELL = 28;
  function hash(x, y) {
    let h = x * 374761393 + y * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function sizeBg() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = hero.clientWidth;
    H = hero.clientHeight;
    bg.width = W * dpr;
    bg.height = H * dpr;
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawBg(time) {
    const cs = getComputedStyle(document.documentElement);
    const grid = cs.getPropertyValue("--grid").trim();
    const acc = cs.getPropertyValue("--accent").trim();
    const la = cs.getPropertyValue("--grid-line-alpha").trim();
    const hr = hero.getBoundingClientRect();
    const mx = pointer.x - hr.left,
      my = pointer.y - hr.top;

    bctx.clearRect(0, 0, W, H);
    const cols = Math.ceil(W / CELL),
      rows = Math.ceil(H / CELL);

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const n = hash(i, j);
        let a = 0;
        if (n > 0.8) {
          const tw = reduced
            ? 0.5
            : 0.5 + 0.5 * Math.sin(time * 0.0007 * (0.4 + n) + n * 60);
          a = tw * 0.16;
        }
        const cx = i * CELL + CELL / 2,
          cy = j * CELL + CELL / 2;
        const d = Math.hypot(cx - mx, cy - my);
        if (d < 150) a += (1 - d / 150) * 0.55;
        if (a > 0.01) {
          bctx.fillStyle = `rgba(${acc}, ${Math.min(a, 0.7)})`;
          bctx.fillRect(i * CELL + 2, j * CELL + 2, CELL - 3, CELL - 3);
        }
      }
    }

    bctx.strokeStyle = `rgba(${grid}, ${la})`;
    bctx.lineWidth = 1;
    bctx.beginPath();
    for (let i = 0; i <= cols; i++) {
      bctx.moveTo(i * CELL + 0.5, 0);
      bctx.lineTo(i * CELL + 0.5, H);
    }
    for (let j = 0; j <= rows; j++) {
      bctx.moveTo(0, j * CELL + 0.5);
      bctx.lineTo(W, j * CELL + 0.5);
    }
    bctx.stroke();
  }

  /* ---------- layout + loop ---------- */
  function setMode() {
    const narrow = hero.clientWidth < 640;
    const mode = narrow ? "stack" : "line";
    if (!state || state.mode !== mode) {
      state = narrow
        ? build(["Imrane", "Erraji"], 56)
        : build(["Imrane Erraji"], 110);
      state.mode = mode;
    }
    fitGlyph();
  }

  // Skip drawing while the hero is scrolled out of view.
  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(hero);

  function frame(time) {
    if (visible) {
      drawGlyph(time * 0.003);
      drawBg(time);
    }
    if (!reduced) requestAnimationFrame(frame);
  }

  hero.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (reduced) frame(0);
  });
  hero.addEventListener("pointerleave", () => {
    pointer.x = pointer.y = -9999;
    if (reduced) frame(0);
  });
  window.addEventListener("resize", () => {
    sizeBg();
    setMode();
    if (reduced) frame(0);
  });

  sizeBg();
  setMode();
  requestAnimationFrame(frame);
})();

(async () => {
  const username = "imrane-erraji"; // ← change this

  // Shown when a request fails and this browser has no saved copy.
  // Fill in your real numbers.
  const FALLBACK = {
    name: "Imrane Erraji",
    login: username,
    avatar_url: `https://imrane-erraji.github.io/Portofolio/pfp.jpeg`,
    html_url: `https://github.com/${username}`,
    bio: "JavaScript Web Developer",
    location: "morocco",
    public_repos: "4",
    contributions: "72",
  };

  const $ = (id) => document.getElementById(id);
  const key = `gh-data-${username}`;
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}

  function render(d) {
    $("gh-avatar").src = d.avatar_url;
    $("gh-avatar").alt = `${d.name}'s avatar`;
    $("gh-name").textContent = d.name;
    $("gh-login").textContent = `@${d.login}`;
    $("gh-bio").textContent = d.bio || "";
    $("gh-bio").hidden = !d.bio;
    $("gh-location").textContent = d.location ? `📍 ${d.location}` : "";
    $("gh-repos").textContent = d.public_repos.toLocaleString("en");
    $("gh-contributions").textContent = d.contributions.toLocaleString("en");
    $("gh-link").href = d.html_url;
    $("gh-profile").hidden = false;
  }

  $("gh-avatar").onerror = (e) => (e.target.style.display = "none");

  // Show something right away, then update with live data.
  const data = { ...FALLBACK, ...saved };
  render(data);

  async function getJSON(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`${res.status} from ${url}`);
    return res.json();
  }

  // The two requests are independent: one can fail without losing the other.
  const [profile, history] = await Promise.allSettled([
    getJSON(`https://api.github.com/users/${username}`),
    getJSON(`https://github-contributions-api.jogruber.de/v4/${username}`),
  ]);

  if (profile.status === "fulfilled") {
    const u = profile.value;
    Object.assign(data, {
      name: u.name || u.login,
      login: u.login,
      avatar_url: u.avatar_url,
      html_url: u.html_url,
      bio: u.bio,
      location: u.location,
      public_repos: u.public_repos,
    });
  }
  if (history.status === "fulfilled") {
    // Add up every year's total.
    data.contributions = Object.values(history.value.total).reduce(
      (sum, n) => sum + n,
      0,
    );
  }

  render(data);

  if (profile.status === "fulfilled" || history.status === "fulfilled") {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {}
  }
})();

(() => {
  const card = document.querySelector("#github .gh-card");
  const canvas = document.getElementById("gh-wall");
  const ctx = canvas.getContext("2d");
  const symbols = "01{}[]<>()/\\|;:=+-*&%$#@!?_~^";
  const size = 18;
  let cells = [];

  const symbol = () => symbols[Math.floor(Math.random() * symbols.length)];
  const shade = () =>
    ["#e9eaed", "#e1e3e7", "#d7d9de"][Math.floor(Math.random() * 3)];

  function draw(c) {
    ctx.clearRect(c.x, c.y, size, size);
    ctx.fillStyle = c.color;
    ctx.fillText(c.char, c.x + size / 2, c.y + size / 2);
  }

  function setup() {
    const w = card.clientWidth,
      h = card.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    cells = [];
    for (let y = 0; y < h; y += size)
      for (let x = 0; x < w; x += size)
        cells.push({ x, y, char: symbol(), color: shade() });
    cells.forEach(draw);
  }

  new ResizeObserver(setup).observe(card);

  // Change about 1% of the symbols 5 times a second. Raise 200 to slow it down.
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  setInterval(() => {
    if (still.matches) return;
    for (let i = 0; i < cells.length * 0.01; i++) {
      const c = cells[Math.floor(Math.random() * cells.length)];
      c.char = symbol();
      c.color = shade();
      draw(c);
    }
  }, 200);
})();
