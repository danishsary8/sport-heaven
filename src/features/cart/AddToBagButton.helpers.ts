import { useNavigate } from 'react-router';
import { isApiError } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../ui';
import { openBag } from './bagEvents';

/** The alert after adding: the item, its size, and the two next steps. */
export function useAddedAlert() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  return {
    added({ name, size, image }: { name: string; size: string; image?: string | null }) {
      toast.show({
        tone: 'success',
        title: t('product.added'),
        body: t('bag.addedBody', { name, size }),
        image,
        actions: [
          { label: t('bag.view'), onClick: openBag },
          { label: t('bag.checkout'), onClick: () => void navigate('/checkout'), primary: true },
        ],
      });
    },
    failed(e: unknown) {
      toast.error(isApiError(e) ? e.message : t('common.error'));
    },
  };
}
