"use client";

import { motion, useReducedMotion } from "framer-motion";

/**
 * Simple on-load fade+rise. Not scroll-triggered (scrollytelling is out of
 * scope by owner decision). Renders a plain div under prefers-reduced-motion so
 * the page is fully readable with no animation.
 */
export function FadeIn({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
