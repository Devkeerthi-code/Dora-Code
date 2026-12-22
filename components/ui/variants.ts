import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-control font-heading font-bold text-center transition-transform active:translate-y-0.5 disabled:opacity-60 min-h-11",
  { variants: {
    variant: {
      primary: "bg-primary text-white border-b-4 border-black/25", accent: "bg-accent text-white border-b-4 border-black/25",
      bell: "bg-bell text-[#0F2A3F] border-b-4 border-black/20", outline: "bg-card text-ink border-2 border-line hover:border-primary", ghost: "text-primary underline-offset-4 hover:underline",
    },
    size: { md: "px-4 py-2 text-base", sm: "px-3 py-1 text-sm", lg: "px-6 py-3 text-xl min-h-14" },
  }, defaultVariants: { variant: "primary", size: "md" } });
