import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Prompt/Dept. - A better start for your next idea", template: "%s | Prompt/Dept." },
  description: "Explore creative prompts, see the possibilities, and copy a starting point for your next image, video, website, or story.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>;
}
