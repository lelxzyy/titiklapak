import React from "react";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";

export function Shell({
  children,
  hideFooter = false,
}: {
  children: React.ReactNode;
  hideFooter?: boolean;
}) {
  return (
    <div id="top" className="min-h-screen bg-[#E72B2B] md:py-7 md:px-6 lg:px-10">
      <div className="max-w-[1220px] mx-auto bg-[#F5EBDD] md:border-[1.5px] md:border-[#171717] md:shadow-[0_24px_64px_rgba(23,23,23,0.28)] overflow-x-clip flex flex-col min-h-screen md:min-h-[calc(100vh-3.5rem)]">
        <Navbar />
        <main className={`flex-1 ${hideFooter ? "pb-14 md:pb-0" : "pb-16 md:pb-0"}`}>
          {children}
        </main>
        {!hideFooter && <Footer />}
      </div>
    </div>
  );
}
