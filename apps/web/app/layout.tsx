import "./style.css";
import "./sketch.css";
import "@fontsource/anton/latin.css";
import "./tokens.css";
import "@fontsource-variable/manrope";
import "@fontsource-variable/inter";

export const metadata = {
  title: "PrintPe · Scan. Upload. Print.",
  description: "QR-based printing for local print shops across India.",
  icons: { icon: "/mark.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
