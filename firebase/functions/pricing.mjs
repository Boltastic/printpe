import { z } from "zod";
const money = z.number().int().min(0).max(100000);
export const ratesSchema = z.object({
  bw: money,
  colour: money,
  bwDuplex: money,
  colourDuplex: money,
  extraPerSheet:z.object({A4:money.optional(),A3:money.optional(),A5:money.optional(),Letter:money.optional(),Legal:money.optional()}).optional(),
  minimum: money,
  maxCopies: z.number().int().min(1).max(99),
  maxMB: z.number().int().min(1).max(50),
  papers: z
    .array(z.enum(["A4", "A3", "A5", "Letter", "Legal"]))
    .min(1)
    .max(5),
  allowColour: z.boolean(),
  duplex: z.boolean(),
});
export const defaults = {
  bw: 200,
  colour: 1000,
  bwDuplex: 300,
  colourDuplex: 1800,
  minimum: 0,
  maxCopies: 20,
  maxMB: 50,
  papers: ["A4"],
  allowColour: true,
  duplex: true,
};
export const settingsSchema = z.object({
  copies: z.number().int().min(1).max(99),
  ink: z.enum(["bw", "colour"]),
  paper: z.string().max(10),
  sides: z.enum(["single", "long", "short"]),
  range: z.string().max(1024),
  orientation: z.enum(["auto", "portrait", "landscape"]),
  fit: z.boolean(),
  nup: z.union([z.literal(1), z.literal(2), z.literal(4)]),
  collate: z.boolean(),
});
export function pagesFor(count, range) {
  if (!Number.isInteger(count) || count < 1 || count > 500)
    throw Error("Choose a document with 1–500 pages.");
  const pages = Array.from({ length: count }, (_, i) => i + 1);
  range = range.trim().toLowerCase();
  if (range === "all") return pages;
  if (range === "odd" || range === "even") {
    const out = pages.filter((n) => n % 2 === (range === "odd" ? 1 : 0));
    if (out.length) return out;
  }
  const out = new Set();
  for (const part of range.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (
      !match ||
      +match[1] < 1 ||
      +(match[2] || match[1]) > count ||
      +(match[2] || match[1]) < +match[1]
    )
      throw Error("Check the page range. Use numbers like 1-3, 5.");
    for (let i = +match[1]; i <= +(match[2] || match[1]); i++) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
}
export function quote(count, options, rates) {
  const s = settingsSchema.parse(options),
    r = ratesSchema.parse(rates),
    duplex = s.sides !== "single";
  if (
    s.copies > r.maxCopies ||
    !r.papers.includes(s.paper) ||
    (!r.allowColour && s.ink === "colour") ||
    (!r.duplex && duplex)
  )
    throw Error("The shop does not support these settings.");
  const pages = pagesFor(count, s.range),
    sides = Math.ceil(pages.length / s.nup),
    sheets = Math.ceil(sides / (duplex ? 2 : 1)) * s.copies;
  return {
    pages,
    sheets,
    sides: sides * s.copies,
    total: sheets * (r[s.ink + (duplex ? "Duplex" : "")] + (r.extraPerSheet?.[s.paper] || 0)),
  };
}
export function totalFor(lines, rates) {
  return Math.max(
    rates.minimum,
    lines.reduce((n, l) => n + l.total, 0),
  );
}
export const rupees = (n) =>
  "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
