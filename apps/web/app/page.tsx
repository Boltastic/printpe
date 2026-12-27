import ShopSearch from "./shop-search";

import {
  MousePointer2,
  LockKeyhole,
  Zap,
  Image as Picture,
} from "lucide-react";
import { Header, Footer, Windows } from "./brand";
import {
  QrCode,
  Printer,
  Files,
  ArrowRight,
  ScanLine,
  CloudUpload,
  ShieldCheck,
  Monitor,
  IndianRupee,
  Smartphone,
  Check,
  Store,
  Plus,
} from "lucide-react";
const faq = [
  [
    "Do customers need to install an app?",
    "No. Scan the shop QR code with your phone camera and open the link in your browser. No phone number or email is required.",
  ],
  [
    "Which files can I print?",
    "Choose PDFs, JPGs, PNGs, WebP images, plain text or simple text-only DOCX files. Export complex Word documents as PDFs to preserve formatting. The shop sets a file limit up to 50 MB. Save password-protected documents as unlocked PDFs before uploading.",
  ],
  [
    "How do customers pay?",
    "The shop sets its rates. Customers see a quote before submitting and pay directly at the counter. The owner records payment before printing.",
  ],
  [
    "What happens to uploaded documents?",
    "The service requests deletion after completion, cancellation or rejection. Unpaid orders expire after 30 minutes. Cleanup may be delayed when the counter is disconnected. Read the privacy notice for limits.",
  ],
  [
    "Can I use my existing printer?",
    "PrintPe uses installed Windows printer drivers. Check paper sizes, colour and duplex support on your own printer before accepting live orders.",
  ],
];
export default function Home() {
  return (
    <>
      <Header />
      <main>
        <section className="poster">
          <div className="composition">
            <h1>
              Printing <span>made</span> <em>effortless.</em>
            </h1>
            <div className="filefan" aria-hidden="true">
              <i>
                JPG
                <Picture />
              </i>
              <i>JPG</i>
              <i>PDF</i>
              <i>PNG</i>
              <i>PDF</i>
              <i>
                <Picture />
              </i>
              <b />
              <MousePointer2 />
            </div>
            <div className="switchArt" aria-hidden="true" />
            <div className="secureArt" aria-hidden="true">
              <i>
                <Zap />
              </i>
              <i />
              <i>
                <LockKeyhole />
              </i>
            </div>
          </div>
          <p>
            Customers scan your QR and upload files. You manage every order from
            one Windows print queue.
          </p>
          <a className="btn start" href="/download">
            <Windows />
            Download for Windows
          </a>
        </section>
        <div className="strip">
          <div className="wrap">
            {[
              [Smartphone, "No customer app"],
              [ShieldCheck, "Private file uploads"],
              [IndianRupee, "Pay at the counter"],
              [Monitor, "Built for Windows"],
            ].map(([Icon, t]: any) => (
              <div key={t}>
                <Icon strokeWidth={1.85} />
                {t}
              </div>
            ))}
          </div>
        </div>
        <ShopSearch />
        <section id="how" className="wrap block">
          <div className="sectionLabel">How it works</div>
          <h2>From phone to paper in three steps.</h2>
          <div className="grid">
            {[
              [
                ScanLine,
                "Scan the shop QR",
                "Display your shop code at the counter. Customers scan it to see your rates and available options.",
              ],
              [
                CloudUpload,
                "Upload & customise",
                "Customers preview files, choose pages, colour and copies, then confirm the price.",
              ],
              [
                Printer,
                "Collect & print",
                "Check the pickup code, record the payment and send the order to your printer.",
              ],
            ].map(([Icon, t, d]: any, i) => (
              <article key={t}>
                <div className="step">
                  <Icon size={36} />
                  <b>0{i + 1}</b>
                </div>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="features" className="blue">
          <div className="wrap block">
            <div className="sectionLabel">Features</div>
            <h2>One queue for your print shop.</h2>
            <div className="grid">
              {[
                [
                  QrCode,
                  "Your own shop link",
                  "Create a QR poster, replace a link or pause new orders when you’re busy.",
                ],
                [
                  Files,
                  "Per-file settings",
                  "Set pages, paper, orientation and sides separately for every PDF or image.",
                ],
                [
                  Store,
                  "Counter records",
                  "Keep track of completed jobs and counter payments without keeping a library of customer files.",
                ],
              ].map(([Icon, t, d]: any) => (
                <article key={t}>
                  <Icon size={32} />
                  <h3>{t}</h3>
                  <p>{d}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="pricing" className="wrap block row">
          <div>
            <div className="sectionLabel">Pricing</div>
            <h2>Free for pilot shops.</h2>
            <p>You set the printing rates. Customers pay you directly.</p>
          </div>
          <a className="btn" href="/download">
            <Windows />
            Download for Windows
          </a>
        </section>
        <section id="faq" className="wrap block">
          <div className="sectionLabel">FAQs</div>
          <h2>Common questions</h2>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>
      <Footer />
    </>
  );
}
