export type User = { id: string; email: string; role: 'member' | 'admin' };
export type Session = { user: User; token: string };
export type EventDetails = {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  price: number;
};
export type TicketEvent = EventDetails & { id: string; availableSeats: number };

export type Booking = {
  id: string;
  eventId: string;
  userId: string;
  tickets: number;
  seatNumbers: number[];
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
  event: Pick<TicketEvent, 'id' | 'code' | 'name' | 'venue' | 'startsAt'> & { deleted: boolean };
};

type RequestOptions = { method?: string; body?: unknown; signal?: AbortSignal; token?: string };

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, token } = options;
  const response = await fetch(`/api${path}`, {
    method, signal,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) return undefined as T;
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new ApiError(response.status, 'The booking service is unavailable. Please try again.');
  }
  const result = await response.json();
  if (!response.ok) throw new ApiError(response.status, result.error ?? 'The request could not be completed.');
  return result as T;
}

export type SessionRequest = <T>(path: string, options?: Omit<RequestOptions, 'token'>) => Promise<T>;

const priceFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short',
});

export function cost(price: number) {
  return priceFormat.format(price);
}
export function showDate(date: string) {
  return dateFormat.format(new Date(date));
}
export function localDateTime(date: string) {
  const value = new Date(date);
  return new Date(value.valueOf() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
