import React from "react";
import { Footer } from "./Footer";

export function Shell({
  children,
  hideFooter = false,
}: {
  children: React.ReactNode;
  hideFooter?: boolean;
}) {
  return (
    <div id="top" className="flex flex-col min-w-0">
      <main
        className={`flex-1 w-full min-w-0 max-w-6xl mx-auto px-4 sm:px-6 ${
          hideFooter ? "pb-24 md:pb-10" : "pb-24 md:pb-0"
        }`}
      >
        {children}
      </main>
      {!hideFooter && <Footer />}
    </div>
  );
}
