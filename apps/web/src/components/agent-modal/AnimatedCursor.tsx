"use client";
import { motion } from "framer-motion";

interface AnimatedCursorProps {
  /** Horizontal position inside the demo stage (percent or px). */
  x: number;
  /** Vertical position inside the demo stage (percent or px). */
  y: number;
  /** Shows a subtle press scale and ripple ring when true. */
  clicking?: boolean;
  /** Switches between pointer arrow and hand styles. */
  reducedMotion?: boolean;
}

/**
 * Simple macOS-style vector cursor that glides across demo scenes
 * and emits a soft ring pulse on click.
 */
export function AnimatedCursor({
  x,
  y,
  clicking = false,
  reducedMotion = false,
}: AnimatedCursorProps) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-30"
      initial={false}
      animate={{
        x,
        y,
        scale: clicking && !reducedMotion ? 0.86 : 1,
      }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              x: { type: "spring", stiffness: 190, damping: 24, mass: 0.7 },
              y: { type: "spring", stiffness: 190, damping: 24, mass: 0.7 },
              scale: { duration: 0.14 },
            }
      }
    >
      {/* Click feedback ring */}
      {clicking && !reducedMotion && (
        <motion.span
          className="absolute -left-2.5 -top-2.5 h-6 w-6 rounded-full border-2 border-[#1f1f1d]/35 bg-[#1f1f1d]/10"
          initial={{ scale: 0.4, opacity: 0.9 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 0.42, ease: "easeOut" }}
        />
      )}

      {/* Pointer icon */}
      <svg
        viewBox="0 0 24 24"
        className="h-7 w-7 drop-shadow-[0_3px_6px_rgba(0,0,0,0.22)]"
        fill="none"
      >
        <path
          d="M5 3.5L18.5 12.2L12.1 13.4L14.8 19.6L12.1 20.8L9.3 14.5L5 18.6V3.5Z"
          fill="#181817"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </motion.div>
  );
}
