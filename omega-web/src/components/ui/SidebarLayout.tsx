import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Button } from './Button';

export interface SidebarLayoutProps {
  brand: React.ReactNode;
  nav: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  brand,
  nav,
  footer,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="as-shell">
      <div className="as-mobile-header">
        <div>{brand}</div>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </Button>
      </div>

      <div
        className={`as-sidebar-backdrop ${mobileOpen ? 'is-open' : ''}`.trim()}
        onClick={() => setMobileOpen(false)}
      />

      <aside
        className={`as-sidebar ${mobileOpen ? 'is-open' : ''}`.trim()}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a, button.as-nav-item')) {
            setMobileOpen(false);
          }
        }}
      >
        <div className="as-sidebar-brand">{brand}</div>
        <nav className="as-sidebar-nav" aria-label="Main navigation">
          {nav}
        </nav>
        {footer && <div className="as-sidebar-footer">{footer}</div>}
      </aside>

      <main className="as-main">
        <div className="as-main-inner">{children}</div>
      </main>
    </div>
  );
};
