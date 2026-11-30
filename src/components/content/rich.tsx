// Server-side `Inline`: knows which lessons exist, so links to lessons still in preparation render
// as plain text instead of leading to a 404.
import { Inline } from '~/components/content/inline';
import { isLiveHref } from '~/lib/content';

/** `plain`: inside another link (a lesson row), so links render as text. */
export function Rich({ text, plain }: { text: string; plain?: boolean }) {
  return <Inline text={text} isLive={plain ? () => false : isLiveHref} plainLinks={plain} />;
}
