"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
  Printer,
} from "lucide-react";
import { Brand } from "../../brand";
import { api } from "../../../client";
import { sendDirect } from "../../../direct";
import {
  quote,
  rupees,
  totalFor,
} from "../../../../../packages/pricing/index.mjs";
type Item = {
  file: File;
  name: string;
  count: number;
  pdf?: any;
  image?: ImageBitmap;
  options: any;
  key?: string;
  converted?: boolean;
  offset: number;
};
const labels = [
  [
    "Upload documents",
    "Choose files or drop them here",
    "Copies",
    "Paper",
    "Colour",
    "Sides",
    "Pages",
    "Review order",
    "Pay at counter",
    "Submit order",
    "Cancel order",
    "Pickup code",
    "Your name (optional)",
    "Print settings",
    "Order total",
    "Black & white",
    "Single-sided",
    "Back",
    "Shop is offline",
    "Your order",
    "Ready for pickup",
  ],
  [
    "दस्तावेज़ अपलोड करें",
    "फ़ाइल चुनें या यहाँ छोड़ें",
    "प्रतियाँ",
    "कागज़",
    "रंग",
    "तरफ़",
    "पृष्ठ",
    "ऑर्डर देखें",
    "काउंटर पर भुगतान करें",
    "ऑर्डर भेजें",
    "ऑर्डर रद्द करें",
    "पिकअप कोड",
    "आपका नाम (वैकल्पिक)",
    "प्रिंट सेटिंग्स",
    "कुल राशि",
    "काला और सफ़ेद",
    "एक तरफ़",
    "वापस",
    "दुकान ऑफ़लाइन है",
    "आपका ऑर्डर",
    "लेने के लिए तैयार",
  ],
  [
    "పత్రాలు అప్‌లోడ్ చేయండి",
    "ఫైళ్లు ఎంచుకోండి లేదా ఇక్కడ వదలండి",
    "కాపీలు",
    "కాగితం",
    "రంగు",
    "వైపులు",
    "పేజీలు",
    "ఆర్డర్ చూడండి",
    "కౌంటర్‌లో చెల్లించండి",
    "ఆర్డర్ పంపండి",
    "ఆర్డర్ రద్దు చేయండి",
    "పికప్ కోడ్",
    "మీ పేరు (ఐచ్ఛికం)",
    "ప్రింట్ సెట్టింగ్‌లు",
    "మొత్తం",
    "నలుపు తెలుపు",
    "ఒకవైపు",
    "వెనుకకు",
    "షాపు ఆఫ్‌లైన్‌లో ఉంది",
    "మీ ఆర్డర్",
    "తీసుకోవడానికి సిద్ధంగా ఉంది",
  ],
];
function Preview({ item, line }: { item: Item; line: any }) {
  const [page, set] = useState(0),
    [zoom, scale] = useState(1),
    [err, fault] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const s = item.options,
    n = s.nup,
    groups = Math.ceil(line.pages.length / n),
    index = Math.min(page, groups - 1);
  useEffect(() => {
    let stop = false;
    async function draw() {
      const pages = line.pages.slice(index * n, (index + 1) * n);
      const list = [];
      for (const num of pages) {
        if (item.pdf) {
          const p = await item.pdf.getPage(num),
            base = p.getViewport({ scale: 1 }),
            v = p.getViewport({
              scale: Math.min(2, 1200 / Math.max(base.width, base.height)),
            }),
            c = document.createElement("canvas");
          c.width = v.width;
          c.height = v.height;
          await p.render({ canvas: c, viewport: v }).promise;
          list.push({ src: c, w: base.width, h: base.height });
        } else {
          const im = item.image!;
          list.push({ src: im, w: im.width * 0.75, h: im.height * 0.75 });
        }
        if (stop) return;
      }
      const c = canvas.current;
      if (!c || stop) return;
      const [w, h] = (
        {
          A4: [595, 842],
          A3: [842, 1191],
          A5: [420, 595],
          Letter: [612, 792],
          Legal: [612, 1008],
        } as any
      )[s.paper];
      const landscape =
        s.orientation === "landscape" ||
        (s.orientation === "auto" && list[0].w > list[0].h);
      c.width = landscape ? h : w;
      c.height = landscape ? w : h;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, c.width, c.height);
      const cols = n === 4 || (n === 2 && landscape) ? 2 : 1,
        cw = c.width / cols,
        ch = c.height / (n / cols);
      list.forEach(({ src, w, h }, i) => {
        const factor = s.fit ? Math.min((cw - 20) / w, (ch - 20) / h) : 1,
          x = (i % cols) * cw,
          y = Math.floor(i / cols) * ch;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cw, ch);
        ctx.clip();
        ctx.drawImage(
          src,
          x + (cw - w * factor) / 2,
          y + (ch - h * factor) / 2,
          w * factor,
          h * factor,
        );
        ctx.restore();
      });
    }
    draw().catch(() => fault("This page could not be rendered."));
    return () => {
      stop = true;
    };
  }, [index, item, JSON.stringify(line.pages)]);
  return (
    <div>
      <div className="paper">
        <canvas
          ref={canvas}
          style={{
            width: zoom * 100 + "%",
            filter: s.ink === "bw" ? "grayscale(1)" : "none",
          }}
          aria-label="Print preview"
        />
      </div>
      {err}
      <div className="row">
        <button
          className="mini outline"
          aria-label="Previous side"
          disabled={!index}
          onClick={() => set(index - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <small>
          Side {index + 1} / {groups}
        </small>
        <button
          className="mini outline"
          aria-label="Next side"
          disabled={index + 1 >= groups}
          onClick={() => set(index + 1)}
        >
          <ChevronRight size={16} />
        </button>
        <button
          className="mini outline"
          onClick={() => scale(zoom === 1 ? 1.6 : 1)}
        >
          {zoom === 1 ? "Zoom" : "Fit"}
        </button>
      </div>
    </div>
  );
}
async function read(file: File, r: any): Promise<Item> {
  if (file.size > r.maxMB * 1048576 || !file.size)
    throw Error("File is empty or exceeds " + r.maxMB + " MB.");
  const item: Item = {
    name: file.name,
    file,
    count: 1,
    offset: 0,
    options: {
      copies: 1,
      ink: "bw",
      sides: "single",
      paper: r.papers[0],
      orientation: "auto",
      range: "all",
      nup: 1,
      fit: true,
      collate: true,
    },
  };
  if (file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    item.pdf = await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      stopAtErrors: true,
    }).promise;
    item.count = item.pdf.numPages;
    if (item.count > 500) throw Error("Maximum 500 pages.");
  } else if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    item.image = await createImageBitmap(file);
    if (item.image.width * item.image.height > 36000000)
      throw Error("Image is too large.");
  } else throw Error("Choose PDF, PNG, JPG or WebP.");
  return item;
}
export default function Customer({ code }: { code: string }) {
  const [shop, setShop] = useState<any>(),
    [error, fail] = useState(""),
    [items, update] = useState<Item[]>([]),
    [review, checkout] = useState(false),
    [approved, approve] = useState(false),
    [busy, wait] = useState(false),
    [progress, percent] = useState(0),
    [order, track] = useState<any>(),
    [lang, language] = useState(0);
  const token = useRef(""),
    t = labels[lang];
  useEffect(() => {
    token.current = location.hash.slice(1);
    let alive = true;
    async function refresh() {
      try {
        const result =
          token.current && location.hash
            ? await api("track", { token: token.current })
            : await api("shop", { code, qr:new URLSearchParams(location.search).get("qr") });
        if (alive) {
          if (result.pickup) track(result);
          else setShop((previous:any)=>previous && previous.version===result.version && previous.online===result.online && previous.reason===result.reason && previous.code===result.code?previous:result);
        }
      } catch (e: any) {
        if (alive) fail(e.message);
      }
    }
    refresh();
    const timer = setInterval(refresh, 6000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [code]);
  async function add(list: FileList | null) {
    if (!list) return;
    fail("");
    wait(true);
    try {
      const files = [...items];
      for (const file of Array.from(list)) {
        if (
          files.length >= 10 ||
          files.reduce((a, b) => a + b.file.size, 0) + file.size > 104857600
        )
          throw Error("Maximum 10 files and 100 MB per order.");
        const converted=/\.(docx|txt)$/i.test(file.name);
        const source=converted?await (await import("../../../docx")).convert(file):file;
        if(files.reduce((n,f)=>n+f.file.size,source.size)>104857600)throw Error("Maximum 100 MB per order.");
        files.push({...await read(source,shop.rates),converted});
        approve(false);
        update([...files]);
      }
    } catch (e: any) {
      fail(
        e.name === "PasswordException"
          ? "Unlock the PDF before uploading."
          : e.message,
      );
    } finally {
      wait(false);
    }
  }
  useEffect(()=>{approve(false)},[shop?.version]);
  const rates = shop?.rates;
  const lines = items.map((f) => {
    try {
      return quote(f.count, f.options, rates);
    } catch (e: any) {
      return {
        error:
          e.name === "ZodError" ? "Check your copies and settings." : e.message,
      };
    }
  });
  const valid = items.length > 0 && !lines.some((l) => "error" in l),
    total = valid ? totalFor(lines, rates) : 0;
  async function submit() {
    wait(true);
    fail("");
    percent(0);
    try {
      if (!token.current) token.current = crypto.randomUUID();
      if (shop.direct) await sendDirect(code,items,percent);
      else for (const [i, f] of items.entries()) {
        if (!f.key)
          f.key = (
            await api("begin", { code, mime: f.file.type, size: f.file.size })
          ).key;
        const size = 2097152;
        while (f.offset < f.file.size) {
          const data = await new Promise<string>((ok, no) => {
            const reader = new FileReader();
            reader.onload = () => ok(String(reader.result).split(",")[1]);
            reader.onerror = no;
            reader.readAsDataURL(f.file.slice(f.offset, f.offset + size));
          });
          await api("chunk", { key: f.key, index: f.offset / size, data });
          f.offset += size;
          percent(
            Math.min(
              99,
              Math.round(
                (100 * (i + Math.min(1, f.offset / f.file.size))) /
                  items.length,
              ),
            ),
          );
        }
      }
      const res = await api("submit", {
        code,
        token: token.current,
        files: items.map(({ key, name, options }) => ({ key, name, options })),
        version: shop.version,
        customer:"",
        total,
      });
      history.replaceState(null, "", "#" + token.current);
      track(res);
      update([]);
    } catch (e: any) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function move(i: number, j: number) {
    const copy = [...items];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    update(copy);
  }
  return (
    <main
      className={order ? "page customer tracking" : "page customer"}
      lang={["en", "hi", "te"][lang]}
    >
      <div className="row">
        <Brand />
        <select
          aria-label="Language"
          style={{ width: "auto" }}
          value={lang}
          onChange={(e) => language(+e.target.value)}
        >
          {["English", "हिन्दी", "తెలుగు"].map((l, i) => (
            <option value={i} key={l}>
              {l}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {order ? (
        <section className="panel alertSheet" aria-live="polite">
          <h3>{t[19]}</h3>
          <div className="alertBody">
            <div className="alertIcon">
              <Printer />
            </div>
            <small>{t[11]}</small>
            <div className="receipt">{order.pickup}</div>
            <h2>
              {order.status === "Ready for pickup" ? t[20] : order.status}
            </h2>
            <p>
              {rupees(order.total)} · {order.paid ? "Paid" : t[8]}
            </p>
            <div className="trackSteps">
              {["Rejected", "Cancelled", "Expired", "Failed"].includes(
                order.status,
              )
                ? null
                : [
                    "Pending approval",
                    "Printing",
                    "Sent to printer",
                    "Ready for pickup",
                    "Completed",
                  ].map((label, i, arr) => (
                    <i
                      key={label}
                      className={i <= arr.indexOf(order.status) ? "lit" : ""}
                    />
                  ))}
            </div>
            <p className="hint">
              Keep this page open for updates. Show your code at the counter.
            </p>
            <div className="flex">
              {order.status === "Pending approval" && !order.paid && (
                <button
                  className="outline"
                  onClick={async () => {
                    try {
                      track(await api("cancel", { token: token.current }));
                    } catch (e: any) {
                      fail(e.message);
                    }
                  }}
                >
                  {t[10]}
                </button>
              )}
              <a
                href={(code.startsWith("PP")?"/shop/":"/") + code}
                onClick={() => {
                  location.assign((code.startsWith("PP")?"/shop/":"/") + code);
                  location.reload();
                }}
              >
                New order
              </a>
            </div>
          </div>
        </section>
      ) : shop ? (
        <>
          <section className="panel">
            <div className="row">
              <h2>{shop.name}</h2>
              <strong className={shop.online ? "good" : ""}>
                {shop.online ? "● Online" : t[18]}
              </strong>
            </div>
            <p>{shop.address}</p>
            {shop.hours && <p>Opening hours · {shop.hours}</p>}
            {!shop.online && <p role="status">{shop.reason}. You can check prices now. Ordering resumes when the counter is ready.</p>}
            {shop.connected && <small>Desktop connected · {shop.printerReady?"Printer ready":"Printer unavailable"} · {shop.accepting?"Accepting enabled":"Paused"}<br/></small>}
            {Object.entries(rates.extraPerSheet||{}).map(([paper,rate])=>Number(rate)>0?<p key={paper}>{paper} · +{rupees(Number(rate))} per sheet</p>:null)}
            <small>
              {rates.papers.join(" · ")} · B&W {rupees(rates.bw)}
              {rates.allowColour
                ? " · " + t[4] + " " + rupees(rates.colour)
                : ""}{" "}
              per side
              {rates.duplex
                ? " · Duplex " +
                  rupees(rates.bwDuplex) +
                  (rates.allowColour
                    ? " / " + rupees(rates.colourDuplex)
                    : "") +
                  " per sheet"
                : ""}{" "}
              · Minimum {rupees(rates.minimum)}
            </small>
          </section>
          {(shop.online || items.length > 0) && (
            <>
              <h2>{review ? t[19] : t[0]}</h2>
              {!review && (
                <label
                  className="drop"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!busy) add(e.dataTransfer.files);
                  }}
                >
                  <UploadCloud size={35} />
                  {busy ? "Reading files…" : t[1]}
                  <small>PDF, JPG, PNG, WebP, TXT, text-only DOCX · {rates.maxMB} MB / file</small>
                  <input
                    disabled={busy}
                    type="file"
                    multiple
                    accept="application/pdf,image/jpeg,image/png,image/webp,.docx,.txt"
                    onChange={(e) => {
                      add(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              {items.map((f, i) => {
                const s = f.options,
                  l: any = lines[i];
                const change = (key: string, v: any) =>
                  update(
                    items.map((a, j) =>
                      j === i ? { ...a, options: { ...s, [key]: v } } : a,
                    ),
                  );
                const select = (
                  key: string,
                  title: string,
                  opts: Record<string, string>,
                ) => (
                  <label>
                    {title}
                    <select
                      value={s[key]}
                      onChange={(e) =>
                        change(
                          key,
                          key === "nup" ? +e.target.value : e.target.value,
                        )
                      }
                    >
                      {Object.entries(opts).map(([v, n]) => (
                        <option key={v} value={v}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                );
                return (
                  <section key={i} className="panel">
                    <div className="row">
                      <strong>
                        {i + 1}. {f.name} · {f.count} {t[6]}
                      </strong>
                      {!review && (
                        <div className="flex">
                          {[
                            [ArrowUp, -1],
                            [ArrowDown, 1],
                            [Trash2, 0],
                          ].map(([Icon, n]: any) => (
                            <button
                              className="outline mini"
                              key={n}
                              disabled={i + n < 0 || i + n >= items.length}
                              aria-label={
                                n === 0
                                  ? "Remove"
                                  : n < 0
                                    ? "Move up"
                                    : "Move down"
                              }
                              onClick={() =>
                                n
                                  ? move(i, i + n)
                                  : update(items.filter((_, j) => j !== i))
                              }
                            >
                              <Icon size={16} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {review ? (
                      <p>
                        {s.paper} · {s.ink === "bw" ? t[15] : t[4]} · {s.range}{" "}
                        · {s.sides} · {s.nup} per side · {s.copies} ×
                      </p>
                    ) : (
                      <div className="preview">
                        {l.error ? (
                          <div className="error">{l.error}</div>
                        ) : (
                          <Preview item={f} line={l} />
                        )}
                        <div>
                          <label>
                            File name
                            <input
                              value={f.name}
                              maxLength={120}
                              onChange={(e) =>
                                update(
                                  items.map((a, j) =>
                                    j === i
                                      ? { ...a, name: e.target.value }
                                      : a,
                                  ),
                                )
                              }
                            />
                          </label>
                          <div className="fields">
                            <label>
                              {t[2]}
                              <input
                                type="number"
                                min="1"
                                max={rates.maxCopies}
                                value={s.copies || ""}
                                onChange={(e) =>
                                  change("copies", +e.target.value)
                                }
                              />
                            </label>
                            {select(
                              "paper",
                              t[3],
                              Object.fromEntries(
                                rates.papers.map((p: string) => [p, p]),
                              ),
                            )}
                            {select(
                              "ink",
                              t[4],
                              rates.allowColour
                                ? { bw: t[15], colour: t[4] }
                                : { bw: t[15] },
                            )}
                            {select(
                              "sides",
                              t[5],
                              rates.duplex
                                ? {
                                    single: t[16],
                                    long: "Long edge",
                                    short: "Short edge",
                                  }
                                : { single: t[16] },
                            )}
                            <label>
                              {t[6]}
                              <input
                                placeholder="all, odd, even, 1-3"
                                value={s.range}
                                onChange={(e) =>
                                  change("range", e.target.value)
                                }
                              />
                            </label>
                            {select("orientation", "Orientation", {
                              auto: "Automatic",
                              portrait: "Portrait",
                              landscape: "Landscape",
                            })}
                            {select("nup", "Pages per side", {
                              "1": "1",
                              "2": "2",
                              "4": "4",
                            })}
                            <div>
                              {["fit", "collate"].map((k) => (
                                <label key={k}>
                                  <input
                                    type="checkbox"
                                    checked={s[k]}
                                    onChange={(e) =>
                                      change(k, e.target.checked)
                                    }
                                  />{" "}
                                  {k === "fit" ? "Fit to page" : "Collate"}
                                </label>
                              ))}
                            </div>
                          </div>
                          <small>Pages · all, odd, even, 1-3, 5</small>
                        </div>
                      </div>
                    )}
                    {!l.error && (
                      <div className="row">
                        <small>
                          {l.pages.length * s.copies} pages · {l.sheets} sheets
                        </small>
                        <strong>{rupees(l.total)}</strong>
                      </div>
                    )}
                  </section>
                );
              })}
              {!!items.length && (
                <section className="panel">
                  {items.some(f=>f.converted) && <div>
                    <p>Text conversion changes the original formatting. Check each page of the printable PDF before submitting.</p>
                    {review && <label><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/> I approve the converted preview and final price</label>}
                  </div>}
                  <div className="row">
                    <h3>
                      {t[14]} · {valid ? rupees(total) : "—"}
                    </h3>
                    <strong>{t[8]}</strong>
                  </div>
                  {valid && (
                    <p>
                      {lines.reduce(
                        (a, l: any) =>
                          a +
                          l.pages.length *
                            items[lines.indexOf(l)].options.copies,
                        0,
                      )}{" "}
                      pages · {lines.reduce((a, l: any) => a + l.sheets, 0)}{" "}
                      sheets
                    </p>
                  )}
                  {review && shop.direct && <small role="status">{!busy ? "Files go directly to the shop PC. Keep this page open until you see a pickup code." : progress===0 ? "Connecting to the shop PC…" : progress===99 ? "Waiting for the shop to verify your files…" : "Sending directly · "+progress+"%"}</small>}
                  {busy && review && <progress value={progress} max="100" />}
                  <div className="flex">
                    {review && (
                      <button
                        disabled={busy}
                        className="outline"
                        onClick={() => {approve(false);checkout(false)}}
                      >
                        {t[17]}
                      </button>
                    )}
                    <button
                      disabled={
                        !valid || (review && items.some(f=>f.converted) && !approved) ||
                        !shop.online ||
                        busy ||
                        items.some((f) => !f.name.trim())
                      }
                      onClick={() => (review ? submit() : checkout(true))}
                    >
                      <Printer size={18} />
                      {busy ? "Please wait…" : review ? t[9] : t[7]}
                    </button>
                  </div>
                </section>
              )}
            </>
          )}
        </>
      ) : (
        !error && <p>Opening shop…</p>
      )}
    </main>
  );
}
