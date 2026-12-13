export const seatsPerRow = 8;
export const maximumNumberedSeats = 200;

export function seatLabel(seat: number, rowSize = seatsPerRow) {
  return String.fromCharCode(65 + Math.floor((seat - 1) / rowSize)) + ((seat - 1) % rowSize + 1);
}

export type SeatPlan = {
  capacity: number;
  availableSeats: number;
  unavailable: number[];
  price: number;
};
