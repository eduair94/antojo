import { Star } from 'lucide-react';
import { TrackLink } from '@/components/analytics/track-link';
import { Button } from '@/components/ui/button';
import { SITE } from '@/lib/site';

/** The footer's request for a star: what it is, why it helps, and the way to the repository. */
export function StarOnGithub() {
  return (
    <div className="space-y-2 pt-2">
      <p>¿Te sirve {SITE.name}? Es gratis y de código abierto. Con una estrella en GitHub nos ayudás a que más gente lo encuentre.</p>
      <Button
        asChild
        variant="outline"
        className="h-10 border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground dark:bg-transparent"
      >
        <TrackLink href={SITE.repo} target="_blank" rel="noopener noreferrer" event={{ name: 'github_star', params: { source: 'footer' } }}>
          <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
          Dejar una estrella en GitHub
        </TrackLink>
      </Button>
    </div>
  );
}
