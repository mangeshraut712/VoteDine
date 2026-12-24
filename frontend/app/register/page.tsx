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

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await authenticateRequest("/api/users/register", { username, password });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (!saveAuthToken(sessionTokenStorage(), result.token)) {
        setPassword("");
        setConfirmPassword("");
        setNeedsSignIn(true);
        return;
      }
      router.push(invitationPath("/rooms", new URLSearchParams(window.location.search).get("code")));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (needsSignIn) {
    return (
      <div className="container mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl font-semibold">Sign in to continue</h1>
        <p role="alert" className="my-4">
          Account created, but this browser could not save your session. Allow site data for VoteDine,
          then sign in with your new account.
        </p>
        <InvitationLink href="/login" className="text-blue-600 hover:underline">
          Sign in
        </InvitationLink>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-16 flex justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl text-center">
            <h1>Create Account</h1>
          </CardTitle>
          <CardDescription className="text-center">
            Join VoteDine and start deciding together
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
                onChange={(event) => setUsername(event.target.value)}
                required
                minLength={3}
                maxLength={50}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium">Password</label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={6}
                maxLength={72}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="confirmPassword" className="text-sm font-medium">Confirm password</label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                minLength={6}
                maxLength={72}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <Button type="submit" disabled={isSubmitting} className="w-full bg-primary hover:bg-primary/90 text-white">
              {isSubmitting ? "Creating account..." : "Sign Up"}
            </Button>
            <div className="text-center text-sm text-gray-500">
              Already have an account?{" "}
              <InvitationLink href="/login" className="text-blue-600 hover:underline">
                Sign in
              </InvitationLink>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
