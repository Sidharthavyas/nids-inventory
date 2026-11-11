// Draws the yarn-ball launcher icon (assets/icon-*.png) used by `capacitor-assets generate`.
import sharp from 'sharp';

const ball = (stroke, size) => `
  <g transform="translate(${size / 2} ${size / 2}) scale(${size / 34}) translate(-12 -12)" fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M6 7c4 2.5 6.5 6 8 11M18 7c-3.5 3-5 7-5.5 11M3.5 14.5c5-1 9.5-4 12-8.5" />
  </g>`;

const S = 1024;
const full = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
  <rect width="${S}" height="${S}" fill="#fbf5f0"/>${ball('#c97c86', S)}</svg>`;
const fg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${ball('#c97c86', S * 0.62).replace(
  'translate(' + (S * 0.62) / 2 + ' ' + (S * 0.62) / 2 + ')',
  'translate(' + S / 2 + ' ' + S / 2 + ')'
)}</svg>`;
const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S}" fill="#fbf5f0"/></svg>`;
const splash = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732">
  <rect width="2732" height="2732" fill="#fbf5f0"/>
  <g transform="translate(866 866)">${ball('#c97c86', 1000)}</g></svg>`;

await sharp(Buffer.from(full)).png().toFile('assets/icon-only.png');
await sharp(Buffer.from(fg)).png().toFile('assets/icon-foreground.png');
await sharp(Buffer.from(bg)).png().toFile('assets/icon-background.png');
await sharp(Buffer.from(splash)).png().toFile('assets/splash.png');
await sharp(Buffer.from(splash)).png().toFile('assets/splash-dark.png');
console.log('icons written');
