import React, { ButtonHTMLAttributes } from 'react'
import classNames from 'classnames'

export default function CloseButton({
  className,
  'aria-label': label = 'Close dialog',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      type='button'
      aria-label={label}
      className={classNames('close-button', className)}
    >
      <svg
        width='20'
        height='20'
        viewBox='0 0 24 24'
        fill='none'
        aria-hidden='true'
        focusable='false'
      >
        <path
          d='m6 6 12 12M18 6 6 18'
          stroke='currentColor'
          strokeWidth='1.8'
          strokeLinecap='round'
        />
      </svg>
    </button>
  )
}
