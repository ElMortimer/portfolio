import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import "./globals.css";

// latin-ext conține ș, ț (U+0219, U+021B), altfel ar cădea pe un font de sistem
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata = {
  title: "Librarium — Agregator de prețuri pentru cărți",
  description:
    "Compară prețurile și stocurile pentru aceeași carte la mai multe librării online din România.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="ro"
      className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
