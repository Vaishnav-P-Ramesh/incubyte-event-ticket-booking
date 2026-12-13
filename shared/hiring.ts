export const hiringEventCode = 'DEMO-HIRING-INCUBYTE';
export const hiringCategory = 'Hiring';
export const hiringCapacity = 10;
export const hiringSeatsPerRow = 5;
export const sampleRegistrations = (2000).toLocaleString('en-IN');

export function isHiringEvent(event: { code: string; category: string }) {
  return event.code === hiringEventCode && event.category.toLowerCase() === hiringCategory.toLowerCase();
}
