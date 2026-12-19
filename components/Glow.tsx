import { C } from '@/lib/theme';

/** Non-blocking breathing ambient border around the viewport. */
export function Glow() {
  return (
    <>
      <style>{`@keyframes st-breathe{0%,100%{opacity:.25}50%{opacity:.95}}`}</style>
      <div
        aria-hidden
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          pointerEvents: 'none',
          zIndex: 2147483646,
          boxSizing: 'border-box',
          border: `2px solid ${C.accent}`,
          boxShadow: `inset 0 0 36px 6px rgba(37,99,235,0.35)`,
          animation: 'st-breathe 4s ease-in-out infinite',
        }}
      />
    </>
  );
}
