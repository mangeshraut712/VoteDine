export const isDemoMode =
  process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const DEMO_ROOM_ID = "demo";

export const demoRecommendations = [
  {
    restaurantId: 1,
    name: "Sunset Tacos",
    reason: "Crowd-pleaser tacos that fit a mixed spice-and-budget vote.",
    confidence: 0.92,
    matchScore: 92,
    factors: ["Group favorite", "Mid-range price", "Walkable"],
  },
  {
    restaurantId: 2,
    name: "Harbor Ramen",
    reason: "High-confidence pick when the group leans savory and quick.",
    confidence: 0.84,
    matchScore: 84,
    factors: ["Fast seating", "Comfort food", "Strong ratings"],
  },
  {
    restaurantId: 3,
    name: "Green Bowl Co.",
    reason: "Balanced option when some guests want a lighter meal.",
    confidence: 0.78,
    matchScore: 78,
    factors: ["Vegetarian-friendly", "Custom bowls", "Weeknight-friendly"],
  },
];

// Match the API's seven UTC buckets even when the static demo was built last year.
export function getDemoAnalytics(now = new Date()) {
  const votesByDay = [42, 55, 61, 48, 73, 80, 91];
  const dayMs = 86_400_000;
  const start = now.getTime() - (votesByDay.length - 1) * dayMs;
  return {
    totalRooms: 128,
    activeRooms: 14,
    totalVotes: 1842,
    topCuisine: "Thai",
    trends: {
      roomsChange: 8,
      votesChange: 12,
    },
    votingTrends: votesByDay.map((votes, index) => ({
      date: new Date(start + index * dayMs).toISOString().slice(0, 10),
      votes,
    })),
    topRestaurants: [
      { name: "Sunset Tacos", votes: 214, cuisine: "Mexican" },
      { name: "Harbor Ramen", votes: 187, cuisine: "Japanese" },
      { name: "Green Bowl Co.", votes: 156, cuisine: "Healthy" },
    ],
  };
}

export const demoRoom = {
  name: "Friday Night Demo",
  code: DEMO_ROOM_ID,
  users: [
    { name: "Alex (you)", isHost: true },
    { name: "Sam", isHost: false },
    { name: "Riley", isHost: false },
  ],
  restaurants: [
    { id: 1, name: "Sunset Tacos", cuisine: "Mexican", votes: 5 },
    { id: 2, name: "Harbor Ramen", cuisine: "Japanese", votes: 3 },
    { id: 3, name: "Green Bowl Co.", cuisine: "Healthy", votes: 2 },
  ],
};

export const demoRestaurants = [
  {
    id: "1",
    name: "Sunset Tacos",
    image_url: "",
    rating: 4.6,
    location: { address1: "12 Market St", city: "Philadelphia" },
    categories: [{ title: "Mexican" }],
    price: "$$",
  },
  {
    id: "2",
    name: "Harbor Ramen",
    image_url: "",
    rating: 4.5,
    location: { address1: "88 Pine Ave", city: "Philadelphia" },
    categories: [{ title: "Ramen" }, { title: "Japanese" }],
    price: "$$",
  },
  {
    id: "3",
    name: "Green Bowl Co.",
    image_url: "",
    rating: 4.4,
    location: { address1: "401 Walnut St", city: "Philadelphia" },
    categories: [{ title: "Salads" }, { title: "Healthy" }],
    price: "$",
  },
];
