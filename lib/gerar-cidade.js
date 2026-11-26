/*
 * Gera as silhuetas de prédios (fundo transparente) usadas no login e na tela de boas-vindas:
 *   public/img/cidade-noite.svg  → tema escuro (prédios escurecidos, janelas acesas discretas)
 *   public/img/cidade-dia.svg    → tema claro (prédios em azuis claros, janelas brancas)
 * Rode: runtime\node.exe lib\gerar-cidade.js
 * As imagens se repetem na horizontal; o degradê do céu fica no CSS.
 */
const fs = require('fs');
const path = require('path');

function rnd(s) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const L = 1600, A = 340; // largura e altura do desenho

function gerar(tema) {
  const partes = [];
  function camada({ seed, cor, min, varia, gap, janelas }) {
    const r = rnd(seed); let x = 0;
    while (x < L) {
      const w = Math.min(34 + Math.floor(r() * 60), L - x), h = min + Math.floor(r() * varia), y = A - h;
      partes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${cor}"/>`);
      if (r() < 0.25) partes.push(`<rect x="${x + Math.floor(w / 2) - 1}" y="${y - 18}" width="2" height="18" fill="${cor}"/>`); // antena
      if (janelas) {
        for (let jy = y + 12; jy < A - 10; jy += 12) for (let jx = x + 7; jx < x + w - 8; jx += 10) {
          if (r() >= janelas.prob) continue;
          const destaque = r() < janelas.destaque;
          partes.push(`<rect x="${jx}" y="${jy}" width="4" height="5" rx="1" fill="${destaque ? janelas.cor2 : janelas.cor}" fill-opacity="${(janelas.op[0] + r() * janelas.op[1]).toFixed(2)}"/>`);
        }
      }
      x += w + (gap ? Math.floor(r() * gap) : 0);
    }
  }
  if (tema === 'noite') {
    // prédios escurecidos: camada de trás quase da cor do céu, frente quase preta
    camada({ seed: 7, cor: '#0C1A36', min: 110, varia: 170, gap: 6 });
    camada({ seed: 21, cor: '#050B19', min: 60, varia: 150, janelas: { prob: 0.2, cor: '#6E9FE6', cor2: '#E0B25E', destaque: 0.15, op: [0.18, 0.32] } });
  } else {
    // prédios claros: azul bem suave atrás, azul acinzentado na frente, janelas brancas
    camada({ seed: 7, cor: '#DCE8F8', min: 110, varia: 170, gap: 6 });
    camada({ seed: 21, cor: '#B9CDEB', min: 60, varia: 150, janelas: { prob: 0.28, cor: '#FFFFFF', cor2: '#8FB4EA', destaque: 0.25, op: [0.45, 0.4] } });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A}" width="${L}" height="${A}" preserveAspectRatio="xMidYMax slice">${partes.join('')}</svg>`;
}

for (const tema of ['noite', 'dia']) {
  const destino = path.join(__dirname, '..', 'public', 'img', `cidade-${tema}.svg`);
  const svg = gerar(tema);
  fs.writeFileSync(destino, svg);
  console.log(`Gerado ${destino} (${(svg.length / 1024).toFixed(0)} KB)`);
}
