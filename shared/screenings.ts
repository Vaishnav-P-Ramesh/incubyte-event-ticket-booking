export const demoScreeningCodePrefix = 'DEMO-MOVIE-';
export const upcomingScreeningCodePrefix = `${demoScreeningCodePrefix}UPCOMING-`;
export const cinemaCategory = 'Cinema';
export const districtMoviesUrl = 'https://www.district.in/movies/upcoming-movies';

export function isDemoScreening(event: { code: string; category: string }) {
  return event.code.startsWith(demoScreeningCodePrefix) && event.category.toLowerCase() === cinemaCategory.toLowerCase();
}

export function isUpcomingScreening(event: { code: string; category: string }) {
  return isDemoScreening(event) && event.code.startsWith(upcomingScreeningCodePrefix);
}
