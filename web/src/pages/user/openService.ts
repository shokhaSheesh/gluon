import { useNavigate } from 'react-router-dom';
import { openInOf, type OpenIn } from '../../lib/merchant';

/**
 * Open the service's own cabinet for a Gluon user. Where it opens is agreed with each service:
 * gluon — inside Gluon (/app/service/:id); tab — the service's site in a new tab.
 */
export function useOpenService() {
  const nav = useNavigate();
  return (svc: { id: string; openIn?: OpenIn }) => {
    if (openInOf(svc) === 'tab') window.open(`/svc-login/${svc.id}`, '_blank', 'noopener');
    else nav(`/app/service/${svc.id}`);
  };
}
