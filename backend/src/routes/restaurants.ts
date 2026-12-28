import { FastifyInstance, FastifyPluginOptions, FastifyRequest, FastifyReply } from "fastify";
import { z } from "zod";
import axios from "axios";
import { parseRestaurantId, yelpErrorSummary } from "../lib/ids.js";

interface YelpBusiness {
  id: string;
  name: string;
  image_url: string;
  url: string;
  review_count: number;
  rating: number;
  phone: string;
  price: string;
  location: {
    display_address: string[];
  };
  categories: Array<{
    title: string;
  }>;
  coordinates: {
    latitude: number;
    longitude: number;
  };
}

interface YelpResponse {
  businesses: YelpBusiness[];
  total: number;
}

// Search cards render the first address line and the remaining locality together.
// The default search area is not evidence of a restaurant's address.
function searchLocation(lines?: string[] | null) {
  const [first, ...rest] = Array.isArray(lines) ? lines : [];
  return {
    address1: typeof first === "string" ? first.trim() || undefined : undefined,
    city: rest.filter((line) => typeof line === "string" && line.trim())
      .map((line) => line.trim()).join(", ") || undefined,
  };
}

function queryNumber(schema: z.ZodNumber) {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value === "number") return value;
    if (typeof value === "string") return Number(value);
    return value;
  }, schema.optional());
}

export const searchSchema = z.object({
  term: z.string().trim().max(100).optional(),
  location: z.string().trim().max(100).optional(),
  latitude: queryNumber(z.number().finite().min(-90).max(90)),
  longitude: queryNumber(z.number().finite().min(-180).max(180)),
  radius: queryNumber(z.number().int().min(100).max(40000)),
  categories: z.string().trim().max(100).optional(),
  price: z.string().trim().max(20).optional(),
  limit: queryNumber(z.number().int().min(1).max(50)),
  offset: queryNumber(z.number().int().min(0).max(1000)),
});

const YELP_API_URL = "https://api.yelp.com/v3/businesses/search";

export async function restaurantRoutes(
  fastify: FastifyInstance,
  _options: FastifyPluginOptions
) {
  // Search restaurants - try Yelp first, then fall back to DB
  fastify.get("/search", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const params = searchSchema.parse(request.query);
      const yelpKey = process.env.YELP_API_KEY;

      if (yelpKey && yelpKey !== "your-yelp-api-key") {
        try {
          const response = await axios.get<YelpResponse>(YELP_API_URL, {
            headers: {
              Authorization: `Bearer ${yelpKey}`,
            },
            params: {
              term: params.term || "restaurants",
              location: params.location || "Philadelphia",
              latitude: params.latitude,
              longitude: params.longitude,
              radius: params.radius,
              categories: params.categories,
              price: params.price,
              limit: params.limit || 20,
              offset: params.offset || 0,
              sort_by: "best_match",
            },
          });

          const restaurants = response.data.businesses.map((business: YelpBusiness) => ({
            id: business.id,
            yelpId: business.id,
            name: business.name,
            image_url: business.image_url,
            url: business.url,
            review_count: business.review_count,
            rating: business.rating,
            phone: business.phone,
            price: business.price,
            location: searchLocation(business.location?.display_address),
            categories: business.categories,
            coordinates: business.coordinates,
          }));

          return reply.send({
            success: true,
            data: restaurants,
            source: "yelp",
            total: response.data.total,
          });
        } catch (yelpError) {
          request.log.error(yelpErrorSummary(yelpError), "Yelp API error, falling back to database");
        }
      }

      const searchTerm = params.term?.trim();
      const where = searchTerm
        ? {
            OR: [
              { name: { contains: searchTerm, mode: "insensitive" as const } },
              { cuisine: { contains: searchTerm, mode: "insensitive" as const } },
              { address: { contains: searchTerm, mode: "insensitive" as const } },
            ],
          }
        : {};
      // Same paging contract as the Yelp path: offset/limit over a stable order, total = all matches.
      const [dbRestaurants, dbTotal] = await Promise.all([
        fastify.prisma.restaurant.findMany({
          where,
          orderBy: { id: "asc" },
          skip: params.offset || 0,
          take: params.limit || 20,
        }),
        fastify.prisma.restaurant.count({ where }),
      ]);

      return reply.send({
        success: true,
        data: dbRestaurants.map(r => ({
          id: r.id.toString(),
          name: r.name,
          image_url: r.imageUrl, // Map to Yelp field name
          rating: r.rating,
          review_count: r.reviewCount,
          price: r.price,
          location: searchLocation(r.address?.split(",")),
          categories: r.cuisine ? [{ title: r.cuisine }] : [],
          phone: r.phone,
          coordinates: {
            latitude: r.latitude,
            longitude: r.longitude,
          }
        })),
        source: "database",
        total: dbTotal,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          success: false,
          message: "Invalid input",
          errors: error.issues,
        });
      }
      throw error;
    }
  });

  // Get restaurant details
  fastify.get("/:id", async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const restaurantId = parseRestaurantId(id);
    if (restaurantId === null) {
      return reply.status(400).send({
        success: false,
        message: "Invalid restaurant id",
      });
    }

    const restaurant = await fastify.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      include: {
        votes: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
              },
            },
          },
        },
      },
    });

    if (!restaurant) {
      return reply.status(404).send({
        success: false,
        message: "Restaurant not found",
      });
    }

    return reply.send({
      success: true,
      data: restaurant,
    });
  });
}
