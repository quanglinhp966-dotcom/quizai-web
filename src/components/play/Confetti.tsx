"use client";

import { motion } from "framer-motion";

const COLORS = ["#e21b3c", "#1368ce", "#d89e00", "#26890c", "#ffffff", "#c084fc"];

/** Pháo giấy: vị trí/độ trễ tính theo chỉ số để kết quả ổn định giữa các lần render */
export function Confetti() {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden>
      {Array.from({ length: 40 }, (_, i) => (
        <motion.span
          key={i}
          className="absolute top-0 block h-3 w-2 rounded-sm"
          style={{ left: `${(i * 37) % 100}%`, backgroundColor: COLORS[i % COLORS.length] }}
          initial={{ y: "-10vh", rotate: 0, opacity: 1 }}
          animate={{ y: "110vh", rotate: 360 + (i % 5) * 120, opacity: [1, 1, 0.8] }}
          transition={{ duration: 2.6 + (i % 5) * 0.4, delay: (i % 10) * 0.12, ease: "easeIn" }}
        />
      ))}
    </div>
  );
}
