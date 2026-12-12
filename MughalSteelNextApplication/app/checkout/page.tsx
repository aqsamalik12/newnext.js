import { CheckoutPage } from '@/views/CheckoutPage';
import { ProtectedRoute } from '@/components/auth/RouteGuards';

export default function Page() {
  return <ProtectedRoute><CheckoutPage /></ProtectedRoute>;
}
