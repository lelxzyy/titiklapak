import React from "react";

export function BurstStrokesLeft({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M34 10L10 6M32 24H4M34 38L12 42"
        stroke="#17352B"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BurstStrokesRight({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M6 10L30 6M8 24H36M6 38L28 42"
        stroke="#17352B"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EditorialUnderline({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 280 18"
      fill="none"
      className={className}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M3 13C74 4 198 3 277 10"
        stroke="#17352B"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SunburstRadiate({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 220"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M110 10V28M110 192V210M10 110H28M192 110H210M39 39L52 52M168 168L181 181M181 39L168 52M52 168L39 181M72 22L78 36M142 184L148 198M22 72L36 78M184 142L198 148M148 22L142 36M78 184L72 198M198 72L184 78M36 142L22 148"
        stroke="#17352B"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SparkleIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
        fill="#C7432B"
        stroke="#17352B"
        strokeWidth="1.5"
      />
    </svg>
  );
}
