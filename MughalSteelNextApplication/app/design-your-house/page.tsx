import type { Metadata } from 'next';
import { VirtualTryOnPage } from '@/views/VirtualTryOnPage';

export const metadata: Metadata = {
  title: 'Design Your House — Automatic Photo-to-3D Exterior Configurator',
  description:
    'Upload one photo of your house to automatically build an editable 3D exterior. Preview and swap Mughal Steel main gates, window grilles, balcony railings, and staircases in 360°.',
};

export default function DesignYourHousePage() {
  return <VirtualTryOnPage />;
}
