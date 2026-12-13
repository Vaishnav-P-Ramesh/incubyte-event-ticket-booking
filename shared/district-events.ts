export const districtEvents = [
  { code: 'DISTRICT-KRISHNAMAYI', name: 'Krishnamayi', category: 'Dance', venue: 'Shoonya Centre for Art and Somatic Practices, Bengaluru',
    startsAt: '2026-12-19T19:30:00+05:30', price: 300, availableSeats: 32, listing: 'blend-antarnaad-se-sam-dec19-2026-buy-tickets' },
  { code: 'DISTRICT-YOHANI', name: 'Yohani Live in Concert', category: 'Concert', venue: 'Orion Mall, Bengaluru',
    startsAt: '2027-01-16T19:00:00+05:30', price: 699, availableSeats: 60, listing: 'yohani-live-in-concert-jan16-2027-buy-tickets' },
  { code: 'DISTRICT-SARTAAJ', name: 'The Philosophy of Resonance | Satinder Sartaaj Live in Mumbai', category: 'Concert', venue: 'MMRDA Grounds, Mumbai',
    startsAt: '2027-01-17T19:00:00+05:30', price: 1000, availableSeats: 60, listing: 'the-philosophy-of-resonance-satinder-sartaaj-live-in-mumbai-2027-buy-tickets' },
  { code: 'DISTRICT-AKAASH-SINGH', name: 'Akaash Singh: Generational Triumph Tour | Bengaluru', category: 'Stand-up Comedy', venue: 'Good Shepherd Auditorium, Bengaluru',
    startsAt: '2027-01-23T20:30:00+05:30', price: 1000, availableSeats: 40, listing: 'akaash-singh-generational-triumph-tour-bengaluru-2027-buy-tickets' },
  { code: 'DISTRICT-JIMMY-CARR', name: 'Jimmy Carr: Laughs Funny | India Tour 2027 | Bengaluru', category: 'Stand-up Comedy', venue: 'Good Shepherd Hall, Bengaluru',
    startsAt: '2027-01-29T19:00:00+05:30', price: 4999, availableSeats: 40, listing: 'jimmy-carr-laughs-funny-india-tour-bengaluru-2027-buy-tickets' },
  { code: 'DISTRICT-EAT-WITHOUT-WORRY', name: 'The Eat! Without Worry Food Festival', category: 'Food Festival', venue: 'Jayamahal Palace Hotel, Bengaluru',
    startsAt: '2027-01-30T11:00:00+05:30', price: 99, availableSeats: 75, listing: 'the-eat-without-worry-food-festival-jan30-2027-buy-tickets' },
  { code: 'DISTRICT-ANIME-INDIA', name: 'Anime India Bangalore', category: 'Convention', venue: 'Palace Ground, Bengaluru',
    startsAt: '2027-02-06T10:00:00+05:30', price: 299, availableSeats: 80, listing: 'anime-india-bangalore-2027-buy-tickets' },
  { code: 'DISTRICT-MUMBAI-HALF-MARATHON', name: 'Times Internet Half Marathon | Mumbai', category: 'Sports', venue: 'Mumbai (venue to be announced)',
    startsAt: '2027-02-14T04:00:00+05:30', price: 1799, availableSeats: 50, listing: 'times-internet-half-marathon--mumbai-buy-tickets' },
];

export function districtListing(code: string) {
  return districtEvents.find(event => event.code === code);
}
