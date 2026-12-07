"use client";

import type { CSSProperties } from "react";
import { hapticSelection } from "@/lib/native/haptics";

type Option<T extends string> = { value: T; label: string };

type SegmentedProps<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
};

/** A compact switch with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange, label, className = "" }: SegmentedProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const style = { "--count": options.length, "--index": index } as CSSProperties;

  return (
    <div role="group" aria-label={label} className={`ink-segmented ${className}`.trim()} style={style}>
      <span className="ink-segmented__thumb" aria-hidden />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="ink-segmented__option"
          aria-pressed={option.value === value}
          onClick={() => {
            if (option.value === value) return;
            void hapticSelection();
            onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
