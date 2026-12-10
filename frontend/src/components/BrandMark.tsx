"use client";

import React from "react";

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className="shrink-0 rounded-xl shadow-sm"
      aria-label="ArogyaSathi AI"
    >
      <rect width="512" height="512" rx="112" fill="#064E3B" />
      <circle cx="256" cy="256" r="184" fill="none" stroke="#10B981" strokeWidth="34" />
      <rect x="210" y="132" width="92" height="248" rx="6" fill="#FFFFFF" />
      <rect x="132" y="210" width="248" height="92" rx="6" fill="#FFFFFF" />
    </svg>
  );
}
