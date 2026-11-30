import { Sidebar } from '~/components/layout/sidebar';
import { navTree } from '~/lib/content';

/** Docs layout for track and lesson pages: the course sidebar on large screens. */
export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[90rem] lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="border-rule sticky top-14 hidden h-[calc(100dvh-3.5rem)] self-start border-r lg:block">
        <div
          data-sidebar-scroll
          className="h-full [scrollbar-width:thin] overflow-y-auto overscroll-contain px-3 pt-7 pb-16"
        >
          <Sidebar nav={navTree} />
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
