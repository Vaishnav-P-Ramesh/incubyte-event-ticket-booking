const posters: Readonly<Record<string, { title: string; file: string }>> = {
  'DEMO-MOVIE-FINAL-PIECE': { title: 'The Final Piece', file: 'the-final-piece.jpg' },
  'DEMO-MOVIE-ABEER': { title: 'Abeer', file: 'abeer.jpg' },
  'DEMO-MOVIE-ANGRY-BIRDS-3': { title: 'The Angry Birds Movie 3', file: 'the-angry-birds-movie-3.jpg' },
  'DEMO-MOVIE-MOONWALK': { title: 'Moonwalk', file: 'moonwalk.jpg' },
  'DEMO-MOVIE-REALITY': { title: 'Reality', file: 'reality.jpg' },
  'DEMO-MOVIE-JUMANJI': { title: 'Jumanji: Open World', file: 'jumanji-open-world.jpg' },
  'DEMO-MOVIE-UPCOMING-DUNE-PART-THREE': { title: 'Dune: Part Three', file: 'dune-part-three.jpg' },
  'DEMO-MOVIE-UPCOMING-606': { title: '606', file: '606.jpg' },
  'DEMO-MOVIE-UPCOMING-NAVORIA': { title: 'Navoria', file: 'navoria.jpg' },
  'DEMO-MOVIE-UPCOMING-KING': { title: 'King', file: 'king.jpg' },
  'DEMO-MOVIE-UPCOMING-DADA': { title: 'Dada', file: 'dada.jpg' },
  'DEMO-MOVIE-UPCOMING-ATHIMANOHARAM': { title: 'Athimanoharam', file: 'athimanoharam.jpg' },
};

export function moviePoster(event: { code: string; name: string }) {
  const poster = posters[event.code];
  return poster?.title === event.name ? poster : undefined;
}

export function MoviePoster({ poster }: { poster: { title: string; file: string } }) {
  return (
    <div className="poster-frame">
      <img src={`/posters/${poster.file}`} alt={`${poster.title} poster`} loading="lazy" decoding="async" />
    </div>
  );
}
