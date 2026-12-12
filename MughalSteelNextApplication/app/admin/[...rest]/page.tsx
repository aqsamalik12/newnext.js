import { AdminPage } from '@/views/AdminPage';
import { AdminRoute } from '@/components/auth/RouteGuards';

export default function Page() {
  return <AdminRoute><AdminPage /></AdminRoute>;
}
