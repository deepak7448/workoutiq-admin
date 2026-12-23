'use client';
/* "You're offline" bar at the top of the content while the browser has no network. Primary buttons point at
   #offbar-msg with aria-describedby. When the network comes back an info toast says "Back online. You can save
   changes again." */
import { useEffect, useRef } from 'react';
import { t } from '@/shared/copy';
import { useOffline } from '@/shared/hooks/useConnection';
import { useToast } from '@/shared/store/toast';
import { Icon } from '@/shared/ui/Icon';

export function OfflineBanner() {
  const offline = useOffline();
  const toast = useToast();
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) toast.show(t('toast.online_again'), 'info', { key: 'conn' });
    if (offline) toast.dismiss('conn');
    wasOffline.current = offline;
  }, [offline, toast]);
  if (!offline) return null;
  return (
    <div className="offbar" id="offbar" role="status">
      <Icon name="cloud_off" />
      <span id="offbar-msg">{t('common.offline_banner')}</span>
    </div>
  );
}
