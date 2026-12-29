"use client";

import { useState, useEffect, useRef } from "react";
import AIRecommendations from "@/components/ai-recommendations";
import { demoRecommendations, isDemoMode } from "@/lib/demo";
import { apiUrl } from "@/lib/api";
import { toRecommendationId } from "@/lib/recommendations";
import { createLatestRequest } from "@/lib/latest-request";

interface Recommendation {
  restaurantId: number;
  name: string;
  reason: string;
  confidence: number;
  matchScore: number;
  factors: string[];
}

export default function AIRecommendationsPage() {
  const [recommendations, setList] = useState<Recommendation[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const latestRecommendations = useRef(createLatestRequest());

  const [pick, setPick] = useState<number | null>(null);
  const pickedButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  function clearPick() {
    (pickedButton.current ?? heading.current)?.focus();
    setPick(null);
  }

  const fetchRecommendations = async () => {
    function setRecommendations(next: Recommendation[]) {
      setList(next);
      setPick((id) => next.some((item) => item.restaurantId === id) ? id : null);
    }

    const request = latestRecommendations.current.begin();
    setIsLoading(true);
    setLoadFailed(false);
    try {
      if (isDemoMode) {
        if (!request.isCurrent()) return;
        setRecommendations(demoRecommendations);
        return;
      }
      const response = await fetch(apiUrl("/api/recommendations"), {
        signal: request.signal,
      });
      if (!request.isCurrent()) return;
      if (!response.ok) {
        setLoadFailed(true);
        return;
      }
      const data = await response.json();
      if (!request.isCurrent()) return;
      if (data.success && Array.isArray(data.data?.recommendations)) {
        const mapped = data.data.recommendations.flatMap(
            (item: {
              id: string;
              name: string;
              description: string;
              confidence: number;
              score: number;
              insights: string[];
            }) => {
              const restaurantId = toRecommendationId(item.id);
              if (restaurantId === null) return [];
              return [
                {
                  restaurantId,
                  name: item.name,
                  reason: item.description,
                  confidence: item.confidence,
                  matchScore: Math.min(100, Math.round(item.confidence * 100)),
                  factors: item.insights?.slice(0, 3) || [
                    "AI-powered pick",
                    "Curated for you",
                  ],
                },
              ];
            },
          );
        setRecommendations(mapped);
        return;
      }
      setLoadFailed(true);
    } catch (error) {
      if (!request.isCurrent() || request.signal.aborted) return;
      console.error("Failed to fetch recommendations:", error);
      setLoadFailed(true);
    } finally {
      if (request.isCurrent()) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRecommendations();
  }, []);

  const choice = recommendations?.find((item) => item.restaurantId === pick);

  return (
    <div className="min-h-screen bg-background pt-24 pb-16">
      <div className="container mx-auto px-4">
        <div className="max-w-2xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold text-gray-900 mb-2">
              AI Recommendations
            </h1>
            <p className="text-gray-500">
              Smart picks based on your preferences
            </p>
          </div>

          <div role="status" className="text-center">
            {choice && (
              <p className="mb-4 border-y border-current p-3">
                Your pick for this visit: <strong>{choice.name}</strong>. This choice stays on this page.
                <button type="button" className="ml-2 underline" onClick={clearPick}>Clear</button>
              </p>
            )}
          </div>
          <AIRecommendations
            recommendations={recommendations}
            pickedId={pick}
            pickedButton={pickedButton}
            onAcceptRecommendation={setPick}
            onRequestNew={fetchRecommendations}
            isLoading={isLoading}
            loadFailed={loadFailed}
          />
        </div>
      </div>
    </div>
  );
}
