(function installCampusFlowField() {
  const palette = [[176,100,54],[204,122,72],[224,120,80],[232,158,91],[200,149,108],[164,114,73],[228,180,104]];
  const scales = { fine: 0.0045, classic: 0.0025, broad: 0.0014 };
  const gradients = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];

  function simplex(seed = Math.random() * 65535) {
    const source = new Uint8Array(256);
    const perm = new Uint8Array(512);
    let state = seed | 0;
    const random = () => {
      state = (state * 1664525 + 1013904223) | 0;
      return (state >>> 0) / 4294967296;
    };
    for (let i = 0; i < 256; i++) source[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [source[i], source[j]] = [source[j], source[i]];
    }
    for (let i = 0; i < 512; i++) perm[i] = source[i & 255];
    const dot = (g, x, y, z) => g[0] * x + g[1] * y + g[2] * z;
    return function noise(x, y, z) {
      const skew = (x + y + z) / 3;
      const i = Math.floor(x + skew), j = Math.floor(y + skew), k = Math.floor(z + skew);
      const unskew = (i + j + k) / 6;
      const x0 = x - (i - unskew), y0 = y - (j - unskew), z0 = z - (k - unskew);
      let i1, j1, k1, i2, j2, k2;
      if (x0 >= y0) {
        if (y0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=1;k2=0; }
        else if (x0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=0;k2=1; }
        else { i1=0;j1=0;k1=1;i2=1;j2=0;k2=1; }
      } else if (y0 < z0) { i1=0;j1=0;k1=1;i2=0;j2=1;k2=1; }
      else if (x0 < z0) { i1=0;j1=1;k1=0;i2=0;j2=1;k2=1; }
      else { i1=0;j1=1;k1=0;i2=1;j2=1;k2=0; }
      const x1=x0-i1+1/6, y1=y0-j1+1/6, z1=z0-k1+1/6;
      const x2=x0-i2+1/3, y2=y0-j2+1/3, z2=z0-k2+1/3;
      const x3=x0-0.5, y3=y0-0.5, z3=z0-0.5;
      const ii=i&255, jj=j&255, kk=k&255;
      const hash=(a,b,c)=>perm[a+perm[b+perm[c]]]%12;
      const corner=(g, a,b,c)=>{
        let t=0.6-a*a-b*b-c*c;
        if (t<0) return 0;
        t*=t;
        return t*t*dot(gradients[g],a,b,c);
      };
      return 32*(corner(hash(ii,jj,kk),x0,y0,z0)
        +corner(hash(ii+i1,jj+j1,kk+k1),x1,y1,z1)
        +corner(hash(ii+i2,jj+j2,kk+k2),x2,y2,z2)
        +corner(hash(ii+1,jj+1,kk+1),x3,y3,z3));
    };
  }

  let current = null;
  let selectedScale = 'classic';

  function mount(canvas, options = {}) {
    if (!canvas?.getContext || !window.ResizeObserver || !window.IntersectionObserver) return;
    current?.stop();
    const context = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!context) return;
    const noise = simplex();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: -1000, y: -1000 };
    const settings = { particleCount: options.particleCount || 1200, mouseRadius: options.mouseRadius || 150, mouseForce: options.mouseForce || 2 };
    let width = 0, height = 0, dpr = 1, particles = [], frame = 0, visible = true, intersecting = true, stopped = false, time = 0;
    const seedParticles = () => {
      const cap = Math.min(settings.particleCount, Math.max(420, Math.min(1600, Math.round(width * height / 1050))));
      particles = Array.from({ length: cap }, () => ({
        x: Math.random() * width, y: Math.random() * height,
        speed: 0.4 + Math.random(), factor: 0.4 + Math.random() * 0.6,
      }));
    };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width; height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedParticles();
      context.fillStyle = '#0a0a0a';
      context.fillRect(0, 0, width, height);
      if (reduced) draw(0, true);
    };
    const draw = (_stamp, still = false) => {
      if (stopped || (!visible && !still)) return;
      context.fillStyle = 'rgba(10,10,10,0.035)';
      context.fillRect(0, 0, width, height);
      const scale = scales[selectedScale] || options.noiseScale || scales.classic;
      const paths = Array.from({ length: palette.length - 1 }, () => []);
      for (const particle of particles) {
        const x = particle.x, y = particle.y;
        const angle = noise(x * scale, y * scale, time) * Math.PI * 2;
        const colorNoise = Math.max(0, Math.min(0.999, (noise(x * scale + 19.1, y * scale - 7.7, time + 12) + 1) * 0.5));
        let nx = x + Math.cos(angle) * particle.speed * particle.factor;
        let ny = y + Math.sin(angle) * particle.speed * particle.factor;
        const dx = x - pointer.x, dy = y - pointer.y, distance = Math.hypot(dx, dy);
        if (distance < settings.mouseRadius && distance > 0.01) {
          const push = settings.mouseForce * (1 - distance / settings.mouseRadius);
          nx += dx / distance * push;
          ny += dy / distance * push;
        }
        if (!still && (nx < 0 || nx >= width || ny < 0 || ny >= height)) {
          particle.x = Math.random() * width; particle.y = Math.random() * height;
          continue;
        }
        particle.x = (nx + width) % width;
        particle.y = (ny + height) % height;
        const index = Math.floor(colorNoise * (palette.length - 1));
        paths[index].push(x, y, particle.x, particle.y);
      }
      paths.forEach((segments, index) => {
        if (!segments.length) return;
        const color = palette[index];
        context.strokeStyle = `rgba(${color[0]},${color[1]},${color[2]},0.72)`;
        context.lineWidth = 0.85;
        context.beginPath();
        for (let i = 0; i < segments.length; i += 4) {
          context.moveTo(segments[i], segments[i + 1]);
          context.lineTo(segments[i + 2], segments[i + 3]);
        }
        context.stroke();
      });
      if (!still) {
        time += 0.0008;
        frame = requestAnimationFrame(draw);
      }
    };
    const stage = canvas.parentElement;
    const move = (event) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
    };
    const leave = () => { pointer.x = -1000; pointer.y = -1000; };
    const intersection = new IntersectionObserver(([entry]) => {
      intersecting = entry.isIntersecting;
      visible = intersecting && !document.hidden;
      cancelAnimationFrame(frame);
      if (visible && !reduced && !stopped) frame = requestAnimationFrame(draw);
    });
    const observer = new ResizeObserver(resize);
    const visibility = () => {
      visible = intersecting && !document.hidden;
      cancelAnimationFrame(frame);
      if (visible && !reduced && !stopped) frame = requestAnimationFrame(draw);
    };
    const stop = () => {
      stopped = true; cancelAnimationFrame(frame);
      observer.disconnect(); intersection.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerleave', leave);
    };
    observer.observe(canvas);
    intersection.observe(canvas);
    document.addEventListener('visibilitychange', visibility);
    stage.addEventListener('pointermove', move, { passive: true });
    stage.addEventListener('pointerleave', leave);
    current = { stop, canvas };
    selectedScale = canvas.dataset.scale || selectedScale;
    if (reduced) resize();
  }

  window.SmartCampusFlowField = {
    mount,
    unmount() {
      current?.stop();
      current = null;
    },
    setScale(scale) {
      if (!scales[scale]) return;
      selectedScale = scale;
      if (current?.canvas) current.canvas.dataset.scale = scale;
    },
  };
}());
