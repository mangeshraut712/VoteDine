"use client";

import type { Ref } from "react";
import { Sparkles, ThumbsUp, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AIRecommendation {
  restaurantId: number;
  name: string;
  reason: string;
  confidence: number;
  matchScore: number;
  factors: string[];
}

interface AIRecommendationsProps {
  recommendations: AIRecommendation[] | null;
  pickedId: number | null;
  pickedButton: Ref<HTMLButtonElement>;
  onAcceptRecommendation: (restaurantId: number) => void;
  onRequestNew: () => void;
  isLoading?: boolean;
  loadFailed: boolean;
}

export default function AIRecommendations({
  recommendations: lastResult,
  pickedId,
  pickedButton,
  onAcceptRecommendation,
  onRequestNew,
  isLoading = false,
  loadFailed,
}: AIRecommendationsProps) {
  const recommendations = lastResult ?? [];
  const errorMessage = lastResult === null
    ? "Could not load recommendations."
    : recommendations.length
      ? "Could not update recommendations. Showing previous picks."
      : "Could not update recommendations.";
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-orange-50 rounded-xl flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-purple-500" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">AI Recommendations</h3>
            <p className="text-sm text-gray-500">Smart picks for your group</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={isLoading ? undefined : onRequestNew}
          aria-disabled={isLoading}
          className="rounded-lg aria-disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {loadFailed && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {errorMessage} Select Refresh to retry.
        </p>
      )}

      {/* Recommendations List */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="animate-pulse p-4 bg-gray-50 rounded-xl">
                <div className="h-5 bg-gray-200 rounded w-1/3 mb-2"></div>
                <div className="h-4 bg-gray-100 rounded w-2/3"></div>
              </div>
            ))}
          </div>
        ) : recommendations.length === 0 && !loadFailed ? (
          <div className="text-center py-8 text-gray-500">
            <Sparkles className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p>No recommendations yet. Click refresh to get AI picks!</p>
          </div>
        ) : (
          recommendations.map((rec) => (
            <div
              key={rec.restaurantId}
              className="p-4 border border-gray-100 rounded-xl hover:border-purple-200 transition-colors"
            >
              <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h4 className="font-semibold text-gray-900">{rec.name}</h4>
                    <span className="px-2 py-0.5 bg-orange-50 text-primary text-xs font-medium rounded-full">
                      {rec.matchScore}% match
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mb-3">{rec.reason}</p>
                  <div className="flex flex-wrap gap-2">
                    {rec.factors.map((factor) => (
                      <span
                        key={factor}
                        className="px-2 py-1 bg-gray-50 text-gray-600 text-xs rounded-md"
                      >
                        {factor}
                      </span>
                    ))}
                  </div>
                </div>
                <Button
                  size="sm"
                  aria-label={`Pick ${rec.name}`}
                  aria-current={pickedId === rec.restaurantId ? "true" : undefined}
                  ref={pickedId === rec.restaurantId ? pickedButton : undefined}
                  onClick={() => onAcceptRecommendation(rec.restaurantId)}
                  className="bg-primary hover:bg-primary/90 text-white rounded-lg"
                >
                  <ThumbsUp className="w-4 h-4 mr-1" />
                  Pick
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
