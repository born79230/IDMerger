import type { Metadata } from "next";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const description =
  "在浏览器本地自动识别证件四角、透视抠图，并按 1:1 实际尺寸将正反面居中排入 A4。";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const metadataBase = new URL(`${protocol}://${host}`);
  const socialImage = new URL("/og.png", metadataBase).toString();

  return {
    metadataBase,
    title: "合证｜证件正反面排版工具",
    description,
    applicationName: "合证",
    keywords: ["证件合并", "A4 排版", "证件正反面", "PDF", "图片压缩"],
    openGraph: {
      type: "website",
      title: "合证｜证件正反面排版工具",
      description,
      images: [{ url: socialImage, width: 1536, height: 1024, alt: "合证证件排版工具" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "合证｜证件正反面排版工具",
      description,
      images: [socialImage],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
