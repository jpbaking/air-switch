import React from 'react';

export interface CardProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({
  title,
  description,
  headerRight,
  children,
  className = '',
}) => {
  return (
    <section className={`as-card ${className}`.trim()}>
      {(title || description || headerRight) && (
        <div className="as-card-header">
          <div>
            {title && <h3 className="as-card-title">{title}</h3>}
            {description && <p className="as-card-description">{description}</p>}
          </div>
          {headerRight && <div>{headerRight}</div>}
        </div>
      )}
      <div className="as-card-body">{children}</div>
    </section>
  );
};
