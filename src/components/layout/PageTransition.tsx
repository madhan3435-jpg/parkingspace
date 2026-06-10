import { memo } from "react";
import { motion } from "framer-motion";
import { useLocation } from "react-router-dom";

/**
 * Wraps page content with a subtle, performant fade + lift transition.
 * Keyed on the route path so each navigation animates in.
 */
export const PageTransition = memo(({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();

  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      {children}
    </motion.div>
  );
});

PageTransition.displayName = "PageTransition";

export default PageTransition;
