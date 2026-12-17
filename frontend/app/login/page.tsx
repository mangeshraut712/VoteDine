"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import { InvitationLink } from "@/components/invitation-link";
import { invitationPath } from "@/lib/room-invite";
import { authenticateRequest, saveAuthToken, sessionTokenStorage } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await authenticateRequest("/api/users/login", { username, password });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (!saveAuthToken(sessionTokenStorage(), result.token)) {
        setError(
          "Signed in, but this browser is blocking site storage, so VoteDine can't keep you signed in. Allow site data for VoteDine and try again.",
        );
        return;
      }
      router.push(invitationPath("/rooms", new URLSearchParams(window.location.search).get("code")));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-16 flex justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl text-center">
            <h1>Sign In</h1>
          </CardTitle>
          <CardDescription className="text-center">
            Welcome back to VoteDine
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <label htmlFor="username" className="text-sm font-medium">Username</label>
              <Input
                id="username"
                name="username"
                autoComplete="username"
                placeholder="yourname"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium">Password</label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <Button type="submit" disabled={isSubmitting} className="w-full bg-primary hover:bg-primary/90 text-white">
              {isSubmitting ? "Signing in..." : "Sign In"}
            </Button>
            <div className="text-center text-sm text-gray-500">
              Need an account?{" "}
              <InvitationLink href="/register" className="text-blue-600 hover:underline">
                Sign up
              </InvitationLink>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
