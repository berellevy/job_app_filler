import React, { FC } from 'react';

const sizes = {
  small: '1.25rem',
  medium: '1.5rem',
  large: '2.25rem',
} as const;
type Size = keyof typeof sizes;

const Logo: FC<{ size?: Size }> = ({ size = 'small' }) => {
  return (
    <span
      className="jaf-logo"
      aria-hidden
      style={{
        display: 'inline-flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        width: '1.7em',
        height: '1.7em',
        borderRadius: '50%',
        background: '#00897b',
        color: '#fff',
        fontSize: sizes[size],
        lineHeight: 1,
        boxShadow: '0 3px 5px rgba(0,0,0,.2)',
        flex: 'none',
      }}
    >
      <span style={{ fontWeight: 100, fontSize: '.65em', color: '#fff' }}>
        j
      </span>
      <span style={{ fontWeight: 500, fontSize: '.75em', color: '#fff' }}>
        a
      </span>
      <span style={{ fontWeight: 900, fontSize: '.8em', color: '#fff' }}>
        f
      </span>
    </span>
  );
};

export default Logo;
