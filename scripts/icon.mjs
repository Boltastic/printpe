import sharp from "sharp";
import { writeFileSync } from "node:fs";
const png = await sharp("apps/web/public/mark.svg")
  .resize(256)
  .png()
  .toBuffer();
const ico = Buffer.alloc(22);
ico.writeUInt16LE(1, 2);
ico.writeUInt16LE(1, 4);
ico.writeUInt16LE(1, 10);
ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(png.length, 14);
ico.writeUInt32LE(22, 18);
writeFileSync("design/branding/printpe.ico", Buffer.concat([ico, png]));
