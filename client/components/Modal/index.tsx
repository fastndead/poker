import React, { ReactNode, useEffect, useId, useRef } from 'react'
import CloseButton from 'components/CloseButton'
import classNames from 'classnames'

import styles from './Modal.module.css'
type Props = {
  isVisible: boolean
  children: ReactNode
  title?: string
  className?: string
  onClose?(): void
}

export default function Modal({ className, isVisible, children, title, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    if (isVisible && !ref.current?.open) ref.current?.showModal()
    if (!isVisible && ref.current?.open) ref.current.close()
  }, [isVisible])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={classNames('paper-dialog', styles.Modal, className)}
      onCancel={(event) => {
        event.preventDefault()
        onClose?.()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div className={styles.content}>
        <div className='flex items-center justify-between gap-4'>
          <h2
            id={titleId}
            className='font-barriecito text-3xl text-primary-dark'
          >
            {title || ''}
          </h2>
          {onClose && <CloseButton onClick={onClose} />}
        </div>
        {children}
      </div>
    </dialog>
  )
}
