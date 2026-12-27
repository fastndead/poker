import { useSpring, animated } from '@react-spring/web'
import { config } from '@react-spring/web'
import classNames from 'classnames'
import React, { HTMLAttributes, ReactEventHandler, useId } from 'react'
import './Input.css'

export interface InputProps extends HTMLAttributes<HTMLDivElement> {
  placeholder: string
  onChange?: ReactEventHandler<HTMLInputElement>
  value?: string
  className?: string
  validationError?: string | null
  label?: string
  autoComplete?: string
  maxLength?: number
}

export default function TextInput({
  validationError,
  value,
  placeholder,
  onChange,
  className,
  label,
  autoComplete,
  maxLength,
  ...props
}: InputProps) {
  const inputId = useId()
  const errorId = useId()
  const [validationErrorSpring] = useSpring(() => {
    return validationError
      ? {
          from: { opacity: 0, height: 0 },
          to: { opacity: 1, height: 30 },
          config: config.stiff,
        }
      : {
          from: { opacity: 1, height: 30 },
          to: { opacity: 0, height: 0 },
          config: config.stiff,
        }
  }, [validationError])
  return (
    <div
      className={classNames('text-input', className)}
      {...props}
    >
      {label && <label htmlFor={inputId}>{label}</label>}
      <animated.div
        id={errorId}
        role='alert'
        className='w-full text-center text-sm text-danger'
        style={{
          ...validationErrorSpring,
        }}
      >
        {validationError || ''}
      </animated.div>
      <div className='upper-side'></div>
      <div className='right-side-container'>
        <input
          id={inputId}
          placeholder={placeholder}
          onChange={onChange}
          value={value}
          aria-label={label || placeholder}
          aria-invalid={Boolean(validationError)}
          aria-describedby={validationError ? errorId : undefined}
          autoComplete={autoComplete}
          maxLength={maxLength}
          tabIndex={0}
        />
        <div className='right-side'></div>
      </div>
    </div>
  )
}
