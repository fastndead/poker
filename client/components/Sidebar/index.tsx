import IconButton from 'components/IconButton'
import React, { useCallback } from 'react'
import HomeIcon from 'assets/home.svg'
import HomeHoverIcon from 'assets/homeHover.svg'
import LinkIcon from 'assets/copyLink.svg'
import LinkHoverIcon from 'assets/copyLinkHover.svg'
import SettingsIcon from 'assets/settings.svg'
import SettingsHoverIcon from 'assets/settingsHover.svg'
import { useNavigate } from 'react-router-dom'
import { useNotifications } from 'hooks/useNotifications'

type Props = {
  onOpenSettings?(): void
}

export default function Sidebar({ onOpenSettings }: Props) {
  const navigate = useNavigate()
  const { addNotification } = useNotifications()
  const copyToClipboard = useCallback(() => {
    navigator.clipboard.writeText(window.location.href)
    addNotification({ type: 'success', text: 'Link has been successfuly copied' })
  }, [addNotification])

  return (
    <nav
      className='room-sidebar'
      aria-label='Room controls'
    >
      <div className='room-sidebar-controls'>
        <IconButton
          icon={<HomeIcon />}
          hoverIcon={<HomeHoverIcon />}
          label='home'
          onClick={() => navigate('/')}
        />
        {onOpenSettings && (
          <IconButton
            icon={<SettingsIcon />}
            hoverIcon={<SettingsHoverIcon />}
            label='settings'
            onClick={onOpenSettings}
          />
        )}
        <IconButton
          icon={<LinkIcon />}
          onClick={copyToClipboard}
          hoverIcon={<LinkHoverIcon />}
          label='copy link'
        />
      </div>
    </nav>
  )
}
