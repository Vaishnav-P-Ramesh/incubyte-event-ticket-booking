export const demoScreeningCodePrefix = 'DEMO-MOVIE-';
export const cinemaCategory = 'Cinema';
export const districtMoviesUrl = 'https://www.district.in/movies/upcoming-movies';

export function isDemoScreening(event: { code: string; category: string }) {
  return event.code.startsWith(demoScreeningCodePrefix) && event.category.toLowerCase() === cinemaCategory.toLowerCase();
}
