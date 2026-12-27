import React, { SyntheticEvent, useState } from 'react'
import LogoSvg from 'assets/logo.svg'
import CardsSpread from '../features/CardsSpread'
import InputAnimated from '../features/InputAnimated'
import Button from 'components/Button'
import { useHandleSubmit } from '../hooks/useHandleSubmit'
import JoinRoomModal from '../features/JoinRoomModal'
import CardsDecorations from '../components/CardsDecorations'

export default function MainScreen() {
  const [modalVisible, setModalVisible] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [name, setName] = useState('')

  const handleSubmit = useHandleSubmit({ name, setValidationError })

  return (
    <div className='home-page'>
      <CardsDecorations />
      <h1 className='home-brand'>
        <LogoSvg />
        Planning poker
      </h1>
      <main className='home-main'>
        <CardsSpread />
        <h2 className='home-heading'>A little planning, together.</h2>
        <p className='home-intro'>Pick a name. Pull up a chair.</p>
        <form
          className='home-form'
          onSubmit={handleSubmit}
        >
          <InputAnimated
            validationError={validationError}
            value={name}
            onChange={(e: SyntheticEvent<HTMLInputElement>) => setName(e.currentTarget.value)}
            label='Your name'
            autoComplete='nickname'
            maxLength={13}
            placeholder='What should we call you?'
          />
          <Button
            className='mt-4'
            label='Start a new game'
            type='primary'
            htmlType='submit'
          />
          <Button
            className='mt-3'
            label='Join the room'
            type='secondary'
            onClick={() => setModalVisible(true)}
          />
        </form>
      </main>
      <footer className='home-footer'>Small cards. Better conversations.</footer>
      <JoinRoomModal
        isVisible={modalVisible}
        onClose={() => setModalVisible(false)}
      />
    </div>
  )
}
