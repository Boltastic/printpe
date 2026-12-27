import Customer from "../shop/[code]/customer";
import { Header, Footer, Windows } from "../brand";
import { notFound, redirect } from "next/navigation";
import { Support, Status } from "./interactive";
import release from "../../release.json";
export async function generateMetadata({params}:{params:Promise<{shopSlug:string}>}){
  const {shopSlug}=await params;
  return {title:shopSlug.replace(/-/g," ").replace(/^./,c=>c.toUpperCase())+" · PrintPe",
    description:"PrintPe · Scan, review and print at your local shop."};
}
export default async function Page({
  params,
}: {
  params: Promise<{ shopSlug: string }>;
}) {
  const { shopSlug:section } = await params;
  if (["features", "pricing", "faq", "how-it-works"].includes(section))
    redirect("/#" + (section === "how-it-works" ? "how" : section));
  if (section === "contact" || section === "help" || section === "help-centre") redirect("/support");
  if (section === "release-notes") redirect("/download#release");
  const pages: Record<string, React.ReactNode> = {
    download: (
      <>
        <h1>PrintPe for Windows</h1>
        <p>
          Private pilot · Version 0.2.0 · Windows 10 (2004 or later) and Windows
          11, 64-bit
        </p>
        <section className="panel">
          <h2>Set up your print counter</h2>
          <p>
            The Windows app defaults to the hosted site. While cloud setup is
            pending, use Start PrintPe.cmd from the project folder to run the
            local pilot with generated test files.
          </p>
          {release.size > 0 && (!process.env.VERCEL || process.env.NEXT_PUBLIC_INSTALLER_URL) ? (
            <>
              <a className="btn" href={process.env.NEXT_PUBLIC_INSTALLER_URL || "/PrintPe-Setup.exe"} download>
                <Windows />
                Download installer · {(release.size / 1048576).toFixed(1)} MB
              </a>
              <h3>SHA-256</h3>
              <code>{release.hash}</code>
            </>
          ) : (
            <p>
              The installer has not been published yet.{" "}
              <a href="https://github.com/Boltastic/printpe#readme">View local setup instructions</a>
            </p>
          )}
        </section>
        <ol>
          <li>
            Compare the checksum before opening the installer. Windows may warn
            about the unsigned publisher.
          </li>
          <li>
            Choose your installation folder and open PrintPe. Register the shop,
            choose a printer and save your rates.
          </li>
          <li>
            Start accepting orders and open your shop link on this PC. Localhost
            QR codes only work on the same device.
          </li>
        </ol>
        <img
          src="/dashboard.png"
          alt="PrintPe order dashboard with printer and queue totals"
          width="1100"
          height="680"
          style={{
            width: "100%",
            height: "auto",
            borderRadius: 12,
            marginBottom: 30,
          }}
        />
        <h2 id="release">Release notes</h2>
        <p>
          0.2.0 introduces shop QR codes, PDF and image uploads, counter
          payments and Windows queue submission. Physical printer compatibility
          and mobile-data access are awaiting field tests.
        </p>
        <h3>Having trouble?</h3>
        <p>
          Check that the local server is running and the printer is available in
          Windows. If a job stops, inspect the queue before retrying.{" "}
          <a href="/support">Open support</a>.
        </p>
      </>
    ),
    support: (
      <>
        <h1>Support & contact</h1>
        <p>
          For a specific order, show your pickup code to the shop. For software
          issues, leave a short message below. Keep this browser to check
          replies. Do not include personal details or document contents.
        </p>
        <Support />
      </>
    ),
    status: (
      <>
        <h1>System status</h1>
        <Status />
      </>
    ),
    privacy: (
      <>
        <h1>Document privacy</h1>
        <p>
          PrintPe uses an anonymous browser identity to track your order. The
          shop receives your files, print settings and pickup code. Files you
          send directly are encrypted in transit and protected locally on Windows. Anyone operating the shop computer may see the printout.
        </p>
        <h3>How long files stay</h3>
        <p>
          Completion, cancellation and rejection trigger a deletion request.
          Unpaid orders expire after 30 minutes. A disconnected PC cleans up on reconnection or restart. Unfinished paid orders have a 24-hour limit.
          Service interruptions can delay removal. Windows printer queues,
          physical copies, backups and local browser history are outside this
          cleanup.
        </p>
        <p>
          Order totals, settings and payment records remain for shop reporting.
          Contact your shop for order questions. Use only generated documents
          during local testing.
        </p>
      </>
    ),
    terms: (
      <>
        <h1>Pilot terms</h1>
        <p>
          This private pilot is for testing the printing workflow with documents
          you are authorised to print. Check the price and settings before
          submitting. Printing charges are set and collected by the shop.
        </p>
        <p>
          Cancel an unpaid pending order from its tracking screen. After
          payment, speak directly with the shop about changes or refunds. A sent
          status records submission to Windows. Wait for shop confirmation
          before collection.
        </p>
      </>
    ),
  };
  if (!Object.hasOwn(pages,section)) {
    if(!/^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/i.test(section))notFound();
    return <Customer code={section.toLowerCase()}/>;
  }
  return (
    <>
      <Header />
      <main className="page">{pages[section]}</main>
      <Footer />
    </>
  );
}
