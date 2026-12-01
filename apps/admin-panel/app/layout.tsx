import type { Metadata } from "next";
import "@/app/global.css";
import Providers from "./providers";
import LayoutWrapper from "@/app/LayoutWrapper";

export const metadata: Metadata = {
  title: "HairX — SuperAdmin Control Panel",
  description: "Super admin control panel for HairX platform",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Resolve the saved theme before first paint so the light shell does not
  // flash before the ThemeProvider hydrates.
  const themeScript = `
(function () {
  try {
    var key = "admin-panel-theme";
    var saved = localStorage.getItem(key);
    var theme = (saved === "light" || saved === "dark")
      ? saved
      : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  } catch (e) {}
})();
`;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>
          <LayoutWrapper>{children}</LayoutWrapper>
        </Providers>
      </body>
    </html>
  );
}