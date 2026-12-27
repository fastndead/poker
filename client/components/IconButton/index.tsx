import classNames from 'classnames'
import './IconButton.css'
import React, { ReactElement, useId } from 'react'

type Props = {
  onClick?(): void
  className?: string
  icon?: ReactElement
  hoverIcon?: ReactElement
  label?: string
}
export default function IconButton({ icon, hoverIcon, onClick, className, label }: Props) {
  const id = useId()
  return (
    <div
      className={classNames(className, 'btn-icon', 'flex', 'flex-col', 'items-center', {
        'has-hover-icon': Boolean(hoverIcon),
      })}
    >
      <div className='upper-side'></div>
      <div className='right-side-container'>
        <button
          id={id}
          type='button'
          aria-label={label}
          onClick={onClick}
          className={classNames('bg-secondary-idle', 'p-2.5', 'transition-all', 'cursor-pointer')}
          tabIndex={0}
        >
          <span
            className='icon-default'
            aria-hidden='true'
          >
            {icon}
          </span>
          {hoverIcon && (
            <span
              className='icon-hover'
              aria-hidden='true'
            >
              {hoverIcon}
            </span>
          )}
        </button>
        <div className='right-side'></div>
      </div>
      {label && (
        <label
          className={classNames(
            'text-sm',
            'font-semibold',
            'text-secondary-idle',
            'mt-1',
            'cursor-pointer'
          )}
          htmlFor={id}
        >
          {label}
        </label>
      )}
    </div>
  )
}
