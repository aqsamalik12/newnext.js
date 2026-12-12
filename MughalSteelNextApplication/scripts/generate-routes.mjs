import fs from 'fs';
import path from 'path';

const appDir = path.resolve('app');

const routes = [
  // path, page module, exported name, wrapper, extra
  ['page.tsx', 'HomePage', 'HomePage'],
  ['login/page.tsx', 'CustomerLoginPage', 'CustomerLoginPage', 'public'],
  ['register/page.tsx', 'CustomerLoginPage', 'CustomerLoginPage', 'public'],
  ['signin/page.tsx', 'CustomerLoginPage', 'CustomerLoginPage', 'public'],
  ['signup/page.tsx', 'CustomerLoginPage', 'CustomerLoginPage', 'public'],
  ['forgot-password/page.tsx', 'CustomerLoginPage', 'CustomerLoginPage', 'public'],
  ['customer/login/page.tsx', 'CustomerLoginPage', 'CustomerLoginPage', 'public'],
  ['admin/login/page.tsx', 'AdminLoginPage', 'AdminLoginPage'],
  ['reset-password/page.tsx', 'ResetPasswordPage', 'ResetPasswordPage'],
  ['admin/reset-password/page.tsx', 'ResetPasswordPage', 'ResetPasswordPage'],
  ['categories/page.tsx', 'CategoriesPage', 'CategoriesPage'],
  ['category/[category]/page.tsx', 'CategoryDetailPage', 'CategoryDetailPage'],
  ['categories/[category]/page.tsx', 'CategoryDetailPage', 'CategoryDetailPage'],
  ['category/[category]/[subcategory]/page.tsx', 'CategoryDetailPage', 'CategoryDetailPage'],
  ['categories/[category]/[subcategory]/page.tsx', 'CategoryDetailPage', 'CategoryDetailPage'],
  ['products/page.tsx', 'ShopPage', 'ShopPage'],
  ['items/page.tsx', 'ShopPage', 'ShopPage'],
  ['product/[slug]/page.tsx', 'ProductDetailPage', 'ProductDetailPage'],
  ['item/[slug]/page.tsx', 'ProductDetailPage', 'ProductDetailPage'],
  ['try-at-home/page.tsx', 'VirtualTryOnPage', 'VirtualTryOnPage'],
  ['custom-design/page.tsx', 'CustomDesignPage', 'CustomDesignPage'],
  ['services/page.tsx', 'ServicesPage', 'ServicesPage'],
  ['portfolio/page.tsx', 'ProjectsPage', 'ProjectsPage'],
  ['projects/page.tsx', 'ProjectsPage', 'ProjectsPage'],
  ['portfolio/[slug]/page.tsx', 'ProjectDetailPage', 'ProjectDetailPage'],
  ['projects/[slug]/page.tsx', 'ProjectDetailPage', 'ProjectDetailPage'],
  ['what-is-your-project/page.tsx', 'WhatIsYourProjectPage', 'WhatIsYourProjectPage'],
  ['what-is-your-project/[category]/page.tsx', 'WhatIsYourProjectPage', 'WhatIsYourProjectPage'],
  ['what-is-your-project/[category]/[subcategory]/page.tsx', 'WhatIsYourProjectPage', 'WhatIsYourProjectPage'],
  ['what-is-your-project/[category]/[subcategory]/[designId]/page.tsx', 'WhatIsYourProjectPage', 'WhatIsYourProjectPage'],
  ['project-category/[category]/page.tsx', 'WhatIsYourProjectPage', 'WhatIsYourProjectPage'],
  ['project-category/[category]/[subcategory]/page.tsx', 'WhatIsYourProjectPage', 'WhatIsYourProjectPage'],
  ['project-category/[category]/[subcategory]/[designId]/page.tsx', 'WhatIsYourProjectPage', 'WhatIsYourProjectPage'],
  ['gallery/page.tsx', 'GalleryPage', 'GalleryPage'],
  ['reviews/page.tsx', 'ReviewsPage', 'ReviewsPage'],
  ['quote/page.tsx', 'QuotePage', 'QuotePage'],
  ['quote-calculator/page.tsx', 'QuotePage', 'QuotePage'],
  ['cart/page.tsx', 'CartPage', 'CartPage'],
  ['wishlist/page.tsx', 'WishlistPage', 'WishlistPage'],
  ['checkout/page.tsx', 'CheckoutPage', 'CheckoutPage', 'protected'],
  ['account/page.tsx', 'AccountPage', 'AccountPage', 'protected'],
  ['blog/page.tsx', 'BlogPage', 'BlogPage'],
  ['blog/[slug]/page.tsx', 'BlogDetailPage', 'BlogDetailPage'],
  ['about/page.tsx', 'AboutPage', 'AboutPage'],
  ['contact/page.tsx', 'ContactPage', 'ContactPage'],
  ['contact-us/page.tsx', 'ContactPage', 'ContactPage'],
  ['faq/page.tsx', 'FaqPage', 'FaqPage'],
  ['warranty/page.tsx', 'WarrantyPage', 'WarrantyPage'],
  ['terms/page.tsx', 'TermsPage', 'TermsPage'],
  ['admin/page.tsx', 'AdminPage', 'AdminPage', 'admin'],
  ['admin/[...rest]/page.tsx', 'AdminPage', 'AdminPage', 'admin'],
];

for (const [rel, mod, name, wrapper] of routes) {
  const file = path.join(appDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const imports = [`import { ${name} } from '@/pages/${mod}';`];
  let body = `<${name} />`;
  if (wrapper === 'public') {
    imports.push("import { PublicOnlyRoute } from '@/components/auth/RouteGuards';");
    body = `<PublicOnlyRoute><${name} /></PublicOnlyRoute>`;
  } else if (wrapper === 'protected') {
    imports.push("import { ProtectedRoute } from '@/components/auth/RouteGuards';");
    body = `<ProtectedRoute><${name} /></ProtectedRoute>`;
  } else if (wrapper === 'admin') {
    imports.push("import { AdminRoute } from '@/components/auth/RouteGuards';");
    body = `<AdminRoute><${name} /></AdminRoute>`;
  }

  const source = `${imports.join('\n')}

export default function Page() {
  return ${body};
}
`;
  fs.writeFileSync(file, source, 'utf8');
}

// Redirect-only route
fs.mkdirSync(path.join(appDir, 'virtual-try-on'), { recursive: true });
fs.writeFileSync(
  path.join(appDir, 'virtual-try-on/page.tsx'),
  `import { Navigate } from '@/lib/router';

export default function Page() {
  return <Navigate to="/try-at-home" replace />;
}
`,
  'utf8'
);

// 404 fallback
fs.writeFileSync(
  path.join(appDir, 'not-found.tsx'),
  `import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-brand-dark flex flex-col items-center justify-center text-center px-6">
      <p className="text-brand-gold font-mono text-xs tracking-[0.4em] uppercase mb-3">404</p>
      <h1 className="text-stone-100 font-serif text-3xl mb-4">This page could not be found</h1>
      <Link href="/" className="btn-gold text-xs">Return Home</Link>
    </div>
  );
}
`,
  'utf8'
);

console.log(`Generated ${routes.length + 2} route files`);
