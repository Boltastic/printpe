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
    "Choose PDFs, JPGs, PNGs or WebP images. The shop sets a file limit up to 50 MB. Save password-protected documents as unlocked PDFs before uploading.",
  ],
  [
    "How do customers pay?",
    "The shop sets its rates. Customers see a quote before submitting and pay directly at the counter. The owner records payment before printing.",
  ],
  [
    "What happens to uploaded documents?",
    "The service requests deletion after completion, cancellation or rejection. A scheduled cleanup handles unfinished orders after 24 hours. Read the privacy notice for limits.",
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
        <section className="hero wrap">
          <div className="pitch">
            <div className="eyebrow">
              <span className="flag" aria-hidden />
              Made for Indian print shops
            </div>
            <h1>
              Scan. Upload.
              <br />
              <span>
                Print.
                <svg
                  viewBox="0 0 260 24"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <path
                    d="M5 17Q100 -2 251 11Q142 8 42 21"
                    stroke="#ffbf09"
                    strokeWidth="7"
                    strokeLinecap="round"
                    fill="#ffbf09"
                  />
                </svg>
              </span>
            </h1>
            <p>
              Turn your shop’s QR code into a live print queue. Customers upload
              from their phones, and you print from your Windows PC.
            </p>
            <div className="actions">
              <a className="btn" href="/download">
                <Windows />
                Download for Windows
              </a>
              <a className="btn outline" href="#how">
                How it works <ArrowRight size={19} />
              </a>
            </div>
            <div className="note">
              <Check size={16} />
              Free during pilot <i /> Windows 10 & 11
            </div>
          </div>
          <img
            className="store"
            src="/shop.png"
            alt="A customer scans the QR code at a neighbourhood PrintPe shop"
            fetchPriority="high"
          />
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
