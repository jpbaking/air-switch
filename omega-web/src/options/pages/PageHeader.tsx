import React from 'react';

export const PageHeader: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}> = ({ title, subtitle, icon, actions }) => (
  <header className="as-page-header">
    <div className="as-page-title-group">
      {icon}
      <div>
        <h2 className="as-page-title">{title}</h2>
        {subtitle && <p className="as-page-subtitle">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="as-page-actions">{actions}</div>}
  </header>
);

export const rowStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 10,
};

export const stackStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
};
