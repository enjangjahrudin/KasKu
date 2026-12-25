import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: string | number | { toString(): string }): string {
  const raw = String(value ?? "0");
  const num = Number(raw);
  if (!Number.isFinite(num)) return "Rp 0";
  const isNegative = num < 0;
  const fixed = Math.abs(num).toFixed(2);
  const [intPart, fracPart] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const formatted = fracPart !== "00" ? `Rp ${grouped},${fracPart}` : `Rp ${grouped}`;
  return isNegative ? `-${formatted}` : formatted;
}
