import { Download, Menu, ArrowUpRight } from "lucide-react";
export function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/mark.svg" width="42" height="42" alt="" />
      Print<span>Pe</span>
    </a>
  );
}
export function Windows() {
  return (
    <svg
      viewBox="0 0 22 22"
      width="19"
      height="19"
      fill="currentColor"
      aria-hidden
    >
      <path d="M1 3.8 9.5 2.6v7.6H1zm10-1.5L21 1v9.2H11zM1 11.7h8.5v7.7L1 18.2zm10 0h10V21l-10-1.4z" />
    </svg>
  );
}
const links = (
  <>
    <a href="/#how">How it works</a>
    <a href="/#features">Features</a>
    <a href="/#pricing">Pricing</a>
    <a href="/#faq">FAQs</a>
  </>
);
export function Header() {
  return (
    <header>
      <nav className="wrap">
        <Brand />
        <div className="links">{links}</div>
        <a className="btn small" href="/download">
          <Download size={18} />
          Download app
        </a>
        <details className="mobile">
          <summary aria-label="Navigation">
            <Menu />
          </summary>
          {links}
        </details>
      </nav>
    </header>
  );
}
export function Footer() {
  return (
    <footer>
      <div className="wrap row">
        <Brand />
        <a href="/support">Support & contact</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/status">System status</a>
        <a href="/download#release">
          Release notes <ArrowUpRight size={15} />
        </a>
      </div>
    </footer>
  );
}
