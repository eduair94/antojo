import Image from 'next/image';
import Link from 'next/link';
import type { ProductHit } from '@/lib/catalog';
import { distance, price, seen, thumbnail } from '@/lib/format';
import { Medal, PinIcon } from './icons';
import { LadderMotion, RungMotion } from './LadderMotion';

interface Props {
  hits: ProductHit[];
  /** Rank of the first row (pagination). */
  startRank?: number;
  /** Light the first row: only when it really is the best price of the whole answer. */
  lightFirst?: boolean;
  /** Show the restaurant's own product photo when it has one. */
  photos?: boolean;
  caption: string;
}

function where(hit: ProductHit): string | null {
  return distance(hit.vendor.distanceMeters) ?? hit.vendor.address?.street ?? null;
}

/** The ladder of places for one dish, ranked as the query ranked them. */
export function PriceLadder({ hits, startRank = 1, lightFirst = true, photos = false, caption }: Props) {
  if (hits.length === 0) return null;
  return (
    <LadderMotion className="ladder" aria-label={caption}>
      {hits.map((hit, index) => {
        const rank = startRank + index;
        const lit = lightFirst && index === 0 && startRank === 1;
        const place = where(hit);
        return (
          <RungMotion key={`${hit.vendor.id}-${hit.product.id}`} className={lit ? 'rung rung--lit' : 'rung'}>
            <span className="rung__rank">{lit ? <Medal rank={rank} /> : <span className="rung__ordinal">{rank}º</span>}</span>
            <span className="rung__who">
              <Link href={`/local/${hit.vendor.id}`} className="rung__vendor">
                {hit.vendor.name ?? 'Local sin nombre'}
              </Link>
              <span className="rung__product">
                {hit.product.name}
                <span className="rung__seen"> · {seen(hit.product.observedAt)}</span>
              </span>
            </span>
            {photos && hit.product.image ? (
              <Image className="rung__photo" src={thumbnail(hit.product.image, 64)} alt={`Foto del local: ${hit.product.name}`} width={64} height={64} unoptimized />
            ) : (
              <span className="rung__photo rung__photo--none" aria-hidden="true" />
            )}
            <span className="rung__where">
              {place ? (
                <>
                  <PinIcon size={16} />
                  <span>{place}</span>
                </>
              ) : null}
            </span>
            <span className="rung__price tabular">
              {hit.product.originalPrice && hit.product.originalPrice > (hit.product.price ?? 0) ? <s className="rung__was">{price(hit.product.originalPrice)}</s> : null}
              {price(hit.product.price)}
            </span>
          </RungMotion>
        );
      })}
    </LadderMotion>
  );
}
