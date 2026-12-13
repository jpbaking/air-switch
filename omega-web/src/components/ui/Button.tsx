import React from 'react';

export type ButtonVariant =
  | 'default'
  | 'primary'
  | 'success'
  | 'danger'
  | 'danger-ghost'
  | 'ghost';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  block?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'default',
  size = 'md',
  iconOnly = false,
  block = false,
  className = '',
  type = 'button',
  ...rest
}) => {
  const classes = [
    'as-btn',
    variant !== 'default' ? `as-btn-${variant}` : '',
    size !== 'md' ? `as-btn-${size}` : '',
    iconOnly ? 'as-btn-icon' : '',
    block ? 'as-btn-block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return <button type={type} className={classes} {...rest} />;
};
