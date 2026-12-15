'use client';

import Link from 'next/link';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="page">
      <section className="board" aria-labelledby="titulo">
        <div className="board__panel">
          <h1 id="titulo" className="board-title">
            Se nos cayó la bandeja
          </h1>
          <p className="board-intro">No pudimos cargar los precios en este momento. Probá de nuevo en unos segundos.</p>
          <p className="board-foot">
            <button type="button" className="button-ember" onClick={reset}>
              Probar de nuevo
            </button>
            <Link href="/">Volver al inicio</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
