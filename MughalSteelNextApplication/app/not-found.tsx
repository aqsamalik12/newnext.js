import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-brand-dark flex flex-col items-center justify-center text-center px-6">
      <p className="text-brand-gold font-mono text-xs tracking-[0.4em] uppercase mb-3">404</p>
      <h1 className="text-stone-100 font-serif text-3xl mb-4">This page could not be found</h1>
      <Link href="/" className="btn-gold text-xs">Return Home</Link>
    </div>
  );
}
