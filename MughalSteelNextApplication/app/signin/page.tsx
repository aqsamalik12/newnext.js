import { CustomerLoginPage } from '@/views/CustomerLoginPage';
import { PublicOnlyRoute } from '@/components/auth/RouteGuards';

export default function Page() {
  return <PublicOnlyRoute><CustomerLoginPage /></PublicOnlyRoute>;
}
