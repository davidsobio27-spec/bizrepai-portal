"use client";

import type { TimeZoneOption } from "@/lib/timezone";

export function TimeZoneSelect({
  id,
  value,
  onChange,
  options,
  inheritLabel,
  disabled,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: TimeZoneOption[];
  /** Adds an empty-value option that means "use the default zone". */
  inheritLabel?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      {inheritLabel ? <option value="">{inheritLabel}</option> : null}
      <optgroup label="United States">
        {options
          .filter((option) => option.group === "common")
          .map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
      </optgroup>
      <optgroup label="Other timezones">
        {options
          .filter((option) => option.group === "other")
          .map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
      </optgroup>
    </select>
  );
}
