// Fumée animée en fond (canvas), partagée par toutes les pages
(() => {
  "use strict";
  // ---------- Fumée (canvas) ----------
  const cv = document.getElementById("smoke");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (cv && cv.getContext) {
    const ctx = cv.getContext("2d");
    let W = 0, H = 0;
    const puff = document.createElement("canvas");
    puff.width = puff.height = 256;
    const pc = puff.getContext("2d");
    const g = pc.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(210,235,215,0.55)");
    g.addColorStop(0.4, "rgba(150,200,160,0.22)");
    g.addColorStop(1, "rgba(120,180,130,0)");
    pc.fillStyle = g; pc.fillRect(0, 0, 256, 256);
    const parts = [];
    function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
    function spawn(initial) {
      return {
        x: Math.random() * W, y: initial ? Math.random() * H : H + 150,
        r: 160 + Math.random() * 260, vx: (Math.random() - 0.5) * 0.25, vy: -(0.15 + Math.random() * 0.35),
        a: 0.04 + Math.random() * 0.07, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.002,
        tint: Math.random() < 0.18,
      };
    }
    size(); addEventListener("resize", size);
    const N = innerWidth < 600 ? 14 : 26;
    for (let k = 0; k < N; k++) parts.push(spawn(true));
    function frame() {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y < -p.r) Object.assign(p, spawn(false));
        ctx.save(); ctx.globalAlpha = p.a; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (p.tint) ctx.filter = "sepia(1) saturate(3) hue-rotate(5deg)";
        ctx.drawImage(puff, -p.r, -p.r, p.r * 2, p.r * 2);
        ctx.restore();
      }
      if (!reduce) requestAnimationFrame(frame);
    }
    frame();
  }
})();
