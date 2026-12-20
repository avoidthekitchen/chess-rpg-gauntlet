// Crops each Gauntlet opponent's portrait to a small square head crest for the title screen.
// Run from the repository root: node scripts/make-crests.mjs
// Crops are fractions of the source portrait: [left, top, size as a fraction of width].
import sharp from 'sharp';

export const CRESTS = {
  bog: { from: 'king-bog', crop: [0.17, 0.0, 0.66] },
  bandit: { from: 'king-bandit', crop: [0.2, 0.035, 0.6] },
  cult: { from: 'king-cult', crop: [0.2, 0.035, 0.6] },
  legion: { from: 'king-legion', crop: [0.21, 0.035, 0.6] },
  warden: { from: 'king-warden', crop: [0.21, 0.035, 0.6] },
  lich: { from: 'lich-king', crop: [0.2, 0.03, 0.6] },
};

const SIZE = 112;

for (const [name, { from, crop }] of Object.entries(CRESTS)) {
  const source = sharp(`public/sprites/${from}.webp`);
  const { width, height } = await source.metadata();
  const size = Math.round(crop[2] * width);
  const left = Math.round(crop[0] * width);
  const top = Math.round(crop[1] * height);
  await sharp(`public/sprites/${from}.webp`)
    .extract({ left, top, width: Math.min(size, width - left), height: Math.min(size, height - top) })
    .resize(SIZE, SIZE, { fit: 'cover', position: 'top' })
    .webp({ quality: 82, alphaQuality: 90 })
    .toFile(`public/sprites/crest-${name}.webp`);
  console.log(`crest-${name}.webp`);
}
