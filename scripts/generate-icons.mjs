import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

await mkdir('public/icons', { recursive: true });
const source = 'public/brand/icon.svg';
for (const size of [32, 180, 192, 512]) {
  await sharp(source).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
}
console.log('icons written');
