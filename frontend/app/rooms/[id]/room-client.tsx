"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { io, Socket } from "socket.io-client";
import {
  Users,
  Crown,
  Copy,
  Check,
  Plus,
  Loader2,
  ArrowLeft,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { demoRoom, isDemoMode } from "@/lib/demo";
import { readAuthToken, sessionTokenStorage } from "@/lib/auth-client";
import { nextVoteTotal, sumVoteCount } from "@/lib/votes";

function RoomSocketError({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {message}
      {onRetry && (
        <button type="button" className="ml-2 font-medium underline" onClick={onRetry}>
          Retry join
        </button>
      )}
    </p>
  );
}

interface Participant {
  socketId: string;
  userId?: number;
  guestName?: string;
}

interface RoomState {
  closed?: boolean;
  name: string;
  code: string;
  users: Array<{ name: string; isHost: boolean; userId?: number; guestName?: string }>;
  restaurants: Array<{
    id: number;
    name: string;
    cuisine: string;
    votes: number;
  }>;
}

export default function RoomClient({ id }: { id: string }) {
  const router = useRouter();
  const retryJoin = useRef<(() => void) | null>(null);
  const reloadRoom = useRef<(() => Promise<void>) | null>(null);
  const [staleRoom, setStaleRoom] = useState<string | null>(null);
  const [peers, setPeers] = useState<Participant[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [hasJoined, setHasJoined] = useState(false);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [socketError, setSocketError] = useState<{ roomId: string; message: string } | null>(null);
  const [socketErrorRoomId, setSocketErrorRoomId] = useState(id);
  if (socketErrorRoomId !== id) {
    setSocketErrorRoomId(id);
    setSocketError(null);
  }
  const visibleSocketError = socketError?.roomId === id ? socketError.message : null;

  const [newRestaurant, setNewRestaurant] = useState("");
  // Match addRestaurantPayloadSchema after trimming, including non-BMP names.
  const restaurantName = newRestaurant.trim();
  const nameTooLong = Array.from(restaurantName).length > 100;

  useEffect(() => {
    if (isDemoMode) {
      setRoomState({
        ...demoRoom,
        name: id === demoRoom.code ? demoRoom.name : `Demo room ${id}`,
        code: id,
      });
      setHasJoined(true);
      return;
    }

    type Update = (room: RoomState) => RoomState;
    let request: AbortController | undefined;
    let pending: Update[] | undefined;
    let loaded = false;
    let closed = false;
    let refreshQueued = false;

    // A rejected join may race a successful room read. Keep that result as
    // a fallback and coalesce notifications into one subsequent refresh.
    const refreshResults = () => {
      if (pending) refreshQueued = true;
      else void loadRoom();
    };
    setPeers([]);
    setHasJoined(false);
    setRoomState(null);
    setStaleRoom(null);
    setError(null);

    // Socket totals are absolute. Replay changes received during a refresh so
    // an older HTTP snapshot cannot undo a newer vote or restaurant addition.
    const applyUpdate = (update: Update) => {
      pending?.push(update);
      setRoomState((current) => current ? update(current) : current);
    };

    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3001";
    const token = readAuthToken(sessionTokenStorage());
    const newSocket = io(socketUrl, token ? { auth: { token } } : undefined);

    const guestName = "Guest-" + Math.floor(Math.random() * 1000);
    const clearJoinFailure = () => {
      setSocketError((current) =>
        current?.roomId === id && current.message === "Failed to join room" ? null : current
      );
    };
    const joinRoom = () => {
      clearJoinFailure();
      setHasJoined(false);
      newSocket.emit("join-room", { roomId: id, guestName });
    };
    newSocket.on("connect", () => {
      if (closed) {
        // A final write may have completed while disconnected. Read it
        // without attempting to join a room that no longer accepts members.
        refreshResults();
        return;
      }
      retryJoin.current = joinRoom;
      joinRoom();
    });

    const dismissSocketError = () => {
      setSocketError((current) => (current?.roomId === id ? null : current));
    };

    newSocket.on("vote-updated", (data) => {
      dismissSocketError();
      applyUpdate((prev) => {
        return {
          ...prev,
          restaurants: prev.restaurants.map((r) =>
            r.id === data.restaurantId ? { ...r, votes: data.votes } : r
          ),
        };
      });
    });

    newSocket.on("restaurant-added", (data) => {
      dismissSocketError();
      applyUpdate((prev) => {
        if (prev.restaurants.some((r) => r.id === data.restaurant.id)) return prev;
        return {
          ...prev,
          restaurants: [
            ...prev.restaurants,
            {
              id: data.restaurant.id,
              name: data.restaurant.name,
              cuisine: data.restaurant.cuisine || "Various",
              votes: 0,
            },
          ],
        };
      });
    });

    // HTTP membership excludes guests who joined only over the socket.
    newSocket.on("room-presence", setPeers);
    newSocket.on("user-joined", (participant: Participant) => {
      setPeers((current) => [
        ...current.filter((peer) => peer.socketId !== participant.socketId),
        participant,
      ]);
    });
    newSocket.on("user-left", ({ socketId }: { socketId: string }) => {
      setPeers((current) => current.filter((peer) => peer.socketId !== socketId));
    });

    newSocket.on("error", (err) => {
      if (err.message === "Room not found") refreshResults();
      if (closed) return;
      setSocketError({ roomId: id, message: err.message || "An error occurred" });
    });

    newSocket.on("disconnect", () => {
      retryJoin.current = null;
      clearJoinFailure();
      setHasJoined(false);
    });

    setSocket(newSocket);

    const loadRoom = async () => {
      if (!loaded) setError(null);
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      const updates: Update[] = [];
      pending = updates;
      try {
        const res = await fetch(`/api/rooms/${id}`, { signal, cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (signal.aborted) return;
        if (!res.ok || !data?.success) {
          if (loaded) setStaleRoom(id);
          else setError(data?.message || (res.status === 404 ? "Room not found" : "Failed to load room"));
          return;
        }
        const snapshot: RoomState = {
          closed: closed || data.data.isActive === false,
          name: data.data.name,
          code: data.data.code,
          users:
            data.data.members?.map(
              (m: { guestName?: string; user?: { id?: number; username?: string }; isHost: boolean }) => ({
                userId: m.user?.id,
                guestName: m.guestName,
                name: m.guestName || m.user?.username || "Anonymous",
                isHost: m.isHost || false,
              })
            ) || [],
          restaurants:
            data.data.roomRestaurants?.map(
              (rr: {
                restaurant: {
                  id: number;
                  name: string;
                  cuisine?: string;
                  voteCount?: number;
                  votes?: Array<{ voteCount?: number }>;
                };
              }) => ({
                id: rr.restaurant.id,
                name: rr.restaurant.name,
                cuisine: rr.restaurant.cuisine || "Various",
                votes: sumVoteCount(rr.restaurant.votes, rr.restaurant.voteCount),
              })
            ) || [],
        };
        if (snapshot.closed) {
          // Writes accepted before closure can still arrive after this read.
          // Keep result listeners until cleanup, but stop tracking live presence.
          closed = true;
          retryJoin.current = null;
          setHasJoined(false);
          setPeers([]);
          dismissSocketError();
        }
        setRoomState(updates.reduce((room, update) => update(room), snapshot));
        loaded = true;
        setError(null);
        setStaleRoom(null);
      } catch {
        if (signal.aborted) return;
        if (loaded) setStaleRoom(id);
        else setError("Failed to load room");
      } finally {
        if (pending === updates) {
          pending = undefined;
          if (refreshQueued && !signal.aborted) {
            refreshQueued = false;
            void loadRoom();
          }
        }
      }
    };

    // Start even when sockets are offline, then close the subscription gap
    // after the server confirms membership on each connection.
    reloadRoom.current = loadRoom;
    void loadRoom();
    newSocket.on("room-joined", () => {
      if (closed) return refreshResults();
      setHasJoined(true);
      setSocketError((current) =>
        current?.roomId === id && ["Room not found", "Failed to join room"].includes(current.message)
          ? null : current
      );
      void loadRoom();
    });

    return () => {
      retryJoin.current = null;
      reloadRoom.current = null;
      newSocket.removeAllListeners();
      request?.abort();
      newSocket.disconnect();
    };
  }, [id]);

  const handleVote = (restaurantId: number, isUpvote: boolean) => {
    if (isDemoMode) {
      setRoomState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          restaurants: prev.restaurants.map((r) =>
            r.id === restaurantId ? { ...r, votes: nextVoteTotal(r.votes, isUpvote) } : r
          ),
        };
      });
      return;
    }
    if (!socket || !hasJoined) return;
    if (!readAuthToken(sessionTokenStorage())) {
      setSocketError({ roomId: id, message: "Sign in to vote" });
      return;
    }
    socket.emit("vote", {
      roomId: id,
      restaurantId,
      increment: isUpvote ? 1 : -1,
    });
  };

  const addRestaurant = () => {
    if (!restaurantName || nameTooLong) return;
    if (isDemoMode) {
      setRoomState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          restaurants: [
            ...prev.restaurants,
            {
              id: Date.now(),
              name: restaurantName,
              cuisine: "Added in demo",
              votes: 0,
            },
          ],
        };
      });
      setNewRestaurant("");
      return;
    }
    if (!socket || !hasJoined) return;
    socket.emit("add-restaurant", {
      roomId: id,
      name: restaurantName,
    });
    setNewRestaurant("");
  };

  const canRetryJoin = !roomState?.closed && !hasJoined && visibleSocketError === "Failed to join room";
  const socketNotice = (
    <RoomSocketError
      message={visibleSocketError}
      onRetry={canRetryJoin ? () => retryJoin.current?.() : undefined}
    />
  );

  if (error) {
    return (
      <div className="min-h-screen bg-white pt-24 pb-16">
        <div className="container mx-auto px-4">
          <div className="max-w-md mx-auto text-center">
            <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl">⚠️</span>
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">Error</h1>
            <p className="text-gray-500 mb-6">{error}</p>
            {canRetryJoin && socketNotice}
            {!roomState && (
              <div className="mb-3">
                <Button type="button" onClick={() => void reloadRoom.current?.()}>
                  Retry loading room
                </Button>
              </div>
            )}
            <Button
              onClick={() => router.push("/rooms")}
              variant="outline"
              className="rounded-xl"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Rooms
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!roomState) {
    return (
      <div className="min-h-screen bg-white pt-24 pb-16 flex items-center justify-center">
        <div className="text-center" role="status" aria-live="polite">
          {socketNotice}
          <Loader2 className="w-12 h-12 text-orange-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-500">Loading room...</p>
        </div>
      </div>
    );
  }

  const closed = roomState.closed;
  const participants = [...roomState.users];
  const accounts = new Set(participants.map((user) => user.userId));
  // The database has per-room unique keys for accounts and guest names.
  // Two socket-only guests may still happen to share a display name.
  const savedGuests = new Set(participants.map((user) => user.guestName));
  for (const peer of closed ? [] : peers) {
    if (peer.userId !== undefined) {
      if (accounts.has(peer.userId)) continue;
      accounts.add(peer.userId);
    } else if (peer.guestName && savedGuests.has(peer.guestName)) {
      continue;
    }
    participants.push({ name: peer.guestName || "Anonymous", isHost: false });
  }

  return (
    <div className="min-h-screen bg-white pt-20 pb-16">
      <div className="container mx-auto px-4">
        <div className="max-w-4xl mx-auto">
          {socketNotice}
          {staleRoom === id && (
            <div role="alert" className="mb-4 rounded-xl border border-orange-200 bg-orange-50 p-3 text-orange-900">
              Could not refresh the room. Votes may be out of date.{" "}
              <button type="button" className="font-medium underline" onClick={() => void reloadRoom.current?.()}>
                Retry refresh
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => router.push("/rooms")}
                  className="p-0 h-auto text-gray-400 hover:text-gray-600"
                >
                  <ArrowLeft className="w-4 h-4 mr-1" />
                  Rooms
                </Button>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">
                {roomState.name || `Room ${id}`}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-gray-50 rounded-xl">
                <span className="text-sm text-gray-500">Code:</span>
                <RoomCode key={roomState.code || id} code={roomState.code || id} />
              </div>
              {closed ? (
                <span role="status" className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700">
                  Voting closed
                </span>
              ) : (
                <div
                  role="status"
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl ${hasJoined ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-700"}`}
                >
                  <div className={`w-2 h-2 rounded-full ${hasJoined ? "bg-green-500 animate-pulse" : "bg-gray-400"}`} />
                  <span className="text-sm font-medium">
                    {isDemoMode ? "Demo" : hasJoined ? "Live" : visibleSocketError ? "Not connected" : "Connecting..."}
                  </span>
                </div>
              )}
            </div>
          </div>

          {closed ? (
            <p className="mb-6 text-sm text-gray-600">Final results are shown below.</p>
          ) : (
            <RoomInvite key={roomState.code || id} code={roomState.code || id} />
          )}

          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-gray-100 rounded-2xl p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Restaurants</h2>

              {!closed && (
                <div className="flex gap-2 mb-6">
                  <Input
                    aria-label="Restaurant name"
                    aria-invalid={nameTooLong}
                    aria-describedby={nameTooLong ? "restaurant-name-error" : undefined}
                    placeholder="Add a restaurant..."
                    value={newRestaurant}
                    onChange={(e) => setNewRestaurant(e.target.value)}
                    className="flex-1 h-12 rounded-xl border-gray-200"
                  />
                  <Button
                    type="button"
                    disabled={!hasJoined}
                    onClick={addRestaurant}
                    aria-label="Add restaurant"
                    aria-disabled={nameTooLong || undefined}
                    className="h-12 px-6 bg-orange-500 hover:bg-orange-600 text-white rounded-xl"
                  >
                    <Plus className="w-5 h-5" />
                  </Button>
                </div>
              )}

              {!closed && nameTooLong && (
                <p id="restaurant-name-error" role="alert" className="mb-4 text-sm text-red-700">
                  Use 100 characters or fewer for the restaurant name.
                </p>
              )}

              {roomState.restaurants.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <p>{closed ? "No restaurants were added." : "No restaurants yet. Add one to start voting!"}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {roomState.restaurants.map((restaurant) => (
                    <div
                      key={restaurant.id}
                      className="flex items-center justify-between p-4 bg-gray-50 rounded-xl"
                    >
                      <div>
                        <h3 className="font-medium text-gray-900">{restaurant.name}</h3>
                        <p className="text-sm text-gray-500">{restaurant.cuisine}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {!closed && (
                          <button
                            type="button"
                            disabled={!hasJoined}
                            onClick={() => handleVote(restaurant.id, true)}
                            aria-label={`Upvote ${restaurant.name}`}
                            className="p-2 text-gray-400 disabled:cursor-not-allowed disabled:opacity-50 enabled:hover:text-green-500 enabled:hover:bg-green-50 rounded-lg transition-colors"
                          >
                            <ThumbsUp className="w-5 h-5" />
                          </button>
                        )}
                        <span className="px-3 py-1 bg-white rounded-lg font-semibold text-gray-900 min-w-[40px] text-center">
                          {restaurant.votes}
                        </span>
                        {!closed && (
                          <button
                            type="button"
                            disabled={!hasJoined}
                            onClick={() => handleVote(restaurant.id, false)}
                            aria-label={`Downvote ${restaurant.name}`}
                            className="p-2 text-gray-400 disabled:cursor-not-allowed disabled:opacity-50 enabled:hover:text-red-500 enabled:hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <ThumbsDown className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-gray-100 rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-gray-400" />
                <h2 className="text-lg font-semibold text-gray-900">Participants</h2>
                <span className="text-sm text-gray-400">
                  ({closed ? participants.length : participants.length || 1})
                </span>
              </div>

              <div className="space-y-3">
                {participants.length > 0 ? (
                  participants.map((user, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center text-orange-600 font-semibold">
                          {user.name[0]?.toUpperCase() || "U"}
                        </div>
                        <span className="font-medium text-gray-900">{user.name}</span>
                      </div>
                      {user.isHost && <Crown className="w-4 h-4 text-yellow-500" />}
                    </div>
                  ))
                ) : (
                  <div className="text-center py-6 text-gray-400">
                    <p className="text-sm">{closed ? "No participants recorded." : "Just you for now..."}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RoomCode({ code }: { code: string }) {
  const [feedback, setFeedback] = useState("");
  const pending = useRef(false);
  const copying = feedback === "Copying…";
  useEffect(() => {
    if (!feedback || copying) return;
    const timeout = setTimeout(() => setFeedback(""), 3000);
    return () => clearTimeout(timeout);
  }, [feedback, copying]);

  async function copyCode() {
    if (pending.current) return;
    pending.current = true;
    setFeedback("Copying…");
    try {
      await navigator.clipboard.writeText(code);
      setFeedback("Copied");
    } catch {
      setFeedback("Select the code to copy it manually.");
    } finally {
      pending.current = false;
    }
  }

  return (
    <>
      <span className="select-all font-mono font-bold text-gray-900">{code}</span>
      <button type="button" onClick={copyCode} aria-disabled={copying} className="text-gray-500 hover:text-gray-700" aria-label="Copy room code">
        {feedback === "Copied" ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
      </button>
      <span role="status" className="text-sm">{feedback}</span>
    </>
  );
}

function RoomInvite({ code }: { code: string }) {
  const [url, setUrl] = useState("");
  function toggle() {
    const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
    const link = new URL(`${base}/rooms/`, window.location.origin);
    link.searchParams.set("code", code);
    setUrl(url ? "" : link.href);
  }

  return (
    <section className="mb-8">
      <button type="button" className="font-medium text-orange-800 underline" onClick={toggle}
        aria-expanded={!!url}>
        {url ? "Hide QR code" : "Show invitation QR code"}
      </button>
      {url && (
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <QRCodeSVG value={url} size={192} marginSize={4} title="Room invitation" />
          <div className="min-w-0">
            <p>{isDemoMode ? "Open the sample room on another device." : "Scan and confirm to join the room."}</p>
            <a className="break-all underline" href={url}>{url}</a>
          </div>
        </div>
      )}
    </section>
  );
}
