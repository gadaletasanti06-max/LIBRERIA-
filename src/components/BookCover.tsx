import { useState } from 'react';
import { BookOpen, Disc3, Package, Palette } from 'lucide-react';
import type { Libro } from '../types/bookstore';

interface BookCoverProps {
  libro: Libro;
  className?: string;
}

export function BookCover({ libro, className = '' }: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isBook = libro.categoria_slug === 'libros';
  const isArt = libro.categoria_slug === 'arte-dibujo';
  const isMusic = libro.categoria_slug === 'musica-audio';

  if (libro.portada_url && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#EFECE5] ${className}`}>
        <img
          src={libro.portada_url}
          alt={`${libro.titulo} — ${libro.autor_nombre}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden p-5 text-[#FAF9F6] ${className}`}
      style={{ backgroundColor: libro.color_cubierta || '#1B4332' }}
    >
      <div className="flex items-center justify-between border-b border-white/20 pb-2 text-[11px] tracking-wide text-white/75">
        <span className="truncate">{libro.editorial}</span>
        <span className="font-mono tabular-nums">{libro.anio_publicacion}</span>
      </div>

      <div className="my-auto py-4">
        <p className="mb-2 text-xs tracking-wide text-white/75">
          {libro.categoria_nombre}
        </p>
        <h4 className="font-display text-lg font-semibold leading-snug text-white">
          {libro.titulo}
        </h4>
        <p className="mt-2 text-xs text-white/80">{libro.autor_nombre}</p>
      </div>

      <div className="flex items-center justify-between border-t border-white/20 pt-2 text-[11px] text-white/70">
        <span className="font-mono tabular-nums">
          {isBook ? `ISBN ${libro.isbn.slice(-4)}` : `SKU ${libro.isbn}`}
        </span>
        {isBook ? (
          <BookOpen className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
        ) : isArt ? (
          <Palette className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
        ) : isMusic ? (
          <Disc3 className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
        ) : (
          <Package className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
