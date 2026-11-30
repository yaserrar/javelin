import Link from 'next/link';
import { LogoMark } from '~/components/layout/logo';
import { SITE, tracks } from '~/lib/content';

export function SiteFooter() {
  return (
    <footer className="border-rule border-t">
      <div className="text-muted mx-auto flex max-w-[90rem] flex-col gap-6 px-4 py-10 text-sm sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <p className="text-ink flex items-center gap-2 font-serif text-base font-semibold">
            <LogoMark className="size-4" />
            Javelin
          </p>
          <p className="mt-2 leading-relaxed">
            Modern Java, design principles and Spring Boot for TypeScript developers. Every Java snippet is
            compiled against {SITE.java} and {SITE.boot} before it ships.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-10 gap-y-4">
          <ul className="space-y-2">
            {tracks.map((t) => (
              <li key={t.id}>
                <Link href={t.href} className="hover:text-ink transition-colors">
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="space-y-2">
            <li>
              <Link href="/interview/" className="hover:text-ink transition-colors">
                Interview questions
              </Link>
            </li>
            <li>
              <Link href="/glossary/" className="hover:text-ink transition-colors">
                Glossary
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
