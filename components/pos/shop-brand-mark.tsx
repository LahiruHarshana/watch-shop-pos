"use client";

import { Watch } from "lucide-react";
import { cn } from "@/lib/utils";

export function ShopBrandMark({
  logoUrl,
  className,
  iconClassName,
  imageClassName,
}: {
  logoUrl?: string | null;
  className?: string;
  iconClassName?: string;
  imageClassName?: string;
}) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL from shop settings
      <img src={logoUrl} alt="" className={cn("block object-contain object-center", className, imageClassName)} />
    );
  }
  return (
    <span className={cn("flex items-center justify-center", className)}>
      <Watch className={cn("size-4", iconClassName)} aria-hidden />
    </span>
  );
}