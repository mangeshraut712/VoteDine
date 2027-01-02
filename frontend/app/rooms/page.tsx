"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Users, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DEMO_ROOM_ID, isDemoMode } from "@/lib/demo";
import { invitationCode } from "@/lib/room-invite";
import { readAuthToken, sessionTokenStorage } from "@/lib/auth-client";

export default function RoomsPage() {
  return (
    <Suspense fallback={<RoomForm invite="" />}>
      <RoomInvitation />
    </Suspense>
  );
}

function RoomInvitation() {
  const invite = invitationCode(useSearchParams().get("code"));
  return <RoomForm key={invite} invite={invite} />;
}

function RoomForm({ invite }: { invite: string }) {
  const [roomName, setRoomName] = useState("");
  const [joinCode, setJoinCode] = useState(invite);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"create" | "join">(invite ? "join" : "create");
  const router = useRouter();

  const selectTab = (tab: "create" | "join") => {
    setActiveTab(tab);
    setError(null);
  };

  const handleCreateRoom = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (isLoading || !roomName.trim()) return;
    if (Array.from(roomName.trim()).length > 100) {
      setError("Use 100 characters or fewer for the room name.");
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      if (isDemoMode) {
        router.push(`/rooms/${DEMO_ROOM_ID}`);
        return;
      }

      const token = readAuthToken(sessionTokenStorage());
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ name: roomName }),
      });
      const data = await response.json().catch(() => null);

      if (!form.isConnected) return;
      if (response.ok && data?.success && data.data?.code) {
        router.push(`/rooms/${data.data.code}`);
        return;
      }
      setError(data?.message || "Could not create the room");
    } catch {
      if (form.isConnected) setError("Could not create the room");
    } finally {
      if (form.isConnected) setIsLoading(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (isLoading || !joinCode.trim()) return;
    if (isDemoMode) {
      router.push(`/rooms/${DEMO_ROOM_ID}`);
      return;
    }
    // Validate the entire entry before case conversion can expand characters.
    const code = invitationCode(joinCode.trim());
    if (!code) {
      setError("Enter exactly 8 letters (A–Z) or numbers (0–9).");
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const token = readAuthToken(sessionTokenStorage());
      const response = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
      const data = await response.json().catch(() => null);
      // A different invitation can replace this form during the lookup.
      if (!form.isConnected) return;
      if (!response.ok || !data?.success) {
        setError(data?.message || "Room not found");
        return;
      }
      // Signed-out visitors can view the room; only signed-in users become members.
      if (token) {
        const join = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        });
        if (!join.ok && join.status !== 409) {
          const joinData = await join.json().catch(() => null);
          if (!form.isConnected) return;
          setError(joinData?.message || "Could not join the room");
          return;
        }
      }
      if (form.isConnected) router.push(`/rooms/${code}`);
    } catch {
      if (form.isConnected) setError("Could not join the room");
    } finally {
      if (form.isConnected) setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white pt-24 pb-16">
      <div className="container mx-auto px-4">
        <div className="max-w-md mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-orange-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-orange-500" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Voting Rooms</h1>
            <p className="text-gray-500">Create or join a room to start voting</p>
          </div>

          {/* Tabs */}
          <div className="flex bg-gray-100 rounded-xl p-1 mb-6">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => selectTab("create")}
              className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-colors ${activeTab === "create"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
                }`}
            >
              Create Room
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => selectTab("join")}
              className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-colors ${activeTab === "join"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
                }`}
            >
              Join Room
            </button>
          </div>

          {/* Create Room Form */}
          {activeTab === "create" && (
            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label htmlFor="roomName" className="block text-sm font-medium text-gray-700 mb-2">
                  Room Name
                </label>
                <Input
                  id="roomName"
                  placeholder="e.g., Friday Night Dinner"
                  value={roomName}
                  onChange={(e) => {
                    setRoomName(e.target.value);
                    setError(null);
                  }}
                  className="h-12 rounded-xl border-gray-200 focus:border-orange-500 focus:ring-orange-500/20"
                  readOnly={isLoading}
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={isLoading || !roomName.trim()}
                className="w-full h-12 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-xl"
              >
                {isLoading ? (
                  "Creating..."
                ) : (
                  <>
                    <Plus className="w-5 h-5 mr-2" />
                    Create Room
                  </>
                )}
              </Button>
            </form>
          )}

          {/* Join Room Form */}
          {activeTab === "join" && (
            <form onSubmit={handleJoinRoom} className="space-y-4">
              <div>
                <label htmlFor="joinCode" className="block text-sm font-medium text-gray-700 mb-2">
                  Room Code
                </label>
                <Input
                  id="joinCode"
                  placeholder="Enter 8-character code"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(e.target.value);
                    setError(null);
                  }}
                  className="h-12 rounded-xl border-gray-200 focus:border-orange-500 focus:ring-orange-500/20 font-mono text-center text-lg tracking-wider"
                  readOnly={isLoading}
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={isLoading || !joinCode.trim()}
                className="w-full h-12 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-xl"
              >
                <ArrowRight className="w-5 h-5 mr-2" />
                {isLoading ? "Joining..." : "Join Room"}
              </Button>
            </form>
          )}

          {error && (
            <p role="alert" className="text-center text-sm text-red-600 mt-4">
              {error}
            </p>
          )}

          {/* Help Text */}
          <p className="text-center text-sm text-gray-400 mt-6">
            {activeTab === "create"
              ? "You'll get a shareable code after creating the room."
              : isDemoMode
                ? "This Pages demo opens a sample room. Run the local stack for live codes."
                : "Ask the room creator for the 8-character code."}
          </p>
        </div>
      </div>
    </div>
  );
}
