"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { sfx } from "@/lib/sound";

export function Countdown({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(3);
  const nRef = useRef(3);

  useEffect(() => {
    sfx.countdown(3);
    const id = setInterval(() => {
      nRef.current -= 1;
      if (nRef.current >= 0) sfx.countdown(nRef.current);
      setN(nRef.current);
    }, 900);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (n < 0) {
      const t = setTimeout(onDone, 0);
      return () => clearTimeout(t);
    }
  }, [n, onDone]);

  const label = n > 0 ? String(n) : "Bắt đầu!";
  return (
    <div className="grid min-h-[60vh] place-items-center" role="status" aria-live="assertive">
      <AnimatePresence mode="wait">
        <motion.div
          key={label}
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 1.8, opacity: 0 }}
          transition={{ duration: 0.4 }}
          className="text-7xl font-extrabold drop-shadow-lg sm:text-9xl"
        >
          {label}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
