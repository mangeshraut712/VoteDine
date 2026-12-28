"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Star, MapPin } from "lucide-react";
import Image from "next/image";
import { demoRestaurants, isDemoMode } from "@/lib/demo";
import { createLatestRequest } from "@/lib/latest-request";

// The search API counts Unicode code points after trimming. HTML maxLength
// counts UTF-16 code units, which would truncate some valid queries.
const TERM_LIMIT = 100;

function exceedsLimit(term: string) {
  let count = 0;
  for (const _point of term) {
    if (++count > TERM_LIMIT) return true;
  }
  return false;
}

interface Restaurant {
  id: string;
  name: string;
  image_url: string;
  rating?: number | null;
  location: {
    address1?: string;
    city?: string;
  };
  categories: Array<{ title: string }>;
  price?: string | null;
}

function SearchResults() {
  const searchParams = useSearchParams();
  const query = searchParams.get("q")?.trim();
  const tooLong = exceedsLimit(query ?? "");
  const [results, setResults] = useState<Restaurant[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const termInput = useRef<HTMLInputElement>(null);
  const latestSearch = useRef(createLatestRequest());

  useEffect(() => {
    const request = latestSearch.current.begin();
    setLoadError(false);
    if (!query || tooLong) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    const search = async () => {
      setIsLoading(true);
      try {
        if (isDemoMode) {
          const needle = query.toLowerCase();
          if (!request.isCurrent()) return;
          setResults(
            demoRestaurants.filter(
              (restaurant) =>
                restaurant.name.toLowerCase().includes(needle) ||
                restaurant.categories.some((category) =>
                  category.title.toLowerCase().includes(needle),
                ),
            ),
          );
          return;
        }
        const response = await fetch(
          `/api/restaurants/search?term=${encodeURIComponent(query)}&location=Philadelphia`,
          { signal: request.signal },
        );
        if (!request.isCurrent()) return;
        if (!response.ok) throw new Error(`Search returned ${response.status}`);
        const data = await response.json();
        if (!request.isCurrent()) return;
        setResults(data.data || []);
      } catch (error) {
        if (!request.isCurrent() || request.signal.aborted) return;
        setResults([]);
        setLoadError(true);
        console.error("Search failed:", error);
      } finally {
        if (request.isCurrent()) setIsLoading(false);
      }
    };
    void search();
  }, [query, tooLong]);

  return (
    <div className="container mx-auto px-4 py-16">
      <h1 className="text-3xl font-bold mb-8">
        {query ? `Search results for "${query}"` : "Search Restaurants"}
      </h1>

      <form role="search" method="get" className="restaurant-search"
        onSubmit={(event) => {
          const input = termInput.current;
          if (!input) return;
          const term = input.value.trim();
          if (!term || exceedsLimit(term)) {
            event.preventDefault();
            input.setCustomValidity(term
              ? `Shorten your search to ${TERM_LIMIT} Unicode code points or fewer.`
              : "Enter a restaurant or cuisine.");
            input.reportValidity();
            return;
          }
          input.value = term;
        }}>
        <label htmlFor="restaurant-term">Restaurant or cuisine</label>
        <div>
          <input ref={termInput} key={query} id="restaurant-term" name="q" type="search"
            onInput={(event) => event.currentTarget.setCustomValidity("")}
            defaultValue={query ?? ""} placeholder="Try tacos or Mexican" required aria-describedby="term-limit" />
          <button type="submit">Search</button>
        </div>
        <p id="term-limit" className="mt-2 text-sm text-gray-600">
          Up to {TERM_LIMIT} characters (Unicode code points), excluding leading and trailing spaces.
        </p>
      </form>

      {tooLong ? (
        <p role="alert" className="text-center py-12 text-gray-700">
          Shorten your search to {TERM_LIMIT} characters or fewer and try again.
        </p>
      ) : isLoading ? (
        <div className="text-center py-12">Searching...</div>
      ) : loadError ? (
        <div role="alert" className="text-center py-12 text-gray-700">
          Could not search restaurants. Try again later.
        </div>
      ) : results.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {results.map((restaurant) => (
            <Card
              key={restaurant.id}
              className="overflow-hidden hover:shadow-lg transition-shadow"
            >
              <div className="h-48 relative restaurant-picture">
                {!restaurant.image_url && (
                  <span aria-hidden="true">{restaurant.name.slice(0, 1)}</span>
                )}
                {restaurant.image_url && (
                  <Image
                    src={restaurant.image_url}
                    alt={restaurant.name}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  />
                )}
                <div className="absolute top-2 right-2 z-10">
                  <Badge className="bg-white/90 text-gray-900">
                    {restaurant.rating == null ? (
                      "Rating unavailable"
                    ) : (
                      <>
                        <span className="sr-only">Rating: </span>
                        {restaurant.rating}
                        <Star aria-hidden="true" className="inline w-3 h-3 fill-yellow-400 text-yellow-400 ml-1" />
                      </>
                    )}
                  </Badge>
                </div>
              </div>
              <CardContent className="p-4 [overflow-wrap:anywhere]">
                <h3 className="text-lg font-bold mb-1">{restaurant.name}</h3>
                <div className="flex items-center text-sm text-gray-500 mb-2">
                  <MapPin className="w-4 h-4 mr-1" />
                  {[restaurant.location?.address1, restaurant.location?.city]
                    .filter(Boolean)
                    .join(", ") || "Address unavailable"}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-orange-600 font-medium">
                    {restaurant.categories?.[0]?.title}
                  </span>
                  <span className="text-gray-400">
                    {restaurant.price?.trim() || "Price unavailable"}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : !query ? (
        <div className="text-center py-12 text-gray-500">
          Enter a search term to find restaurants.
        </div>
      ) : (
        <div className="text-center py-12 text-gray-500">
          No restaurants found. Try a different search term.
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-16 text-center">
          Loading search...
        </div>
      }
    >
      <SearchResults />
    </Suspense>
  );
}
