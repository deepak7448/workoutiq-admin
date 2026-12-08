'use client';
/* "You're offline" bar at the top of the content while the simulated connection is offline. Primary buttons point
   at #offbar-msg with aria-describedby. When the connection comes back an info toast says "Back online. You can save
   changes again." — only when that is true: offline -> normal (or slow). Offline -> server error says nothing (saves
   still fail there; the error toasts and states say so). */
import { useEffect, useRef } from 'react';
import { t } from '@/shared/copy';
import { useConnectionMode, useOffline } from '@/shared/hooks/useConnection';
import { useToast } from '@/shared/store/toast';
import { Icon } from '@/shared/ui/Icon';

export function OfflineBanner() {
  const offline = useOffline();
  const mode = useConnectionMode();
  const toast = useToast();
  const was = useRef(mode);
  useEffect(() => {
    if (was.current === 'offline' && (mode === 'normal' || mode === 'slow')) toast.show(t('toast.online_again'), 'info', { key: 'conn' });
    if (mode !== 'normal' && mode !== 'slow') toast.dismiss('conn');
    was.current = mode;
  }, [mode, toast]);
  if (!offline) return null;
  return (
    <div className="offbar" id="offbar" role="status">
      <Icon name="cloud_off" />
      <span id="offbar-msg">{t('common.offline_banner')}</span>
    </div>
  );
}
