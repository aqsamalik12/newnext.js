import { AccountPage } from '@/views/AccountPage';
import { ProtectedRoute } from '@/components/auth/RouteGuards';

export default function Page() {
  return <ProtectedRoute><AccountPage /></ProtectedRoute>;
}
