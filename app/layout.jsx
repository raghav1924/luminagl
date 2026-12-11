import "./globals.css";

export const metadata = {
  title: "LuminaGL — Icon-Driven WebGL2 Shader Studio & Surface Engine",
  description:
    "Icon-driven WebGL2 GLSL shader studio, interactive learning guide, and multi-surface backdrop engine for React, CSS, and Figma WGSL.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[#FAFAFA] text-[#09090B] antialiased selection:bg-[#2563EB]/15 selection:text-[#2563EB] dark:bg-[#09090B] dark:text-[#FAFAFA] dark:selection:bg-[#3B82F6]/25 dark:selection:text-[#93C5FD]">
        {children}
      </body>
    </html>
  );
}
