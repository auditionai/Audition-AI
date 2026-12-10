import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface Preview10ModalPortalProps {
  children: React.ReactNode;
}

export const Preview10ModalPortal: React.FC<Preview10ModalPortalProps> = ({ children }) => {
  const [mode, setMode] = useState<'light' | 'dark'>(() => {
    if (typeof document === 'undefined') return 'light';
    const root = document.querySelector('.pv-theme-10');
    return root?.getAttribute('data-pv-mode') === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    const root = document.querySelector('.pv-theme-10');
    if (!root) return;
    const sync = () => {
      setMode(root.getAttribute('data-pv-mode') === 'dark' ? 'dark' : 'light');
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['data-pv-mode'] });
    return () => obs.disconnect();
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="pv-theme-10"
      data-pv-mode={mode}
      style={{ backgroundColor: 'transparent', position: 'relative', zIndex: 10000 }}
    >
      {children}
    </div>,
    document.body
  );
};
