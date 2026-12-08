import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "宠护记 · PetCare Log",
  description: "宠物寄养照护工作台",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
