import Link from 'next/link';
import { Board } from '@/components/Board';
import { SearchForm } from '@/components/SearchForm';

export default function NotFound() {
  return (
    <div className="page">
      <Board aria-labelledby="titulo">
        <h1 id="titulo" className="board-title">
          Este puesto está cerrado
        </h1>
        <p className="board-intro">La página que buscás no existe o se movió. Buscá un plato o volvé al mercado.</p>
        <SearchForm />
        <p className="board-foot">
          <span>También podés recorrer la lista completa.</span>
          <Link href="/platos">Ver todos los platos</Link>
        </p>
      </Board>
    </div>
  );
}
