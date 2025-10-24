(() => {
  const TAU = Math.PI * 2;
  const EPS = 1e-7;
  const SPIN_AGAIN = "Spin again!";
  const MAX_ENTRIES = 10; // including the pinned "Spin again!" row

  const canvas = document.getElementById('wheel');
  const ctx = canvas.getContext('2d');
  const spinBtn = document.getElementById('spinBtn');
  const resultEl = document.getElementById('result');
  const rowsEl = document.getElementById('rows');
  const addRowBtn = document.getElementById('addRow');
  const capMsg = document.getElementById('capMsg');
  const shimmerEl = document.getElementById('shimmer');
  const themeToggle = document.getElementById('themeToggle');
  const themeIcon = document.getElementById('themeIcon');

  // Confetti canvas
  const confettiCanvas = document.getElementById('confetti');
  const confettiCtx = confettiCanvas.getContext('2d');

  let rotation = 0;
  let spinning = false;

  // ---------- Helpers ----------
  const clampLen = (s, n = 28) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  const norm = a => { a%=TAU; return a<0 ? a+TAU : a; };
  const cwDelta = (from,to) => norm(to-from);

  // ---------- Bootstrap color mode ----------
  const THEME_KEY = 'bs-theme';
  function applyTheme(mode){
    document.documentElement.setAttribute('data-bs-theme', mode);
    themeIcon.textContent = mode === 'dark' ? '☀️' : '🌙';
  }
  function initTheme(){
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark'){
      applyTheme(saved);
    } else {
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      applyTheme(prefersDark ? 'dark' : 'light');
    }
  }
  themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-bs-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
    drawWheel();
  });
  initTheme();

  // ---------- Rows / Entries ----------
  function ensureSpinAgainRow(){
    let row = rowsEl.querySelector('.entry-row.spin-again');
    if (row) return row;

    row = document.createElement('div');
    row.className = 'entry-row input-group spin-again';
    row.dataset.pinned = 'true';
    row.innerHTML = `
      <span class="input-group-text" title="Pinned" aria-hidden="true">🔒</span>
      <input class="form-control" type="text" value="${SPIN_AGAIN}" disabled aria-label="Spin again (pinned)"/>
    `;
    rowsEl.prepend(row);
    return row;
  }

  function getEntries(){
    ensureSpinAgainRow();
    const inputs = Array.from(rowsEl.querySelectorAll('input'));
    const vals = inputs.map(i => i.value.trim()).filter(Boolean);
    return vals.slice(0, MAX_ENTRIES);
  }

  function updateCapStatus(){
    const count = rowsEl.children.length;
    const reached = count >= MAX_ENTRIES;
    addRowBtn.disabled = reached;
    capMsg.textContent = reached ? `Max ${MAX_ENTRIES} entries reached` : "";
  }

  function addRow(value=""){
    if (rowsEl.children.length >= MAX_ENTRIES){ updateCapStatus(); return null; }
    const row = document.createElement('div');
    row.className = 'entry-row input-group';
    row.innerHTML = `
      <input class="form-control" type="text" placeholder="Add a name…" value="${(value||"").replace(/"/g,'&quot;')}" />
      <button type="button" class="btn btn-outline-secondary btn-sm btn-delete" aria-label="Delete row">✕</button>
    `;
    const input = row.querySelector('input');
    const del = row.querySelector('.btn-delete');

    input.addEventListener('input', drawWheel);
    input.addEventListener('keydown', (e)=>{ if(e.key==='Enter' && (e.metaKey||e.ctrlKey)) addRow(""); });
    del.addEventListener('click', ()=>{
      row.remove();
      ensureSpinAgainRow();
      updateCapStatus();
      drawWheel();
    });

    rowsEl.appendChild(row);
    updateCapStatus();
    return input;
  }

  addRowBtn.addEventListener('click', ()=>{
    const input = addRow("");
    if (input) input.focus();
    drawWheel();
  });

  function triggerShimmer(){
    shimmerEl.classList.remove('active');
    void shimmerEl.offsetWidth;
    shimmerEl.classList.add('active');
    setTimeout(()=>shimmerEl.classList.remove('active'), 1000);
  }

  // ---------- Colors ----------
  function vibrantFor(i, n){
    const hue = (i * (360 / n) + 6) % 360;
    const sat = 85, light = 60;
    return `hsl(${hue} ${sat}% ${light}%)`;
  }

  // ---------- Canvas sizing ----------
  function resizeCanvas(){
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const size = Math.min(canvas.parentElement.clientWidth, canvas.parentElement.clientHeight);
    const s = (size || canvas.parentElement.clientWidth);
    canvas.width = Math.floor(s * dpr);
    canvas.height = Math.floor(s * dpr);
    canvas.style.width = Math.floor(s) + 'px';
    canvas.style.height = Math.floor(s) + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function roundedRectPath(ctx, x, y, w, h, r){
    const rr = Math.min(r, h/2, w/2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function fitLabelToArc(label, baseFont, anchorRadius, theta){
    let fontSize = baseFont;
    const minFont = 10;
    let text = label;
    let padX, padY, tw, pillW, pillH;
    const maxWidth = anchorRadius * theta * 0.9;

    for (let i=0;i<6;i++){
      padX = Math.max(8, fontSize * 0.5);
      padY = Math.max(5, fontSize * 0.35);
      ctx.font = `800 ${fontSize}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Inter, Roboto, Arial`;
      tw = ctx.measureText(text).width;
      pillW = tw + padX * 2;
      pillH = fontSize + padY * 2;

      if (pillW <= maxWidth) break;

      const ratio = Math.max(0.6, maxWidth / pillW);
      fontSize *= ratio;

      if (fontSize < minFont){
        text = clampLen(text, Math.max(6, Math.floor(label.length * 0.7)));
        fontSize = minFont;
      }
    }
    return { fontSize, text, pillW, pillH, padX, padY };
  }

  // ---------- Draw wheel ----------
  function drawWheel(){
    resizeCanvas();
    ensureSpinAgainRow();

    const names = getEntries();
    const n = names.length;
    const theta = TAU / n;

    const w = canvas.width / (window.devicePixelRatio || 1);
    const h = canvas.height / (window.devicePixelRatio || 1);
    const cx = w / 2, cy = h / 2;
    const r = Math.min(cx, cy) - 8;

    ctx.clearRect(0,0,w,h);

    // outer subtle ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, TAU);
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--bs-border-color').trim() || 'rgba(0,0,0,.1)';
    ctx.lineWidth = 6;
    ctx.stroke();

    for (let i=0;i<n;i++){
      const a0 = rotation + i*theta;
      const a1 = a0 + theta;

      // slice
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1, false);
      ctx.closePath();
      ctx.fillStyle = vibrantFor(i, n);
      ctx.fill();

      // separator
      ctx.lineWidth = Math.max(1, r * 0.006);
      ctx.strokeStyle = 'rgba(0,0,0,.18)';
      ctx.stroke();

      // label (sticks to its own slice, mirrored on left side)
      const rawLabel = names[i];
      const mid = (a0 + a1) / 2;
      const rot = norm(mid);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);

      const anchor = r * 0.88;
      const baseFont = Math.max(14, Math.min(22, r * 0.11));
      const fit = fitLabelToArc(rawLabel, baseFont, anchor, theta);

      const flip = rot > Math.PI/2 && rot < 3*Math.PI/2;
      if (flip) ctx.rotate(Math.PI);
      const dir = flip ? -1 : 1;

      // pill
      ctx.save();
      const leftX = dir === 1 ? (anchor - fit.pillW) : (-anchor);
      ctx.translate(leftX, -fit.pillH/2);
      roundedRectPath(ctx, 0, 0, fit.pillW, fit.pillH, fit.pillH/2);
      const pillBg = getComputedStyle(document.documentElement).getPropertyValue('--wheel-pill-bg').trim() || '#ffffff';
      ctx.fillStyle = pillBg;
      ctx.shadowColor = 'rgba(0,0,0,.12)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      ctx.fill();
      ctx.restore();

      // text
      ctx.font = `800 ${fit.fontSize}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Inter, Roboto, Arial`;
      const pillText = getComputedStyle(document.documentElement).getPropertyValue('--pill-text').trim() || '#212529';
      ctx.fillStyle = pillText;
      ctx.textAlign = dir === 1 ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      const textX = dir === 1 ? (anchor - fit.padX) : (-anchor + fit.padX);
      ctx.fillText(fit.text, textX, 0);

      ctx.restore();
    }

    // inner ring
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, 0, TAU);
    ctx.strokeStyle = 'rgba(0,0,0,.08)';
    ctx.lineWidth = r * 0.08;
    ctx.stroke();

    // edge highlight
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.5, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // ---------- Selection ----------
  function selectedIndex(){
    const names = getEntries();
    const n = names.length;
    const theta = TAU / n;
    const pointerAngle = -Math.PI/2;
    const a = norm(pointerAngle - norm(rotation));
    let idx = Math.floor((a + EPS) / theta);
    if (idx >= n) idx = n-1;
    return idx;
  }

  // ---------- Spin logic ----------
  function easeOutCubic(t){ return 1 - Math.pow(1 - t, 3); }

  function spin(){
    if (spinning) return;
    ensureSpinAgainRow();
    rotation = norm(rotation);

    const names = getEntries();
    const n = names.length;
    const theta = TAU / n;
    const pointerAngle = -Math.PI/2;

    const chosen = Math.floor(Math.random() * n);
    const margin = Math.min(0.06, theta * 0.12);
    const within = margin + Math.random() * (theta - 2*margin);

    const targetBase = norm(pointerAngle - (chosen * theta + within));

    const start = rotation;
    const extraTurns = 4 + Math.floor(Math.random() * 3); // 4–6
    const delta = cwDelta(norm(start), targetBase) + extraTurns * TAU;
    const target = start + delta;

    const duration = 2800 + Math.random() * 600;

    spinning = true;
    spinBtn.disabled = true;
    spinBtn.textContent = "Spinning…";
    resultEl.innerHTML = "";

    const t0 = performance.now();
    function step(now){
      const p = Math.min(1, (now - t0) / duration);
      const e = easeOutCubic(p);
      rotation = start + (target - start) * e;
      drawWheel();
      if (p < 1){
        requestAnimationFrame(step);
      } else {
        rotation = norm(target);
        drawWheel();
        spinning = false;

        const idx = selectedIndex();
        const namesNow = getEntries();
        const winner = namesNow[idx];
        const isAgain = winner.toLowerCase().trim() === SPIN_AGAIN.toLowerCase();
        showResult(winner);

        const hasOther = namesNow.some(x => x.toLowerCase().trim() !== SPIN_AGAIN.toLowerCase());
        if (isAgain){
          triggerShimmer();
          if (hasOther){
            setTimeout(()=>spin(), 850);
            return; // keep disabled during auto-respin
          }
        } else {
          fireConfetti();
        }

        spinBtn.disabled = false;
        spinBtn.textContent = "Spin";
      }
    }
    requestAnimationFrame(step);
  }

  function showResult(text){
    const safe = text.replace(/[<>&]/g, s => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[s]));
    resultEl.innerHTML = `<span class="badge text-bg-light border fw-semibold py-2 px-3">🎉 Selected: <strong>${safe}</strong></span>`;
  }

  // ---------- Confetti ----------
  function resizeConfettiCanvas(){
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    confettiCanvas.width = Math.floor(window.innerWidth * dpr);
    confettiCanvas.height = Math.floor(window.innerHeight * dpr);
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeConfettiCanvas();

  let confettiActive = false;
  function fireConfetti(){
    if (confettiActive) return;
    confettiActive = true;
    resizeConfettiCanvas();

    const pieces = [];
    const colors = [
      '#ef4444','#f59e0b','#10b981','#3b82f6','#8b5cf6','#ec4899',
      '#22c55e','#06b6d4','#f97316','#84cc16'
    ];
    const N = 160;

    for (let i=0;i<N;i++){
      const x = Math.random() * confettiCanvas.width;
      const y = -20 - Math.random() * 100;
      const size = 6 + Math.random() * 8;
      const vx = -2 + Math.random() * 4;
      const vy = 3 + Math.random() * 4;
      const rot = Math.random() * TAU;
      const vr = (-0.2 + Math.random() * 0.4);
      pieces.push({x,y,size,vx,vy,rot,vr,color: colors[i % colors.length],shape: Math.random()<0.5?'rect':'tri'});
    }

    const start = performance.now();
    const duration = 2200;

    function drawPiece(p){
      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.fillStyle = p.color;
      if (p.shape === 'rect'){
        confettiCtx.fillRect(-p.size/2, -p.size/2, p.size, p.size*0.6);
      } else {
        confettiCtx.beginPath();
        confettiCtx.moveTo(0, -p.size/2);
        confettiCtx.lineTo(p.size/2, p.size/2);
        confettiCtx.lineTo(-p.size/2, p.size/2);
        confettiCtx.closePath();
        confettiCtx.fill();
      }
      confettiCtx.restore();
    }

    function tick(now){
      const t = Math.min(1, (now - start) / duration);
      confettiCtx.clearRect(0,0,confettiCanvas.width, confettiCanvas.height);
      for (const p of pieces){
        p.vy += 0.05;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        drawPiece(p);
      }
      confettiCanvas.style.opacity = (1 - t*0.9).toFixed(3);
      if (t < 1){
        requestAnimationFrame(tick);
      } else {
        confettiCtx.clearRect(0,0,confettiCanvas.width, confettiCanvas.height);
        confettiCanvas.style.opacity = '1';
        confettiActive = false;
      }
    }
    requestAnimationFrame(tick);
  }

  // ---------- Events ----------
  spinBtn.addEventListener('click', spin);
  document.addEventListener('keydown', (e)=>{
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement.isContentEditable;
    if (!isTyping && (e.code === 'Space' || e.key === 'Enter')){
      e.preventDefault();
      spin();
    }
  });
  window.addEventListener('resize', ()=>{ drawWheel(); resizeConfettiCanvas(); }, { passive: true });

  // ---------- Init ----------
  ensureSpinAgainRow();
  capMsg.textContent = "";
  drawWheel();
  updateCapStatus();
})();