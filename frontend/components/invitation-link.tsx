"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { invitationPath } from "@/lib/room-invite";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: "/login" | "/register" };

function Destination({ href, ...props }: Props) {
  const query = useSearchParams();
  const path = usePathname().replace(/\/$/, "");
  const room = /^\/rooms\/([^/]+)$/.exec(path);
  const code = room?.[1] ?? (["/rooms", "/login", "/register"].includes(path) ? query.get("code") : null);
  return <Link {...props} href={invitationPath(href, code)} />;
}

export function InvitationLink(props: Props) {
  return (
    <Suspense fallback={<Link {...props} />}>
      <Destination {...props} />
    </Suspense>
  );
}
