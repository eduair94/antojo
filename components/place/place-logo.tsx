import { thumbnail } from '@/lib/format';

/** The place's logo beside its name; decorative, the name says it. Served as-is by its source (no host image quota). */
export function PlaceLogo({ src }: { src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={thumbnail(src, 88)}
      alt=""
      width={72}
      height={72}
      referrerPolicy="no-referrer"
      className="size-16 shrink-0 rounded-xl border border-border bg-muted object-cover sm:size-[72px]"
    />
  );
}
