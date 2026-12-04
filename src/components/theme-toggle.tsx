"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const subscribeNever = () => () => {};

export function ThemeToggle({
  className,
  variant = "ghost",
  size = "icon-sm",
  showLabel = false,
}: {
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
  size?: "default" | "xs" | "sm" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg";
  showLabel?: boolean;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  // resolvedTheme is unknown on the server, so the label can't render until after mount
  // without mismatching - the icons below dodge this by swapping via CSS instead.
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      aria-label="Toggle theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {/* CSS-driven swap - correct on first paint without a mounted-state dance */}
      <Sun className="size-4 dark:hidden" />
      <Moon className="hidden size-4 dark:block" />
      {showLabel && mounted && <span className="ml-1.5 capitalize">{resolvedTheme === "dark" ? "dark" : "light"}</span>}
    </Button>
  );
}
