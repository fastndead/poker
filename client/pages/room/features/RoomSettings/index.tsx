import React, { FormEvent, useEffect, useId, useRef, useState } from 'react'
import { CARD_SYSTEMS, CardSystemId } from '../../../../../shared/cardSystems'
import styles from './RoomSettings.module.css'
import CloseButton from 'components/CloseButton'
import { Player } from '../../types'

type Props = {
  cardSystemId: CardSystemId
  spectatorMode: boolean
  canEdit: boolean
  players: Player[]
  onTransferHost(playerId: string): Promise<void>
  onClose(): void
  onSave(cardSystemId: CardSystemId): Promise<void>
}

export default function RoomSettings({
  cardSystemId, spectatorMode, canEdit, players, onTransferHost, onClose, onSave,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const [selectedId, setSelectedId] = useState(cardSystemId)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [nextHostId, setNextHostId] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  useEffect(() => {
    setSelectedId(cardSystemId)
  }, [cardSystemId])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving || !canEdit) return
    if (selectedId === cardSystemId) {
      onClose()
      return
    }

    setIsSaving(true)
    setError('')
    try {
      await onSave(selectedId)
      onClose()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save settings. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleTransferHost() {
    if (isSaving || !canEdit || !nextHostId) return
    setIsSaving(true)
    setError('')
    try {
      await onTransferHost(nextHostId)
      setNextHostId('')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not change the host. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`paper-dialog ${styles.dialog}`}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault()
        if (!isSaving) onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) onClose()
      }}
    >
      <form
        onSubmit={handleSubmit}
        className={styles.content}
      >
        <div className='flex items-center justify-between gap-4'>
          <h2
            id={titleId}
            className='font-barriecito text-3xl text-primary-dark'
          >
            Room settings
          </h2>
          <CloseButton
            aria-label='Close room settings'
            onClick={onClose}
            disabled={isSaving}
          />
        </div>
        <p
          id={descriptionId}
          className='mt-2 text-sm text-secondary-dark'
        >
          Choose the cards everyone in this room will use.
        </p>
        <fieldset
          className='mt-6'
          disabled={isSaving || !canEdit}
        >
          <legend className='mb-3 font-semibold text-primary-dark'>Card system</legend>
          <div className={styles.options}>
            {(Object.keys(CARD_SYSTEMS) as CardSystemId[]).map((id) => {
              const system = CARD_SYSTEMS[id]
              return (
                <label
                  key={id}
                  className={`${styles.option} ${selectedId === id ? styles.selected : ''}`}
                >
                  <span className='flex items-center gap-3'>
                    <input
                      type='radio'
                      name='cardSystem'
                      value={id}
                      checked={selectedId === id}
                      onChange={() => setSelectedId(id)}
                    />
                    <span className='font-semibold'>{system.name}</span>
                  </span>
                  <span className='mt-2 block text-sm text-secondary-dark'>
                    {system.description}
                  </span>
                  <span
                    className={styles.cards}
                    aria-label={`Cards: ${system.cards.join(', ')}`}
                  >
                    {system.cards.map((card) => (
                      <span
                        key={card}
                        aria-hidden='true'
                        className={styles.card}
                      >
                        {card}
                      </span>
                    ))}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
        <p className='mt-4 text-sm text-secondary-dark'>
          {spectatorMode
            ? 'Spectators can view settings. The host chooses the card system.'
            : !canEdit
              ? 'Only the room host can change settings and manage rounds.'
              : 'Changing the card system starts a new round and clears all current votes.'}
        </p>
        {canEdit && players.length > 0 && (
          <div className='mt-6 border-t border-secondary-emphasis pt-5'>
            <label
              htmlFor={`${titleId}-host`}
              className='block text-sm font-semibold text-primary-dark'
            >
              Pass hosting to a teammate
            </label>
            <div className='mt-2 flex flex-wrap gap-2'>
              <select
                id={`${titleId}-host`}
                value={nextHostId}
                onChange={(event) => setNextHostId(event.target.value)}
                disabled={isSaving}
                className='min-w-0 flex-1 rounded-xl border border-secondary-emphasis bg-white p-3 text-sm'
              >
                <option value=''>Choose a player</option>
                {players.map((player) => (
                  <option
                    key={player.id}
                    value={player.id}
                  >
                    {player.name}
                  </option>
                ))}
              </select>
              <button
                type='button'
                disabled={isSaving || !players.some(({ id }) => id === nextHostId)}
                onClick={handleTransferHost}
                className={styles.cancel}
              >
                Make host
              </button>
            </div>
          </div>
        )}
        {error && (
          <p
            role='alert'
            className='mt-3 text-sm text-danger'
          >
            {error}
          </p>
        )}
        <div className='mt-6 flex justify-end gap-3'>
          <button
            type='button'
            onClick={onClose}
            disabled={isSaving}
            className={styles.cancel}
          >
            {canEdit ? 'Cancel' : 'Close'}
          </button>
          {canEdit && (
            <button
              type='submit'
              disabled={isSaving || selectedId === cardSystemId}
              className={styles.save}
            >
              {isSaving ? 'Saving…' : 'Apply settings'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
